import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { resolveVocabRelations } from '../../../utils/vocabRelations';
import { toDisplayImageUrl } from '../../../utils/imageUrl';
import { fetchPhoneticAndAudio } from '../../../utils/phoneticUtils';
import {
  isVocabStarred,
  isVocabBookmarked,
  toggleVocabStarred,
  toggleVocabBookmarked,
} from '../../../utils/userVocabPreferences';
import {
  getFlashcardVocabKey,
  compactVocabForFlashcardStorage,
  saveFlashcardSessionToStorage,
  clearFlashcardSessionFromStorage,
} from '../utils/flashcardStorage';
import { preloadVoices, stopVoicePlayback } from '../../../utils/voiceEngine';

const toTextList = (list, single) => {
  const source = Array.isArray(list) && list.length > 0 ? list : [single];
  return Array.from(
    new Set(source.map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean))
  );
};

const shuffleArray = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const getPosMeta = (vocab) => {
  const pos = (vocab?.pos || vocab?.forms?.[0]?.pos || '').toLowerCase();
  const countability = vocab?.countability || vocab?.forms?.[0]?.countability;

  switch (pos) {
    case 'n':
    case 'noun':
      return {
        label: countability ? `Noun ${countability}` : 'Noun',
        className: 'bg-pos-noun-bg text-pos-noun-text border-blue-200',
      };
    case 'v':
    case 'verb':
      return {
        label: 'Verb',
        className: 'bg-pos-verb-bg text-pos-verb-text border-red-200',
      };
    case 'adj':
    case 'adjective':
      return {
        label: 'Adjective',
        className: 'bg-pos-adj-bg text-pos-adj-text border-emerald-200',
      };
    case 'adv':
    case 'adverb':
      return {
        label: 'Adverb',
        className: 'bg-pos-adv-bg text-pos-adv-text border-purple-200',
      };
    case 'phrasal_verb':
    case 'phrasal verb':
      return {
        label: 'Phrasal Verb',
        className: 'bg-teal-50 text-teal-800 border-teal-300',
      };
    case 'idiom':
    case 'idioms':
      return {
        label: 'Idioms / Cụm từ',
        className: 'bg-amber-100 text-amber-800 border-amber-300',
      };
    case 'collocation':
    case 'collocations':
      return {
        label: 'Collocation',
        className: 'bg-indigo-50 text-indigo-800 border-indigo-300',
      };
    default:
      return pos
        ? {
            label: vocab?.posLabel || pos,
            className: 'bg-slate-100 text-slate-700 border-slate-200',
          }
        : null;
  }
};

/**
 * 2D Vector Soundwave SVG: 4 thanh sóng âm gọn gàng, nhún mượt khi đang phát âm
 */
function VectorSoundWave({ active = false, light = false }) {
  const barColor = light ? 'currentColor' : '#E31E24';
  const delays = ['0ms', '130ms', '260ms', '90ms'];
  const heights = [8, 15, 12, 7];

  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {heights.map((h, i) => {
        const y = (18 - h) / 2;
        return (
          <rect
            key={i}
            x={2 + i * 4}
            y={y}
            width="2.4"
            height={h}
            rx="1.2"
            fill={barColor}
            className={active ? 'flashcard-wave-bar' : ''}
            style={active ? { animationDelay: delays[i] } : undefined}
          />
        );
      })}
    </svg>
  );
}

/**
 * Trích xuất các tầng nội dung của 1 từ vựng theo đúng thứ tự mở dần:
 * 0. Từ tiếng Anh (Mặt trước)
 * 1. Ảnh minh họa (nếu có)
 * 2. Nghĩa tiếng Việt & Ví dụ / Ghi chú
 * 3. Pattern kèm nghĩa (nếu có)
 * 4. Collocation / Phrasal Verb kèm nghĩa (nếu có)
 * 5. Đồng nghĩa & Nghĩa tương đương (nếu có)
 */
function buildCardLayers(vocab, allVocabs, failedImageSrc) {
  if (!vocab) {
    return {
      layers: [],
      imageUrl: '',
      meanings: [],
      patterns: [],
      collocations: [],
      phrasalVerbs: [],
      synonyms: [],
      closeMeanings: [],
      isPhrasePos: false,
    };
  }

  const posLower = (vocab.pos || vocab.forms?.[0]?.pos || '').toLowerCase();
  const isCollocation = posLower === 'collocation' || posLower === 'collocations';
  const isPhrasal = posLower === 'phrasal_verb' || posLower === 'phrasal verb';
  const isPhrasePos =
    posLower === 'idiom' || posLower === 'idioms' || isPhrasal || isCollocation;

  const rawImg = toDisplayImageUrl(vocab.imageUrl);
  const imageUrl = rawImg && rawImg !== failedImageSrc ? rawImg : '';

  const patterns = isPhrasePos
    ? []
    : (vocab.forms || []).filter(
        (f) =>
          Boolean(
            f.pattern &&
              f.pattern.trim() &&
              f.type !== 'phrasal_verb' &&
              f.pos !== 'phrasal_verb'
          )
      );

  const collocations =
    isPhrasePos || isPhrasal
      ? []
      : (vocab.forms || []).filter(
          (f) =>
            Boolean(
              f.collocation &&
                f.collocation.trim() &&
                f.type !== 'phrasal_verb' &&
                f.pos !== 'phrasal_verb' &&
                !f.type?.includes('phrasal')
            )
        );

  const phrasalVerbs = (vocab.forms || []).filter(
    (f) =>
      f.type === 'phrasal_verb' ||
      f.pos === 'phrasal_verb' ||
      Boolean(f.phrase) ||
      (isPhrasal && (f.collocation || f.pattern))
  );

  const cleanWord = (vocab.word || '').trim().toLowerCase();
  const relatedCollocations = isCollocation
    ? []
    : (allVocabs || [])
        .filter((v) => {
          const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
          if (vPos !== 'collocation' && vPos !== 'collocations') return false;
          const f = v.forms?.[0] || {};
          const fAnchor = (v.anchorWord || f.anchorWord || '').toLowerCase();
          const fKeywords = (f.keywords || f.collocation || '').toLowerCase();
          const tokens = (v.word || '')
            .toLowerCase()
            .replace(/[^a-zA-Z\s'-]/g, ' ')
            .split(/\s+/);
          return (
            fAnchor === cleanWord ||
            fKeywords.includes(cleanWord) ||
            tokens.includes(cleanWord)
          );
        })
        .map((rc) => ({
          collocation: rc.word,
          meaning: rc.meaning || rc.meanings?.[0] || rc.forms?.[0]?.meaning || '',
          example: rc.forms?.[0]?.example || '',
          note: rc.forms?.[0]?.note || '',
        }));

  const allCollocations = [...collocations, ...relatedCollocations];

  let details = vocab.meaningDetails;
  if (typeof details === 'string') {
    try {
      details = JSON.parse(details);
    } catch {}
  }
  if ((!details || details.length === 0) && vocab.meaningDetailsJson) {
    try {
      details = JSON.parse(vocab.meaningDetailsJson);
    } catch {}
  }

  let parsedMeanings = [];
  if (Array.isArray(details) && details.length > 0) {
    parsedMeanings = details
      .map((md) => ({
        text: (md.text || md.meaning || '').trim(),
        exampleList: toTextList(md.exampleList, md.example),
        noteList: toTextList(
          md.noteList,
          md.note || (typeof md.notes === 'string' ? md.notes : '')
        ),
      }))
      .filter((m) => m.text);
  } else if (Array.isArray(vocab.meanings) && vocab.meanings.length > 0) {
    parsedMeanings = vocab.meanings
      .map((m) =>
        typeof m === 'string'
          ? { text: m.trim(), exampleList: [], noteList: [] }
          : {
              text: (m.text || m.meaning || '').trim(),
              exampleList: toTextList(m.exampleList, m.example),
              noteList: toTextList(
                m.noteList,
                m.note || (typeof m.notes === 'string' ? m.notes : '')
              ),
            }
      )
      .filter((m) => m.text);
  } else {
    const rawMeaning = vocab.meaning || vocab.forms?.[0]?.meaning || '';
    if (rawMeaning && rawMeaning.includes(';')) {
      parsedMeanings = rawMeaning
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ text, exampleList: [], noteList: [] }));
    } else if (rawMeaning) {
      parsedMeanings = [{ text: rawMeaning, exampleList: [], noteList: [] }];
    }
  }

  const hasMeaningExtras = parsedMeanings.some(
    (m) => m.exampleList.length > 0 || m.noteList.length > 0
  );
  if (!hasMeaningExtras && parsedMeanings.length > 0) {
    const baseForms = (vocab.forms || []).filter(
      (f) => !f.pattern && !f.collocation && f.type !== 'phrasal_verb'
    );
    const extraExamples = Array.from(
      new Set(baseForms.map((f) => (f.example || '').trim()).filter(Boolean))
    );
    const extraNotes = Array.from(
      new Set(baseForms.map((f) => (f.note || '').trim()).filter(Boolean))
    );
    if (extraExamples.length > 0 || extraNotes.length > 0) {
      parsedMeanings[0] = {
        ...parsedMeanings[0],
        exampleList: extraExamples,
        noteList: extraNotes,
      };
    }
  }

  if (parsedMeanings.length === 0) {
    parsedMeanings = [{ text: 'Chưa cập nhật nghĩa', exampleList: [], noteList: [] }];
  }

  const relations = resolveVocabRelations(vocab, allVocabs);
  const splitWords = (val) =>
    (typeof val === 'string'
      ? val.split(/[,;\n]/)
      : Array.isArray(val)
      ? val
      : []
    )
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);

  const collectUnique = (rawArr) => {
    const seen = new Set();
    return rawArr.filter((w) => {
      const c = (w || '').trim().toLowerCase();
      if (!c || c === cleanWord || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  };

  const mdSyn = Array.isArray(details)
    ? details.flatMap((d) => [...splitWords(d.synonyms), ...splitWords(d.synonym)])
    : [];
  const mdClose = Array.isArray(details)
    ? details.flatMap((d) => [...splitWords(d.closeMeanings), ...splitWords(d.nearSynonyms)])
    : [];

  const synonyms = collectUnique([
    ...splitWords(vocab.synonyms),
    ...splitWords(vocab.synonym),
    ...mdSyn,
    ...(relations.synonyms || []),
  ]);

  const closeMeanings = collectUnique([
    ...splitWords(vocab.closeMeanings),
    ...splitWords(vocab.nearSynonyms),
    ...mdClose,
    ...(relations.closeMeanings || []),
  ]);

  const layers = [{ id: 'word', label: 'Từ vựng', icon: 'translate' }];
  if (imageUrl) {
    layers.push({ id: 'image', label: 'Ảnh minh họa', icon: 'image' });
  }
  layers.push({ id: 'meaning', label: 'Nghĩa tiếng Việt', icon: 'description' });
  if (patterns.length > 0) {
    layers.push({ id: 'pattern', label: 'Pattern', icon: 'account_tree' });
  }
  if (allCollocations.length > 0 || phrasalVerbs.length > 0) {
    layers.push({
      id: 'collocation',
      label: allCollocations.length > 0 ? 'Collocation' : 'Phrasal Verb',
      icon: 'link',
    });
  }
  if (synonyms.length > 0 || closeMeanings.length > 0) {
    layers.push({ id: 'relations', label: 'Đồng & gần nghĩa', icon: 'sync_alt' });
  }

  return {
    layers,
    imageUrl,
    meanings: parsedMeanings,
    patterns,
    collocations: allCollocations,
    phrasalVerbs,
    synonyms,
    closeMeanings,
    isPhrasePos,
  };
}

const reconstructDeckFromIds = (sourceWords, deckIds) => {
  if (!Array.isArray(sourceWords) || sourceWords.length === 0) return [];
  if (!Array.isArray(deckIds) || deckIds.length === 0) return [...sourceWords];
  const byKey = new Map();
  sourceWords.forEach((w) => {
    const k = getFlashcardVocabKey(w);
    if (k && !byKey.has(k)) byKey.set(k, w);
  });
  const ordered = [];
  const used = new Set();
  deckIds.forEach((id) => {
    const key = String(id);
    if (byKey.has(key) && !used.has(key)) {
      ordered.push(byKey.get(key));
      used.add(key);
    }
  });
  sourceWords.forEach((w) => {
    const k = getFlashcardVocabKey(w);
    if (k && !used.has(k)) {
      ordered.push(w);
      used.add(k);
    }
  });
  return ordered.length > 0 ? ordered : [...sourceWords];
};

export default function FlashcardStage({
  words = [],
  allVocabs = [],
  title = 'Luyện Flashcard',
  restoredSession = null,
  onPronounce,
  onExit,
  isExiting = false,
}) {
  const [deck, setDeck] = useState(() => {
    if (Array.isArray(restoredSession?.deck) && restoredSession.deck.length > 0) {
      return restoredSession.deck;
    }
    if (Array.isArray(restoredSession?.deckIds) && restoredSession.deckIds.length > 0 && words.length > 0) {
      return reconstructDeckFromIds(words, restoredSession.deckIds);
    }
    return [...words];
  });
  const [currentIndex, setCurrentIndex] = useState(() => {
    const raw = Number(restoredSession?.currentIndex);
    if (!Number.isFinite(raw) || raw < 0) return 0;
    const initLen =
      Array.isArray(restoredSession?.deck) && restoredSession.deck.length > 0
        ? restoredSession.deck.length
        : words.length;
    return initLen > 0 ? Math.min(Math.floor(raw), initLen - 1) : Math.floor(raw);
  });
  const [revealStep, setRevealStep] = useState(() => {
    const raw = Number(restoredSession?.revealStep);
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  });
  const [lastBackStep, setLastBackStep] = useState(() => {
    const raw = Number(restoredSession?.lastBackStep);
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
  });
  const [studyMode, setStudyMode] = useState(() =>
    restoredSession?.studyMode === 'quick' ? 'quick' : 'step'
  ); // 'step' | 'quick'
  const [isShuffled, setIsShuffled] = useState(() => Boolean(restoredSession?.isShuffled));
  const [autoPlayAudio, setAutoPlayAudio] = useState(() =>
    typeof restoredSession?.autoPlayAudio === 'boolean' ? restoredSession.autoPlayAudio : true
  );
  const [isCompleted, setIsCompleted] = useState(() => Boolean(restoredSession?.isCompleted));
  const [slideDir, setSlideDir] = useState('none'); // 'next' | 'prev' | 'none'
  const [flipPhase, setFlipPhase] = useState('idle'); // 'idle' | 'out' | 'in'
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [failedImageSrc, setFailedImageSrc] = useState('');
  const [visitedSet, setVisitedSet] = useState(() => {
    if (Array.isArray(restoredSession?.visitedIndices) && restoredSession.visitedIndices.length > 0) {
      return new Set(
        restoredSession.visitedIndices
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 0)
      );
    }
    return new Set([0]);
  });

  const flipTimersRef = useRef([]);
  const speakTimerRef = useRef(null);
  const prevWordsSignatureRef = useRef(
    words.map((w) => getFlashcardVocabKey(w)).join('|')
  );

  const clearFlipTimers = useCallback(() => {
    flipTimersRef.current.forEach((id) => clearTimeout(id));
    flipTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearFlipTimers();
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      stopVoicePlayback();
    };
  }, [clearFlipTimers]);

  // Chỉ reset bộ thẻ khi danh sách từ thực sự đổi (không ghi đè phiên vừa khôi phục sau F5)
  useEffect(() => {
    const nextSig = words.map((w) => getFlashcardVocabKey(w)).join('|');
    if (nextSig === prevWordsSignatureRef.current) return;
    const prevSig = prevWordsSignatureRef.current;
    prevWordsSignatureRef.current = nextSig;

    // Trường hợp khôi phục lite (khi localStorage chỉ lưu IDs, chờ vocabList tải xong sau F5):
    // khôi phục đúng thứ tự deck & giữ nguyên currentIndex/revealStep đang học dở.
    if (!prevSig && words.length > 0 && restoredSession) {
      const hydratedDeck = reconstructDeckFromIds(words, restoredSession.deckIds);
      setDeck(hydratedDeck);
      setCurrentIndex((prev) =>
        hydratedDeck.length > 0 ? Math.min(prev, hydratedDeck.length - 1) : 0
      );
      return;
    }

    clearFlipTimers();
    setDeck([...words]);
    setCurrentIndex(0);
    setRevealStep(0);
    setLastBackStep(1);
    setFlipPhase('idle');
    setIsCompleted(false);
    setIsShuffled(false);
    setVisitedSet(new Set([0]));
  }, [words, restoredSession, clearFlipTimers]);

  // Đồng bộ phiên học Flashcard tạm vào localStorage để F5 không bị thoát; xóa ngay khi thoát
  const compactWords = useMemo(
    () => words.map(compactVocabForFlashcardStorage).filter(Boolean),
    [words]
  );
  const wordIds = useMemo(
    () => words.map(getFlashcardVocabKey).filter(Boolean),
    [words]
  );
  const compactDeck = useMemo(
    () => deck.map(compactVocabForFlashcardStorage).filter(Boolean),
    [deck]
  );
  const deckIds = useMemo(
    () => deck.map(getFlashcardVocabKey).filter(Boolean),
    [deck]
  );

  useEffect(() => {
    if (isExiting) return;
    if (compactDeck.length === 0 && compactWords.length === 0 && wordIds.length === 0) return;

    saveFlashcardSessionToStorage({
      title,
      words: compactWords,
      wordIds,
      deck: compactDeck,
      deckIds,
      currentIndex,
      revealStep,
      lastBackStep,
      studyMode,
      isShuffled,
      autoPlayAudio,
      isCompleted,
      visitedIndices: Array.from(visitedSet),
    });
  }, [
    isExiting,
    title,
    compactWords,
    wordIds,
    compactDeck,
    deckIds,
    currentIndex,
    revealStep,
    lastBackStep,
    studyMode,
    isShuffled,
    autoPlayAudio,
    isCompleted,
    visitedSet,
  ]);

  const handleExitClean = useCallback(() => {
    stopVoicePlayback();
    clearFlashcardSessionFromStorage();
    if (onExit) onExit();
  }, [onExit]);

  const rawCurrentVocab = deck[currentIndex] || null;
  const currentVocab = useMemo(() => {
    if (!rawCurrentVocab) return null;
    if (!Array.isArray(allVocabs) || allVocabs.length === 0) return rawCurrentVocab;
    const key = getFlashcardVocabKey(rawCurrentVocab);
    return allVocabs.find((v) => getFlashcardVocabKey(v) === key) || rawCurrentVocab;
  }, [rawCurrentVocab, allVocabs]);

  const [isStarred, setIsStarred] = useState(() =>
    currentVocab ? isVocabStarred(currentVocab) : false
  );
  const [isBookmarked, setIsBookmarked] = useState(() =>
    currentVocab ? isVocabBookmarked(currentVocab) : false
  );

  useEffect(() => {
    setIsStarred(currentVocab ? isVocabStarred(currentVocab) : false);
    setIsBookmarked(currentVocab ? isVocabBookmarked(currentVocab) : false);
  }, [currentVocab]);

  const cardData = useMemo(
    () => buildCardLayers(currentVocab, allVocabs, failedImageSrc),
    [currentVocab, allVocabs, failedImageSrc]
  );

  const maxStep = Math.max(0, cardData.layers.length - 1);
  const isFrontFace = revealStep === 0;
  const isFullyRevealed = revealStep >= maxStep;

  const [phonetic, setPhonetic] = useState('');
  const [audioUrl, setAudioUrl] = useState('');

  useEffect(() => {
    if (!currentVocab?.word) {
      setPhonetic('');
      setAudioUrl('');
      return;
    }
    if (cardData.isPhrasePos) {
      setPhonetic('');
      setAudioUrl('');
      return;
    }

    const currentPhon = currentVocab.phonetic || '';
    const isDummy =
      !currentPhon ||
      currentPhon === `/${currentVocab.word}/` ||
      currentPhon === `/${currentVocab.word.toLowerCase()}/`;

    setPhonetic(currentPhon);
    setAudioUrl(currentVocab.audioUrl || '');

    if (isDummy) {
      let active = true;
      fetchPhoneticAndAudio(currentVocab.word.trim())
        .then(({ phonetic: foundPhonetic, audio: foundAudio }) => {
          if (!active) return;
          if (foundPhonetic) setPhonetic(foundPhonetic.trim());
          if (foundAudio && !currentVocab.audioUrl) setAudioUrl(foundAudio);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [currentVocab, cardData.isPhrasePos]);

  // Tải trước âm thanh cho thẻ hiện tại + 3 thẻ kế tiếp + thẻ trước đó để phát gần như tức thì (~0ms)
  useEffect(() => {
    if (isCompleted || deck.length === 0) return;
    const upcoming = [
      deck[currentIndex],
      deck[currentIndex + 1],
      deck[currentIndex + 2],
      deck[currentIndex + 3],
      deck[currentIndex - 1],
    ].filter(Boolean);
    preloadVoices(upcoming, 5);
  }, [deck, currentIndex, isCompleted]);

  const triggerPronounce = useCallback(
    (word, url) => {
      if (!onPronounce || !word) return;
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      setIsSpeaking(true);
      // Fallback an toàn tối đa 4.5s nếu sự kiện onEnd không kích hoạt
      speakTimerRef.current = setTimeout(() => setIsSpeaking(false), 4500);
      onPronounce(word, url, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          if (speakTimerRef.current) {
            clearTimeout(speakTimerRef.current);
            speakTimerRef.current = null;
          }
          setIsSpeaking(false);
        },
      });
    },
    [onPronounce]
  );

  // Tự động phát âm khi chuyển sang từ mới
  useEffect(() => {
    if (!autoPlayAudio || !currentVocab?.word || isCompleted) return;
    const timer = setTimeout(() => {
      triggerPronounce(currentVocab.word, currentVocab.audioUrl || audioUrl);
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, isCompleted, autoPlayAudio]);

  /**
   * Chuyển bước kèm hiệu ứng 2D Vector Card Flip khi lật giữa Mặt trước (0) ↔ Mặt sau (>=1)
   */
  const transitionToStep = useCallback(
    (targetStep) => {
      const clamped = Math.max(0, Math.min(maxStep, targetStep));
      const crossingFace =
        (revealStep === 0 && clamped > 0) || (revealStep > 0 && clamped === 0);

      if (clamped > 0) {
        setLastBackStep(clamped);
      }

      if (!crossingFace) {
        setRevealStep(clamped);
        return;
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        setRevealStep(clamped);
        return;
      }

      clearFlipTimers();
      setFlipPhase('out');
      const midTimer = setTimeout(() => {
        setRevealStep(clamped);
        setFlipPhase('in');
      }, 165);
      const endTimer = setTimeout(() => {
        setFlipPhase('idle');
      }, 420);
      flipTimersRef.current = [midTimer, endTimer];
    },
    [revealStep, maxStep, clearFlipTimers]
  );

  const isLayerVisible = (layerId) => {
    const idx = cardData.layers.findIndex((l) => l.id === layerId);
    return idx !== -1 && revealStep >= idx;
  };

  const handleJumpToCard = useCallback(
    (idx) => {
      if (idx < 0 || idx >= deck.length) return;
      clearFlipTimers();
      setFlipPhase('idle');
      setSlideDir(idx >= currentIndex ? 'next' : 'prev');
      setCurrentIndex(idx);
      setRevealStep(0);
      setLastBackStep(1);
      setIsCompleted(false);
      setVisitedSet((prev) => new Set(prev).add(idx));
    },
    [currentIndex, deck.length, clearFlipTimers]
  );

  const handleGoNextCard = useCallback(() => {
    clearFlipTimers();
    setFlipPhase('idle');
    if (currentIndex < deck.length - 1) {
      const nextIdx = currentIndex + 1;
      setSlideDir('next');
      setCurrentIndex(nextIdx);
      setRevealStep(0);
      setLastBackStep(1);
      setVisitedSet((prev) => new Set(prev).add(nextIdx));
    } else {
      setIsCompleted(true);
    }
  }, [currentIndex, deck.length, clearFlipTimers]);

  const handleGoPrevCard = useCallback(() => {
    clearFlipTimers();
    setFlipPhase('idle');
    if (isCompleted) {
      setIsCompleted(false);
      setSlideDir('prev');
      setRevealStep(0);
      return;
    }
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      setSlideDir('prev');
      setCurrentIndex(prevIdx);
      setRevealStep(0);
      setLastBackStep(1);
      setVisitedSet((prev) => new Set(prev).add(prevIdx));
    }
  }, [currentIndex, isCompleted, clearFlipTimers]);

  // [MOBILE] Vuốt ngang trên thẻ để chuyển thẻ (thay cho phím ←/→ trên điện thoại). Chạm để lật vẫn giữ nguyên.
  const swipeStartRef = useRef(null);
  const handleCardTouchStart = (e) => {
    const t = e.touches?.[0];
    swipeStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const handleCardTouchEnd = (e) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches?.[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0) {
      if (!isCompleted) handleGoNextCard();
    } else {
      handleGoPrevCard();
    }
  };

  const handleRevealNext = useCallback(() => {
    if (isCompleted || flipPhase !== 'idle') return;
    if (revealStep >= maxStep) {
      handleGoNextCard();
      return;
    }
    if (studyMode === 'quick') {
      transitionToStep(maxStep);
    } else {
      transitionToStep(revealStep + 1);
    }
  }, [
    isCompleted,
    flipPhase,
    revealStep,
    maxStep,
    studyMode,
    handleGoNextCard,
    transitionToStep,
  ]);

  const handleFlipFrontBack = useCallback(() => {
    if (isCompleted || flipPhase !== 'idle') return;
    if (revealStep === 0) {
      transitionToStep(studyMode === 'quick' ? maxStep : Math.min(maxStep, Math.max(1, lastBackStep)));
    } else {
      transitionToStep(0);
    }
  }, [isCompleted, flipPhase, revealStep, studyMode, maxStep, lastBackStep, transitionToStep]);

  const handleRevealAllToggle = useCallback(() => {
    if (isCompleted || flipPhase !== 'idle') return;
    transitionToStep(revealStep >= maxStep ? 0 : maxStep);
  }, [isCompleted, flipPhase, revealStep, maxStep, transitionToStep]);

  const handleToggleShuffle = () => {
    clearFlipTimers();
    setFlipPhase('idle');
    if (isShuffled) {
      setDeck([...words]);
      setIsShuffled(false);
    } else {
      setDeck(shuffleArray(words));
      setIsShuffled(true);
    }
    setCurrentIndex(0);
    setRevealStep(0);
    setLastBackStep(1);
    setIsCompleted(false);
    setSlideDir('none');
    setVisitedSet(new Set([0]));
  };

  const handleRestart = (withShuffle = false) => {
    clearFlipTimers();
    setFlipPhase('idle');
    if (withShuffle) {
      setDeck(shuffleArray(words));
      setIsShuffled(true);
    } else {
      setDeck([...words]);
      setIsShuffled(false);
    }
    setCurrentIndex(0);
    setRevealStep(0);
    setLastBackStep(1);
    setIsCompleted(false);
    setSlideDir('none');
    setVisitedSet(new Set([0]));
  };

  // Phím tắt: Space/Enter (lật / mở bước tiếp), F (lật mặt trước ↔ sau), ←/→ (chuyển thẻ), R (phát âm), A (hiện hết), ESC (thoát)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        const higherModal = document.querySelector('.z-\\[60\\], .z-\\[70\\], .z-\\[80\\]');
        if (higherModal) return;
        e.preventDefault();
        handleExitClean();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (isCompleted) {
          handleRestart(false);
        } else {
          handleRevealNext();
        }
      } else if (e.key.toLowerCase() === 'f' && !isCompleted) {
        e.preventDefault();
        handleFlipFrontBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!isCompleted) handleGoNextCard();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleGoPrevCard();
      } else if (e.key.toLowerCase() === 'r' && currentVocab?.word && !isCompleted) {
        e.preventDefault();
        triggerPronounce(currentVocab.word, audioUrl || currentVocab.audioUrl);
      } else if (e.key.toLowerCase() === 'a' && !isCompleted) {
        e.preventDefault();
        handleRevealAllToggle();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleExitClean,
    isCompleted,
    handleRevealNext,
    handleFlipFrontBack,
    handleGoNextCard,
    handleGoPrevCard,
    handleRevealAllToggle,
    currentVocab,
    audioUrl,
    triggerPronounce,
  ]);

  const posMeta = getPosMeta(currentVocab);
  const nextLayer = !isFullyRevealed ? cardData.layers[revealStep + 1] : null;
  const remainingLayers = cardData.layers.slice(revealStep + 1);
  const backLayersPreview = cardData.layers.slice(1);
  const progressPct =
    deck.length > 0
      ? Math.round(((isCompleted ? deck.length : currentIndex + 1) / deck.length) * 100)
      : 0;

  if (deck.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-surface-crimson-subtle text-crimson-primary flex items-center justify-center mb-3">
          <span className="material-symbols-outlined text-[30px]">style</span>
        </div>
        <h2 className="font-headline text-lg font-bold text-slate-900">
          Chưa có từ vựng để luyện Flashcard
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          Hãy thêm ít nhất 1 từ vựng vào danh sách trước khi bắt đầu phiên ôn tập.
        </p>
        <button
          type="button"
          onClick={handleExitClean}
          className="mt-4 px-4 py-2 rounded-xl bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark transition-colors cursor-pointer"
        >
          Quay lại danh sách
        </button>
      </div>
    );
  }

  const cardDealClass =
    slideDir === 'next'
      ? 'flashcard-slide-next'
      : slideDir === 'prev'
      ? 'flashcard-slide-prev'
      : 'flashcard-card-in';

  const cardFlipClass =
    flipPhase === 'out'
      ? 'flashcard-vector-flip-out'
      : flipPhase === 'in'
      ? 'flashcard-vector-flip-in'
      : '';

  return (
    <div
      className={`min-h-full w-full flex flex-col px-5 sm:px-8 py-5 max-w-[1260px] mx-auto transition-all duration-300 ${
        isExiting ? 'flashcard-stage-exit' : 'flashcard-stage-enter'
      }`}
    >
      {/* TOP CONTROL BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#c41b26] to-[#e31e24] text-white shadow-xs shrink-0">
              <span className="material-symbols-outlined text-[19px]">style</span>
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-sm font-extrabold text-slate-900 truncate max-w-[260px] sm:max-w-[360px]">
                {title}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                {isCompleted
                  ? `Hoàn thành ${deck.length} / ${deck.length} từ`
                  : `Thẻ ${String(currentIndex + 1).padStart(2, '0')} / ${String(deck.length).padStart(2, '0')} · ${
                      isFrontFace ? 'Mặt trước' : 'Mặt sau'
                    }`}
              </span>
            </div>
          </div>

          {/* Thanh tiến độ */}
          <div className="hidden md:flex items-center gap-2.5 pl-3 border-l border-slate-200/90">
            <div className="w-36 lg:w-44 h-2 rounded-full bg-slate-200/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-crimson-primary transition-all duration-300 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-slate-600 tabular-nums w-9">
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Bộ điều khiển nhanh */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200/80"
            role="group"
            aria-label="Chế độ mở thẻ"
          >
            <button
              type="button"
              onClick={() => setStudyMode('step')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                studyMode === 'step'
                  ? 'bg-white text-crimson-primary shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mở lần lượt từng tầng kiến thức"
            >
              Từng bước
            </button>
            <button
              type="button"
              onClick={() => setStudyMode('quick')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                studyMode === 'quick'
                  ? 'bg-white text-crimson-primary shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Lật 1 phát hiện toàn bộ mặt sau"
            >
              Lật nhanh
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoPlayAudio((v) => !v)}
            className={`h-9 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              autoPlayAudio
                ? 'bg-surface-crimson-subtle text-crimson-primary border-border-crimson-tint'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title={autoPlayAudio ? 'Đang bật tự động phát âm khi chuyển thẻ' : 'Bật tự động phát âm'}
          >
            <span className="material-symbols-outlined text-[17px]">
              {autoPlayAudio ? 'volume_up' : 'volume_off'}
            </span>
            <span className="hidden sm:inline">Tự đọc</span>
          </button>

          <button
            type="button"
            onClick={handleToggleShuffle}
            className={`h-9 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              isShuffled
                ? 'bg-surface-crimson-subtle text-crimson-primary border-border-crimson-tint'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title={isShuffled ? 'Tắt xáo trộn (về thứ tự gốc)' : 'Xáo trộn thứ tự thẻ'}
          >
            <span className="material-symbols-outlined text-[17px]">shuffle</span>
            <span className="hidden sm:inline">Xáo trộn</span>
          </button>
        </div>
      </div>

      {/* MAIN FLASHCARD WORKSPACE */}
      {isCompleted ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="relative w-full max-w-lg rounded-3xl bg-white border border-slate-200/90 shadow-[0_20px_54px_-14px_rgba(15,23,42,0.12)] p-8 sm:p-10 text-center flex flex-col items-center gap-4 overflow-hidden flashcard-card-in">
            {/* Họa tiết vector vòng tròn đồng tâm */}
            <svg
              className="pointer-events-none absolute -top-14 -right-14 w-56 h-56 text-crimson-primary opacity-[0.06]"
              viewBox="0 0 200 200"
              aria-hidden="true"
            >
              <circle cx="100" cy="100" r="32" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>

            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center relative z-10">
              <span className="material-symbols-outlined text-[34px]">task_alt</span>
            </div>
            <div className="flex flex-col gap-1.5 relative z-10">
              <h2 className="font-headline text-2xl font-extrabold text-slate-900 tracking-tight">
                Hoàn thành phiên Flashcard
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Bạn đã ôn trọn vẹn{' '}
                <strong className="text-slate-900 tabular-nums">{deck.length}</strong> từ vựng trong{' '}
                <strong className="text-slate-900">{title}</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 w-full relative z-10">
              <button
                type="button"
                onClick={() => handleRestart(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <span className="material-symbols-outlined text-[17px]">replay</span>
                <span>Ôn lại từ đầu</span>
              </button>
              <button
                type="button"
                onClick={() => handleRestart(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-bold shadow-2xs transition-all cursor-pointer active:scale-95"
              >
                <span className="material-symbols-outlined text-[17px] text-crimson-primary">
                  shuffle
                </span>
                <span>Xáo trộn &amp; ôn lại</span>
              </button>
              <button
                type="button"
                onClick={handleExitClean}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all cursor-pointer active:scale-95"
              >
                <span>Quay lại danh sách</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-center gap-5 py-1 min-h-0">
          {/* PHYSICAL DECK WRAPPER: Cố định chiều rộng ổn định để lật 2D Vector mượt 60fps không giật layout */}
          <div className="relative mx-auto w-full max-w-[1040px]">
            {/* Lá bài dự bị thứ 2 phía dưới */}
            {currentIndex < deck.length - 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-7 -bottom-4 h-10 rounded-b-3xl bg-slate-100/90 border border-slate-200/75"
              />
            )}
            {/* Lá bài kế tiếp ngay dưới */}
            {currentIndex < deck.length - 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3.5 -bottom-2 h-10 rounded-b-3xl bg-white/95 border border-slate-200/90 shadow-xs"
              />
            )}

            {/* Lớp chuyển thẻ (chỉ chạy 1 lần khi đổi từ, không chạy lại sau khi lật) */}
            <div
              key={`${currentVocab?.id || currentVocab?.word}-${currentIndex}`}
              className={`relative z-10 w-full ${cardDealClass}`}
            >
              {/* THẺ FLASHCARD CHÍNH (Hiệu ứng 2D Vector Flip thuần GPU, không đổi kích thước khung) */}
              <article
                /* [MOBILE] Vuốt trái/phải để chuyển thẻ */
                onTouchStart={handleCardTouchStart}
                onTouchEnd={handleCardTouchEnd}
                className={`relative w-full rounded-3xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.11)] overflow-hidden flex flex-col [transform:translateZ(0)] ${cardFlipClass}`}
              >
              {isFrontFace ? (
                /* ================================================================ */
                /* MẶT TRƯỚC (FRONT COVER): TẬP TRUNG, SANG TRỌNG, GỢI NHỚ TỨC THÌ */
                /* ================================================================ */
                <div
                  onClick={handleRevealNext}
                  /* [MOBILE] Thẻ thấp hơn trên điện thoại màn nhỏ để còn thấy thanh điều khiển */
                  className="max-sm:min-h-[min(430px,calc(100dvh-14rem))] group/front relative min-h-[430px] flex flex-col justify-between p-6 sm:p-8 cursor-pointer select-none bg-white"
                >
                  {/* Thanh nhấn Crimson thanh mảnh trên đỉnh thẻ */}
                  <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#b91c1c] via-[#e31e24] to-[#fb7185]" />

                  {/* Họa tiết 2D Vector hình học mang dấu ấn Lexicon (vòng đồng tâm + chấm lưới tinh tế) */}
                  <svg
                    className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 text-crimson-primary opacity-[0.055] transition-transform duration-500 ease-out group-hover/front:scale-105"
                    viewBox="0 0 240 240"
                    aria-hidden="true"
                  >
                    <circle cx="120" cy="120" r="34" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="120" cy="120" r="66" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 6" />
                    <circle cx="120" cy="120" r="98" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="120" cy="120" r="118" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 7" />
                  </svg>

                  <svg
                    className="pointer-events-none absolute -left-10 -bottom-10 w-52 h-52 text-slate-400 opacity-[0.08]"
                    viewBox="0 0 180 180"
                    aria-hidden="true"
                  >
                    <circle cx="90" cy="90" r="36" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="90" cy="90" r="70" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 6" />
                  </svg>

                  {/* Hàng đầu Mặt trước: POS Badge + Chỉ số thẻ + Star/Bookmark/Hiện tất cả */}
                  <div className="relative z-10 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      {posMeta && (
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full font-bold text-xs border ${posMeta.className}`}
                        >
                          {posMeta.label}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold tabular-nums border border-slate-200/80">
                        <span>{String(currentIndex + 1).padStart(2, '0')}</span>
                        <span className="text-slate-400">/</span>
                        <span className="text-slate-400">
                          {String(deck.length).padStart(2, '0')}
                        </span>
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentVocab) return;
                          const next = toggleVocabStarred(currentVocab);
                          setIsStarred(next);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
                          isStarred
                            ? 'text-amber-500 bg-amber-50 border-amber-200'
                            : 'text-slate-400 bg-white border-slate-200/80 hover:text-amber-500 hover:bg-amber-50/60'
                        }`}
                        title={isStarred ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao (từ khó/quan trọng)'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isStarred ? 'star' : 'star_outline'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!currentVocab) return;
                          const next = toggleVocabBookmarked(currentVocab);
                          setIsBookmarked(next);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
                          isBookmarked
                            ? 'text-crimson-primary bg-surface-crimson-subtle border-border-crimson-tint'
                            : 'text-slate-400 bg-white border-slate-200/80 hover:text-crimson-primary hover:bg-surface-crimson-subtle/60'
                        }`}
                        title={isBookmarked ? 'Bỏ lưu Bookmark' : 'Lưu vào danh sách cần ôn'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isBookmarked ? 'bookmark' : 'bookmark_border'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleRevealAllToggle}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/90 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Lật hiện toàn bộ mặt sau (Phím A)"
                      >
                        <span className="material-symbols-outlined text-[15px]">visibility</span>
                        <span className="hidden sm:inline">Hiện tất cả</span>
                      </button>
                    </div>
                  </div>

                  {/* Trung tâm Mặt trước: Từ tiếng Anh lớn + Phiên âm IPA + Nút Sóng Âm Vector */}
                  <div className="relative z-10 flex flex-col items-center justify-center text-center py-6 gap-3.5">
                    <h1 className="font-headline text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-slate-900 tracking-[-0.03em] leading-[1.1] break-words max-w-[92%]">
                      {currentVocab?.word}
                    </h1>

                    {!cardData.isPhrasePos && phonetic && (
                      <p className="text-base sm:text-lg font-mono text-slate-500 font-medium tracking-wide">
                        {phonetic}
                      </p>
                    )}

                    {onPronounce && (
                      <div className="pt-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            triggerPronounce(currentVocab.word, audioUrl || currentVocab.audioUrl)
                          }
                          className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full border text-xs font-bold shadow-2xs transition-all cursor-pointer active:scale-95 ${
                            isSpeaking
                              ? 'bg-surface-crimson-subtle text-crimson-primary border-border-crimson-tint ring-4 ring-crimson-primary/10'
                              : 'bg-slate-50 hover:bg-surface-crimson-subtle text-slate-700 hover:text-crimson-primary border-slate-200/90 hover:border-border-crimson-tint'
                          }`}
                          title="Nghe phát âm (Phím R)"
                        >
                          <VectorSoundWave active={isSpeaking} />
                          <span>{isSpeaking ? 'Đang phát âm...' : 'Nghe phát âm'}</span>
                          <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded-md bg-white text-slate-500 text-[10px] font-mono border border-slate-200">
                            R
                          </kbd>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Đáy Mặt trước: Xem trước các tầng đang khóa phía sau + Góc gập 2D Vector mời lật */}
                  <div className="relative z-10 pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap pr-12">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-400 mr-1">
                        Mặt sau gồm:
                      </span>
                      {backLayersPreview.map((layer) => (
                        <span
                          key={layer.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200/80 text-[11px] font-semibold"
                        >
                          <span className="material-symbols-outlined text-[13px] text-crimson-primary/80">
                            {layer.icon}
                          </span>
                          <span>{layer.label}</span>
                        </span>
                      ))}
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-crimson-primary group-hover/front:translate-x-0.5 transition-transform">
                      <span>Chạm vào thẻ để lật</span>
                      <span className="material-symbols-outlined text-[17px]">flip</span>
                    </span>
                  </div>

                  {/* Góc giấy gập 2D Vector ở góc dưới phải (tactile peel cue) */}
                  <svg
                    className="pointer-events-none absolute right-0 bottom-0 w-12 h-12 transition-transform duration-200 ease-out origin-bottom-right group-hover/front:scale-110"
                    viewBox="0 0 48 48"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="M48 0 L48 48 L0 48 Z" fill="#FEF2F2" />
                    <path d="M48 0 L0 48 L12 36 Q24 24 48 0 Z" fill="#FECACA" opacity="0.7" />
                    <path
                      d="M48 0 L0 48"
                      stroke="#E31E24"
                      strokeOpacity="0.28"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>
              ) : (
                /* ================================================================ */
                /* MẶT SAU (BACK STUDY CANVAS): 3 VÙNG CHUẨN + LẬT TỪNG TẦNG MƯỢT  */
                /* ================================================================ */
                <div className="flex flex-col min-h-[430px] max-sm:min-h-[min(430px,calc(100dvh-14rem))]">
                  {/* Thanh bước tầng kiến thức + Nút Lật mặt trước / Star / Bookmark / Hiện tất cả */}
                  <div className="px-5 sm:px-6 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
                    <div
                      className="flex items-center gap-1.5 flex-wrap"
                      role="tablist"
                      aria-label="Các tầng kiến thức"
                    >
                      {cardData.layers.map((layer, idx) => {
                        const isUnlocked = idx <= revealStep;
                        const isCurrent = idx === revealStep;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => transitionToStep(idx)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border ${
                              isCurrent
                                ? 'bg-crimson-primary text-white border-crimson-primary shadow-2xs'
                                : isUnlocked
                                ? 'bg-surface-crimson-subtle text-crimson-primary border-border-crimson-tint hover:bg-red-100/70'
                                : 'bg-white text-slate-400 border-slate-200/80 hover:text-slate-700 hover:border-slate-300'
                            }`}
                            title={`Chuyển tới bước: ${layer.label}`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {isUnlocked ? layer.icon : 'lock'}
                            </span>
                            <span>{layer.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleFlipFrontBack}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-bold bg-white hover:bg-surface-crimson-subtle text-slate-700 hover:text-crimson-primary border border-slate-200/90 hover:border-border-crimson-tint inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Lật lại mặt trước (Phím F)"
                      >
                        <span className="material-symbols-outlined text-[15px]">flip</span>
                        <span className="hidden sm:inline">Mặt trước</span>
                        <kbd className="[@media(hover:none)]:hidden hidden md:inline px-1 py-0.2 rounded bg-slate-100 text-slate-500 text-[9px] font-mono border border-slate-200">
                          F
                        </kbd>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!currentVocab) return;
                          const next = toggleVocabStarred(currentVocab);
                          setIsStarred(next);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
                          isStarred
                            ? 'text-amber-500 bg-amber-50 border-amber-200'
                            : 'text-slate-400 bg-white border-slate-200/80 hover:text-amber-500 hover:bg-amber-50/60'
                        }`}
                        title={isStarred ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isStarred ? 'star' : 'star_outline'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!currentVocab) return;
                          const next = toggleVocabBookmarked(currentVocab);
                          setIsBookmarked(next);
                        }}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
                          isBookmarked
                            ? 'text-crimson-primary bg-surface-crimson-subtle border-border-crimson-tint'
                            : 'text-slate-400 bg-white border-slate-200/80 hover:text-crimson-primary hover:bg-surface-crimson-subtle/60'
                        }`}
                        title={isBookmarked ? 'Bỏ lưu Bookmark' : 'Lưu Bookmark'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {isBookmarked ? 'bookmark' : 'bookmark_border'}
                        </span>
                      </button>

                      {!isFullyRevealed && (
                        <button
                          type="button"
                          onClick={handleRevealAllToggle}
                          className="h-8 px-2.5 rounded-lg text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/90 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="Mở toàn bộ tầng còn lại (Phím A)"
                        >
                          <span className="material-symbols-outlined text-[15px]">visibility</span>
                          <span className="hidden sm:inline">Mở hết</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* THÂN MẶT SAU: BỐ CỤC 3 VÙNG ĐẶC TRƯNG LEXICON */}
                  <div
                    className={`flex-1 grid grid-cols-1 ${
                      cardData.imageUrl
                        ? 'lg:grid-cols-[275px_minmax(0,1fr)_285px]'
                        : 'lg:grid-cols-[295px_minmax(0,1fr)]'
                    }`}
                  >
                    {/* VÙNG 1 (TRÁI): PANEL CRIMSON ĐẶC TRƯNG LEXICONVOCAB */}
                    <div className="relative overflow-hidden p-6 sm:p-7 flex flex-col justify-between gap-5 bg-gradient-to-br from-[#be1822] via-[#d3212c] to-[#c41b26] text-white">
                      {/* Họa tiết vòng tròn vector đồng tâm đặc trưng */}
                      <svg
                        className="pointer-events-none absolute -right-12 -bottom-12 w-56 h-56 text-white opacity-15"
                        viewBox="0 0 200 200"
                        aria-hidden="true"
                      >
                        <circle cx="100" cy="100" r="28" fill="none" stroke="currentColor" strokeWidth="1.2" />
                        <circle cx="100" cy="100" r="56" fill="none" stroke="currentColor" strokeWidth="1.2" />
                        <circle cx="100" cy="100" r="84" fill="none" stroke="currentColor" strokeWidth="1.2" />
                      </svg>

                      <div className="relative z-10 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          {posMeta ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/20 text-white border border-white/30 text-[11px] font-bold backdrop-blur-xs">
                              {posMeta.label}
                            </span>
                          ) : (
                            <span />
                          )}
                          <span className="text-[11px] font-bold text-red-100/90 tabular-nums">
                            #{String(currentIndex + 1).padStart(2, '0')}
                          </span>
                        </div>

                        <h2 className="font-headline text-3xl sm:text-[34px] font-extrabold text-white tracking-[-0.02em] leading-tight break-words">
                          {currentVocab?.word}
                        </h2>

                        {!cardData.isPhrasePos && phonetic && (
                          <p className="text-sm font-mono text-red-100/95 font-medium">
                            {phonetic}
                          </p>
                        )}
                      </div>

                      <div className="relative z-10 flex flex-col gap-2.5 pt-2">
                        {onPronounce && (
                          <button
                            type="button"
                            onClick={() =>
                              triggerPronounce(currentVocab.word, audioUrl || currentVocab.audioUrl)
                            }
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-red-50 text-crimson-primary text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                            title="Nghe phát âm (Phím R)"
                          >
                            <VectorSoundWave active={isSpeaking} />
                            <span>{isSpeaking ? 'Đang phát âm...' : 'Nghe phát âm'}</span>
                            <kbd className="[@media(hover:none)]:hidden ml-auto px-1.5 py-0.5 rounded bg-red-50 text-crimson-primary text-[10px] font-mono border border-red-200/80">
                              R
                            </kbd>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleFlipFrontBack}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white/95 text-[11px] font-semibold border border-white/20 transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">flip</span>
                          <span>Lật lại mặt trước</span>
                        </button>
                      </div>
                    </div>

                    {/* VÙNG 2 (GIỮA): NỘI DUNG MỞ TỪNG TẦNG + THẺ MỜI MỞ TẦNG KẾ TIẾP */}
                    <div className="p-6 sm:p-7 flex flex-col gap-4 overflow-y-auto max-h-[52vh] max-sm:max-h-[48dvh] max-lg:overscroll-contain custom-scrollbar bg-white">
                      {/* Trường hợp đang ở Bước 1 (mới mở Ảnh gợi ý, chưa mở Nghĩa tiếng Việt) */}
                      {!isLayerVisible('meaning') ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 gap-3 flashcard-layer-in">
                          <div className="w-12 h-12 rounded-2xl bg-surface-crimson-subtle text-crimson-primary border border-border-crimson-tint flex items-center justify-center">
                            <span className="material-symbols-outlined text-[24px]">lightbulb</span>
                          </div>
                          <div className="flex flex-col gap-1 max-w-sm">
                            <p className="font-headline text-base font-extrabold text-slate-900">
                              Gợi ý hình ảnh đã mở!
                            </p>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Quan sát ảnh minh họa bên phải và thử nhớ lại nghĩa tiếng Việt của{' '}
                              <strong className="text-slate-800">{currentVocab?.word}</strong>.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleRevealNext}
                            className="mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                          >
                            <span className="material-symbols-outlined text-[16px]">description</span>
                            <span>Mở Nghĩa tiếng Việt</span>
                            <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white/20 text-white text-[10px] font-mono">
                              Space
                            </kbd>
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* TẦNG NGHĨA TIẾNG VIỆT & VÍ DỤ / GHI CHÚ */}
                          <section className="flex flex-col gap-3 flashcard-layer-in">
                            {cardData.meanings.map((mItem, mIdx) => (
                              <div key={mIdx} className="flex flex-col gap-2">
                                <div className="flex items-start gap-2.5">
                                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold shrink-0 mt-1 font-mono">
                                    VI
                                  </span>
                                  <span className="font-headline font-extrabold text-xl sm:text-2xl text-slate-900 leading-snug">
                                    {mItem.text}
                                  </span>
                                </div>

                                {(mItem.exampleList.length > 0 || mItem.noteList.length > 0) && (
                                  <div className="flex flex-col gap-1.5 pt-0.5 text-xs sm:text-[13px]">
                                    {mItem.exampleList.map((ex, eIdx) => (
                                      <div
                                        key={`ex-${eIdx}`}
                                        className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700"
                                      >
                                        <span className="material-symbols-outlined text-[15px] text-slate-400 shrink-0 mt-0.5">
                                          format_quote
                                        </span>
                                        <span className="italic leading-relaxed">
                                          &ldquo;{ex}&rdquo;
                                        </span>
                                      </div>
                                    ))}
                                    {mItem.noteList.map((nt, nIdx) => (
                                      <div
                                        key={`nt-${nIdx}`}
                                        className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-slate-800"
                                      >
                                        <span className="material-symbols-outlined text-[15px] text-amber-600 shrink-0 mt-0.5">
                                          sticky_note_2
                                        </span>
                                        <span className="leading-relaxed">
                                          {nt.replace(/^Ghi chú:\s*/i, '')}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </section>

                          {/* TẦNG PATTERN KÈM NGHĨA */}
                          {isLayerVisible('pattern') && cardData.patterns.length > 0 && (
                            <section className="flex flex-col gap-2 pt-3 border-t border-slate-100 flashcard-layer-in">
                              {cardData.patterns.map((pat, pIdx) => (
                                <div
                                  key={`pat-${pIdx}`}
                                  className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col gap-1.5"
                                >
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-surface-crimson-subtle text-crimson-primary border border-border-crimson-tint shrink-0">
                                      <span className="material-symbols-outlined text-[12px]">
                                        account_tree
                                      </span>
                                      Pattern
                                    </span>
                                    <span className="font-mono text-xs sm:text-sm font-bold text-crimson-primary bg-white px-2.5 py-0.5 rounded-lg border border-red-200/80">
                                      {pat.pattern}
                                    </span>
                                    {pat.meaning && (
                                      <>
                                        <span className="text-slate-300 font-bold">—</span>
                                        <span className="text-xs sm:text-sm font-semibold text-slate-800">
                                          {pat.meaning}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {pat.example && (
                                    <p className="text-xs italic text-slate-600 pl-1">
                                      &ldquo;{pat.example}&rdquo;
                                    </p>
                                  )}
                                </div>
                              ))}
                            </section>
                          )}

                          {/* TẦNG COLLOCATION / PHRASAL VERB KÈM NGHĨA */}
                          {isLayerVisible('collocation') &&
                            (cardData.collocations.length > 0 ||
                              cardData.phrasalVerbs.length > 0) && (
                              <section className="flex flex-col gap-2 pt-3 border-t border-slate-100 flashcard-layer-in">
                                {cardData.collocations.map((col, cIdx) => (
                                  <div
                                    key={`col-${cIdx}`}
                                    className="p-3.5 rounded-2xl bg-indigo-50/45 border border-indigo-100 flex flex-col gap-1.5"
                                  >
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-collocation-indigo border border-indigo-200/80 shrink-0">
                                        <span className="material-symbols-outlined text-[12px]">
                                          link
                                        </span>
                                        Collocation
                                      </span>
                                      <span className="text-xs sm:text-sm font-bold text-collocation-indigo bg-white px-2.5 py-0.5 rounded-lg border border-indigo-200/80">
                                        {col.collocation}
                                      </span>
                                      {col.meaning && (
                                        <>
                                          <span className="text-slate-300 font-bold">—</span>
                                          <span className="text-xs sm:text-sm font-semibold text-slate-800">
                                            {col.meaning}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    {col.example && (
                                      <p className="text-xs italic text-slate-600 pl-1">
                                        &ldquo;{col.example}&rdquo;
                                      </p>
                                    )}
                                  </div>
                                ))}

                                {cardData.phrasalVerbs.map((pv, pvIdx) => {
                                  const phraseText =
                                    pv.phrase || pv.collocation || pv.pattern || currentVocab?.word;
                                  return (
                                    <div
                                      key={`pv-${pvIdx}`}
                                      className="p-3.5 rounded-2xl bg-teal-50/45 border border-teal-100 flex flex-col gap-1.5"
                                    >
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200/80 shrink-0">
                                          <span className="material-symbols-outlined text-[12px]">
                                            extension
                                          </span>
                                          Phrasal Verb
                                        </span>
                                        <span className="text-xs sm:text-sm font-bold font-mono text-teal-900 bg-white px-2.5 py-0.5 rounded-lg border border-teal-200/80">
                                          {phraseText}
                                        </span>
                                        {pv.meaning && (
                                          <>
                                            <span className="text-slate-300 font-bold">—</span>
                                            <span className="text-xs sm:text-sm font-semibold text-slate-800">
                                              {pv.meaning}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                      {pv.example && (
                                        <p className="text-xs italic text-slate-600 pl-1">
                                          &ldquo;{pv.example}&rdquo;
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </section>
                            )}

                          {/* TẦNG ĐỒNG NGHĨA & NGHĨA TƯƠNG ĐƯƠNG */}
                          {isLayerVisible('relations') &&
                            (cardData.synonyms.length > 0 ||
                              cardData.closeMeanings.length > 0) && (
                              <section className="flex flex-col gap-2 pt-3 border-t border-slate-100 flashcard-layer-in">
                                {cardData.synonyms.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="px-2.5 py-0.5 rounded-md font-bold text-[11px] bg-teal-50 text-teal-800 border border-teal-200/80 inline-flex items-center gap-1 shrink-0">
                                      <span className="material-symbols-outlined text-[13px] text-teal-600">
                                        sync_alt
                                      </span>
                                      <span>Đồng nghĩa</span>
                                    </span>
                                    {cardData.synonyms.map((w, idx) => (
                                      <span
                                        key={`syn-${idx}`}
                                        className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white text-slate-800 border border-teal-300"
                                      >
                                        {w}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {cardData.closeMeanings.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="px-2.5 py-0.5 rounded-md font-bold text-[11px] bg-amber-50 text-amber-800 border border-amber-200/80 inline-flex items-center gap-1 shrink-0">
                                      <span className="text-[14px] leading-none font-bold text-amber-600">
                                        ≈
                                      </span>
                                      <span>Gần nghĩa</span>
                                    </span>
                                    {cardData.closeMeanings.map((w, idx) => (
                                      <span
                                        key={`cls-${idx}`}
                                        className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white text-slate-800 border border-amber-300"
                                      >
                                        {w}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </section>
                            )}

                          {/* DẢI GỢI MỞ GỌN GÀNG CHO CÁC TẦNG CÒN LẠI (KHÔNG ĐỂ TRỐNG NHÀM CHÁN) */}
                          {remainingLayers.length > 0 && (
                            <button
                              type="button"
                              onClick={handleRevealNext}
                              className="mt-auto pt-2 group/next flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 hover:bg-surface-crimson-subtle/70 border border-slate-200/90 hover:border-border-crimson-tint transition-all cursor-pointer text-left"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 group-hover/next:border-border-crimson-tint text-crimson-primary flex items-center justify-center shrink-0">
                                  <span className="material-symbols-outlined text-[16px]">
                                    {remainingLayers[0].icon}
                                  </span>
                                </span>
                                <div className="flex flex-col min-w-0">
                                  <span className="text-xs font-bold text-slate-800 group-hover/next:text-crimson-primary transition-colors">
                                    Mở tiếp: {remainingLayers[0].label}
                                  </span>
                                  {remainingLayers.length > 1 && (
                                    <span className="text-[11px] text-slate-400 truncate">
                                      Còn {remainingLayers.length} tầng kiến thức chưa mở
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="material-symbols-outlined text-[18px] text-slate-400 group-hover/next:text-crimson-primary group-hover/next:translate-x-0.5 transition-all shrink-0">
                                arrow_forward
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* VÙNG 3 (PHẢI): ẢNH MINH HỌA (HIỆN SẮC NÉT KHI TỪ CÓ ẢNH) */}
                    {cardData.imageUrl && (
                      <div className="p-5 border-t lg:border-t-0 lg:border-l border-slate-100 bg-slate-50/50 flex flex-col justify-center">
                        <div className="relative w-full h-56 lg:h-full min-h-[240px] rounded-2xl overflow-hidden border border-slate-200/80 bg-white shadow-xs flashcard-image-reveal">
                          <img
                            src={cardData.imageUrl}
                            alt={currentVocab?.word || 'Ảnh minh họa'}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedImageSrc(cardData.imageUrl)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              </article>
            </div>
          </div>

          {/* BOTTOM NAVIGATION BAR */}
          {/* [MOBILE] safe-area: thanh điều hướng thẻ không bị thanh Home iPhone che */}
          <div className="flex items-center justify-between gap-3 pt-2 max-w-[1040px] w-full mx-auto max-sm:pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={handleGoPrevCard}
              disabled={currentIndex === 0}
              className="h-11 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
            >
              <span className="material-symbols-outlined text-[18px]">arrow_back</span>
              <span>Thẻ trước</span>
            </button>

            <button
              type="button"
              onClick={handleRevealNext}
              className="h-11 px-6 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-md transition-all cursor-pointer active:scale-95"
            >
              {isFullyRevealed ? (
                <>
                  <span>
                    {currentIndex < deck.length - 1 ? 'Thẻ tiếp theo' : 'Hoàn thành phiên ôn'}
                  </span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </>
              ) : isFrontFace ? (
                <>
                  <span className="material-symbols-outlined text-[18px]">flip</span>
                  <span>
                    {studyMode === 'quick'
                      ? 'Lật xem toàn bộ đáp án'
                      : `Lật mở ${nextLayer?.label || 'mặt sau'}`}
                  </span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">
                    {nextLayer?.icon || 'visibility'}
                  </span>
                  <span>Mở {nextLayer?.label || 'bước tiếp theo'}</span>
                </>
              )}
              <kbd className="[@media(hover:none)]:hidden hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-white/20 text-white text-[10px] font-mono">
                Space
              </kbd>
            </button>

            <button
              type="button"
              onClick={handleGoNextCard}
              className="h-11 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <span>{currentIndex < deck.length - 1 ? 'Bỏ qua / Sau' : 'Kết thúc'}</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>

          {/* THANH MINI-DECK NHẢY NHANH GIỮA CÁC THẺ + GỢI Ý PHÍM TẮT */}
          <div className="flex flex-col items-center gap-2.5 pt-1">
            {deck.length <= 24 && (
              <div
                className="flex items-center justify-center gap-1.5 flex-wrap max-w-2xl"
                role="navigation"
                aria-label="Chọn nhanh thẻ từ vựng"
              >
                {deck.map((item, idx) => {
                  const isActive = idx === currentIndex;
                  const isVisited = visitedSet.has(idx);
                  const starred = isVocabStarred(item);
                  return (
                    <button
                      key={item.id || `${item.word}-${idx}`}
                      type="button"
                      onClick={() => handleJumpToCard(idx)}
                      title={`Thẻ ${idx + 1}: ${item.word}`}
                      className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'w-7 bg-crimson-primary'
                          : starred
                          ? 'w-2.5 bg-amber-400 hover:bg-amber-500'
                          : isVisited
                          ? 'w-2.5 bg-red-200 hover:bg-red-300'
                          : 'w-2 bg-slate-200 hover:bg-slate-300'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            {/* [MOBILE] Ẩn bảng phím tắt trên màn hình cảm ứng (không có bàn phím) */}
            <div className="hidden sm:flex items-center justify-center gap-4 text-[11px] text-slate-400 select-none [@media(hover:none)]:hidden">
              <span>
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  Space
                </kbd>{' '}
                Lật / Mở tiếp
              </span>
              <span>
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  F
                </kbd>{' '}
                Lật 2 mặt
              </span>
              <span>
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  ←
                </kbd>{' '}
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  →
                </kbd>{' '}
                Chuyển thẻ
              </span>
              <span>
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  R
                </kbd>{' '}
                Phát âm
              </span>
              <span>
                <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-mono text-[10px]">
                  ESC
                </kbd>{' '}
                Thoát
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
