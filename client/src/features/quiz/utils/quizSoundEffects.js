/**
 * Synthesized 2D Cosmic Quiz Sound Effects (Web Audio API)
 * - Không cần tải file âm thanh ngoài -> phản hồi 0ms ngay khoảnh khắc chọn đáp án.
 * - Âm sắc marimba / chuông trong trẻo, êm tai dù làm hàng trăm câu liên tiếp.
 * - Tương thích đầy đủ Safari macOS (webkitAudioContext + auto-resume).
 */

export const QUIZ_SFX_STORAGE_KEY = 'lexiconvocab_quiz_sfx_enabled_v1';

let sharedAudioCtx = null;

export const loadQuizSfxEnabled = () => {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(QUIZ_SFX_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
};

export const saveQuizSfxEnabled = (enabled) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUIZ_SFX_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
};

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

const playTone = (ctx, { freq, startTime, duration, peakGain = 0.16, type = 'triangle', filterFreq = null }) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  // Envelope mượt tránh tiếng "tách" (click) ở đầu & cuối sóng
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
};

/**
 * Âm thanh trả lời ĐÚNG: 2 nốt chuông trong sáng đi lên (C5 -> G5),
 * chuỗi đúng >= 3 thêm nốt lấp lánh nhẹ (C6) tạo cảm giác hứng khởi.
 */
export const playCorrectSound = (streak = 1) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;

    // Nốt 1: E5 (659.25 Hz)
    playTone(ctx, { freq: 659.25, startTime: now, duration: 0.14, peakGain: 0.15, type: 'triangle' });
    playTone(ctx, { freq: 1318.5, startTime: now, duration: 0.11, peakGain: 0.045, type: 'sine' });

    // Nốt 2: A5 (880 Hz) hoặc B5 nếu chuỗi cao
    const secondFreq = streak >= 3 ? 987.77 : 880.0;
    playTone(ctx, { freq: secondFreq, startTime: now + 0.075, duration: 0.22, peakGain: 0.17, type: 'triangle' });
    playTone(ctx, { freq: secondFreq * 2, startTime: now + 0.075, duration: 0.16, peakGain: 0.04, type: 'sine' });

    // Chuỗi >= 3: thêm nốt sáng thứ 3 ngắn gọn (E6)
    if (streak >= 3) {
      playTone(ctx, { freq: 1318.51, startTime: now + 0.145, duration: 0.2, peakGain: 0.11, type: 'sine' });
    }
  } catch {
    // Bỏ qua lỗi audio
  }
};

/**
 * Âm thanh trả lời SAI: 2 nốt trầm mềm đi xuống (lọc lowpass êm tai, không chói gắt).
 */
export const playWrongSound = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;

    // Nốt 1: D4 (293.66 Hz)
    playTone(ctx, {
      freq: 293.66,
      startTime: now,
      duration: 0.14,
      peakGain: 0.16,
      type: 'triangle',
      filterFreq: 720,
    });

    // Nốt 2: Bb3 (233.08 Hz)
    playTone(ctx, {
      freq: 233.08,
      startTime: now + 0.095,
      duration: 0.22,
      peakGain: 0.17,
      type: 'triangle',
      filterFreq: 620,
    });
  } catch {
    // Bỏ qua lỗi audio
  }
};

/**
 * Âm thanh phóng tên lửa 2D khi bấm "Bắt đầu bài kiểm tra":
 * - Khớp nhịp với chuỗi bay của QuizLaunchOverlay2D (~520ms):
 *   1) Nhịp khởi động trầm ấm (0->120ms)
 *   2) Luồng gió phản lực lọc bandpass quét ngang (30->480ms, êm tai, không gắt)
 *   3) Hợp âm sao sáng gọn (260->520ms) kết thúc sạch trước khi câu Nghe bắt đầu đọc.
 */
export const playQuizLaunchSound = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;

    // 1. Nhịp kích hoạt động cơ (rising triangle sweep: 196Hz -> 440Hz)
    const thrustOsc = ctx.createOscillator();
    const thrustGain = ctx.createGain();
    thrustOsc.type = 'triangle';
    thrustOsc.frequency.setValueAtTime(196, now);
    thrustOsc.frequency.exponentialRampToValueAtTime(440, now + 0.19);
    thrustGain.gain.setValueAtTime(0.0001, now);
    thrustGain.gain.linearRampToValueAtTime(0.14, now + 0.025);
    thrustGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    thrustOsc.connect(thrustGain);
    thrustGain.connect(ctx.destination);
    thrustOsc.start(now);
    thrustOsc.stop(now + 0.26);

    // 2. Luồng whoosh phản lực 2D (filtered noise sweep)
    const noiseDuration = 0.46;
    const sampleRate = ctx.sampleRate;
    const bufferSize = Math.floor(sampleRate * noiseDuration);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(2.0, now);
    bandpass.frequency.setValueAtTime(280, now + 0.02);
    bandpass.frequency.exponentialRampToValueAtTime(2100, now + 0.23);
    bandpass.frequency.exponentialRampToValueAtTime(520, now + noiseDuration);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now + 0.02);
    noiseGain.gain.linearRampToValueAtTime(0.11, now + 0.14);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + noiseDuration);

    noiseSrc.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSrc.start(now + 0.02);
    noiseSrc.stop(now + noiseDuration + 0.02);

    // 3. Tiếng sao vũ trụ lấp lánh khi tên lửa vút qua (G5 -> C6)
    playTone(ctx, { freq: 783.99, startTime: now + 0.22, duration: 0.16, peakGain: 0.11, type: 'triangle' });
    playTone(ctx, { freq: 1046.5, startTime: now + 0.3, duration: 0.22, peakGain: 0.13, type: 'sine' });
  } catch {
    // Bỏ qua lỗi audio
  }
};

/**
 * Âm thanh hoàn thành bài kiểm tra khi chuyển sang màn Tổng kết.
 */
export const playQuizCompleteSound = (accuracy = 80) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const notes =
      accuracy >= 60
        ? [523.25, 659.25, 783.99, 1046.5] // C5 -> E5 -> G5 -> C6
        : [523.25, 587.33, 659.25]; // C5 -> D5 -> E5

    notes.forEach((freq, idx) => {
      playTone(ctx, {
        freq,
        startTime: now + idx * 0.085,
        duration: idx === notes.length - 1 ? 0.34 : 0.16,
        peakGain: idx === notes.length - 1 ? 0.16 : 0.12,
        type: 'triangle',
      });
    });
  } catch {
    // Bỏ qua lỗi audio
  }
};
