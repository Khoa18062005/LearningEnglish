/**
 * Unified Vocabulary Voice Engine (LexiconVocab)
 * - Thống nhất 1 nguồn giọng Mỹ bản xứ duy nhất (Youdao US type=2) cho mọi từ đơn & cụm từ,
 *   loại bỏ hoàn toàn tình trạng nhiều giọng đọc khác nhau và âm lượng lúc to lúc nhỏ.
 * - Preload & LRU Cache HTMLAudioElement trên RAM giúp phát âm gần như tức thì (~0ms).
 * - Tự động ngắt âm cũ khi phát âm mới, tránh chồng tiếng, có fallback về đúng 1 giọng TTS cố định khi mất mạng.
 */

const MAX_AUDIO_CACHE = 80;
const COLD_LOAD_FALLBACK_TIMEOUT_MS = 2600;

const audioCache = new Map(); // normalizedKey -> { audio: HTMLAudioElement, url: string }
let activeAudio = null;
let activePlayToken = 0;
let activeFallbackTimer = null;
let cachedPinnedVoice = null;

export const normalizeVoiceText = (rawText) => {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/\s+/g, ' ')
    .trim();
};

export const getCanonicalVoiceUrl = (rawText) => {
  const clean = normalizeVoiceText(rawText);
  if (!clean) return '';
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(clean)}&type=2`;
};

const getCacheKey = (rawText) => normalizeVoiceText(rawText).toLowerCase();

const touchCacheEntry = (key, entry) => {
  audioCache.delete(key);
  audioCache.set(key, entry);
  while (audioCache.size > MAX_AUDIO_CACHE) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = audioCache.get(oldestKey);
    if (oldest?.audio && oldest.audio !== activeAudio) {
      try {
        oldest.audio.pause();
        oldest.audio.removeAttribute('src');
      } catch {
        // Bỏ qua lỗi giải phóng
      }
    }
    audioCache.delete(oldestKey);
  }
};

const getOrCreateCachedAudio = (rawText) => {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const key = getCacheKey(rawText);
  if (!key) return null;

  const existing = audioCache.get(key);
  if (existing) {
    touchCacheEntry(key, existing);
    return existing;
  }

  const url = getCanonicalVoiceUrl(rawText);
  if (!url) return null;

  const audio = new Audio();
  audio.preload = 'auto';
  audio.volume = 1.0;
  audio.src = url;
  try {
    audio.load();
  } catch {
    // Một số trình duyệt trì hoãn load cho tới khi play
  }

  const entry = { audio, url };
  touchCacheEntry(key, entry);
  return entry;
};

/**
 * Tải trước âm thanh cho 1 từ/cụm từ vào RAM (an toàn gọi nhiều lần, tự chống trùng).
 */
export const preloadVoice = (rawText) => {
  const clean = normalizeVoiceText(rawText);
  if (!clean) return;
  getOrCreateCachedAudio(clean);
};

/**
 * Tải trước một nhóm nhỏ các từ sắp dùng (VD: thẻ hiện tại + 2-3 thẻ kế tiếp trong Flashcard/Quiz).
 */
export const preloadVoices = (textList = [], limit = 4) => {
  if (!Array.isArray(textList) || textList.length === 0) return;
  const seen = new Set();
  let count = 0;
  for (const item of textList) {
    if (count >= limit) break;
    const clean = normalizeVoiceText(
      typeof item === 'string' ? item : item?.speakText || item?.word
    );
    const key = clean.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    preloadVoice(clean);
    count += 1;
  }
};

/**
 * Chọn cố định đúng 1 giọng en-US tốt nhất trên máy cho nhánh fallback offline (tránh đổi giọng lung tung).
 */
const getPinnedSpeechVoice = () => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!Array.isArray(voices) || voices.length === 0) return cachedPinnedVoice;

  const preferredNames = [
    'Samantha',
    'Google US English',
    'Alex',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Microsoft Zira',
    'Ava',
    'Allison',
  ];

  for (const name of preferredNames) {
    const exact = voices.find(
      (v) =>
        v.name &&
        v.name.toLowerCase().includes(name.toLowerCase()) &&
        /^en[-_]?us/i.test(v.lang || '')
    );
    if (exact) {
      cachedPinnedVoice = exact;
      return exact;
    }
  }

  const anyLocalUs = voices.find((v) => v.localService && /^en[-_]?us/i.test(v.lang || ''));
  if (anyLocalUs) {
    cachedPinnedVoice = anyLocalUs;
    return anyLocalUs;
  }

  const anyUs = voices.find((v) => /^en[-_]?us/i.test(v.lang || ''));
  if (anyUs) {
    cachedPinnedVoice = anyUs;
    return anyUs;
  }

  return null;
};

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  // Khởi động sớm danh sách giọng của trình duyệt cho nhánh fallback
  try {
    window.speechSynthesis.getVoices();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        cachedPinnedVoice = null;
        getPinnedSpeechVoice();
      });
    }
  } catch {
    // Bỏ qua nếu môi trường không hỗ trợ
  }
}

const clearFallbackTimer = () => {
  if (activeFallbackTimer) {
    clearTimeout(activeFallbackTimer);
    activeFallbackTimer = null;
  }
};

/**
 * Dừng ngay lập tức mọi âm thanh đang phát (cả MP3 lẫn Web Speech API).
 */
export const stopVoicePlayback = () => {
  activePlayToken += 1;
  clearFallbackTimer();

  if (activeAudio) {
    try {
      activeAudio.onloadedmetadata = null;
      activeAudio.onplaying = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Bỏ qua
    }
    activeAudio = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Bỏ qua
    }
  }
};

const clampPlaybackRate = (rawRate, slow = false) => {
  if (typeof rawRate === 'number' && Number.isFinite(rawRate)) {
    return Math.min(1.5, Math.max(0.5, rawRate));
  }
  return slow ? 0.75 : 1.0;
};

const applyAudioPlaybackRate = (audio, targetRate) => {
  if (!audio) return;
  try {
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
    // Safari yêu cầu đặt cả defaultPlaybackRate lẫn playbackRate để không bị reset về 1.0 khi bấm play()
    audio.defaultPlaybackRate = targetRate;
    audio.playbackRate = targetRate;
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ
  }
};

const speakViaPinnedTTS = (cleanText, token, { slow = false, rate, onStart, onEnd } = {}) => {
  if (token !== activePlayToken) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !cleanText) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const pinned = getPinnedSpeechVoice();
    if (pinned) {
      utterance.voice = pinned;
      utterance.lang = pinned.lang || 'en-US';
    } else {
      utterance.lang = 'en-US';
    }
    const targetRate = clampPlaybackRate(rate, slow);
    utterance.rate = Math.min(1.4, Math.max(0.45, Number((0.92 * targetRate).toFixed(2))));
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onstart = () => {
      if (token === activePlayToken) onStart?.();
    };
    utterance.onend = () => {
      if (token === activePlayToken) onEnd?.();
    };
    utterance.onerror = () => {
      if (token === activePlayToken) onEnd?.();
    };

    onStart?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    if (token === activePlayToken) onEnd?.();
  }
};

/**
 * Phát âm thống nhất cho 1 từ/cụm từ bằng giọng Mỹ chuẩn duy nhất (Youdao US) + cache RAM.
 * Hỗ trợ chỉnh tốc độ thực (`rate`: 0.5x -> 1.25x, giữ nguyên cao độ giọng) trên cả Safari & Chrome.
 * Tự động fallback sang giọng TTS cố định nếu mạng lỗi hoặc phản hồi quá chậm.
 */
export const speakVocabVoice = (rawText, options = {}) => {
  const cleanText = normalizeVoiceText(rawText);
  if (!cleanText) {
    options.onEnd?.();
    return;
  }

  const { slow = false, rate, onStart, onEnd } = options;
  const targetRate = clampPlaybackRate(rate, slow);

  stopVoicePlayback();
  const token = activePlayToken;

  const entry = getOrCreateCachedAudio(cleanText);
  if (!entry || !entry.audio) {
    speakViaPinnedTTS(cleanText, token, { slow, rate: targetRate, onStart, onEnd });
    return;
  }

  const { audio } = entry;
  activeAudio = audio;
  let hasStarted = false;
  let hasFallenBack = false;

  const triggerFallback = () => {
    if (hasFallenBack || token !== activePlayToken) return;
    hasFallenBack = true;
    clearFallbackTimer();
    try {
      audio.onloadedmetadata = null;
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    } catch {
      // Bỏ qua
    }
    if (activeAudio === audio) activeAudio = null;
    // Gỡ khỏi cache nếu lỗi để lần sau thử tải lại sạch sẽ
    audioCache.delete(getCacheKey(cleanText));
    speakViaPinnedTTS(cleanText, token, { slow, rate: targetRate, onStart, onEnd });
  };

  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Bỏ qua nếu chưa có metadata
  }

  audio.volume = 1.0;
  applyAudioPlaybackRate(audio, targetRate);

  audio.onloadedmetadata = () => {
    if (token !== activePlayToken) return;
    applyAudioPlaybackRate(audio, targetRate);
  };

  audio.onplaying = () => {
    if (token !== activePlayToken) return;
    hasStarted = true;
    clearFallbackTimer();
    // Ép lại playbackRate sau khi Safari bắt đầu phát để đảm bảo đúng tốc độ chọn
    applyAudioPlaybackRate(audio, targetRate);
    onStart?.();
  };

  audio.onended = () => {
    if (token !== activePlayToken) return;
    clearFallbackTimer();
    if (activeAudio === audio) activeAudio = null;
    onEnd?.();
  };

  audio.onerror = () => {
    triggerFallback();
  };

  // Nếu file chưa được buffer trước và mạng quá chậm -> fallback sớm sang TTS cố định để không treo
  if (audio.readyState < 2) {
    activeFallbackTimer = setTimeout(() => {
      if (!hasStarted && token === activePlayToken && audio.readyState < 2) {
        triggerFallback();
      }
    }, COLD_LOAD_FALLBACK_TIMEOUT_MS);
  }

  try {
    onStart?.();
    const playPromise = audio.play();
    applyAudioPlaybackRate(audio, targetRate);
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (token === activePlayToken) {
            applyAudioPlaybackRate(audio, targetRate);
          }
        })
        .catch((err) => {
          // AbortError do bấm từ khác liên tiếp không phải lỗi mạng
          if (token !== activePlayToken || err?.name === 'AbortError') return;
          triggerFallback();
        });
    }
  } catch {
    triggerFallback();
  }
};
