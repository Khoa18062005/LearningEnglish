import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import astronautImg from '../../../assets/Chibi_PhiHanhGia.png';
import CosmicBackdrop2D, { CosmicOrbitProgress } from './CosmicBackdrop2D';
import QuizLaunchOverlay2D from './QuizLaunchOverlay2D';
import {
  speakVocabVoice,
  preloadVoice,
  preloadVoices,
  stopVoicePlayback,
} from '../../../utils/voiceEngine';
import {
  loadQuizSfxEnabled,
  saveQuizSfxEnabled,
  playCorrectSound,
  playWrongSound,
  playQuizLaunchSound,
  playQuizCompleteSound,
} from '../utils/quizSoundEffects';
import {
  QUIZ_TYPE_DEFINITIONS,
  MAX_QUIZ_QUESTIONS,
  STRICT_CAP_QUIZ_TYPES,
  getMaxCountForQuizType,
  analyzeQuizCapabilities,
  distributeQuestionCounts,
  generateQuizQuestions,
  checkTypingAnswer,
  compareSentenceDictation,
  compactVocabForQuizStorage,
  saveQuizSessionToStorage,
  clearQuizSessionFromStorage,
  normalizeAnswerForCompare,
} from '../utils/quizEngine';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const COUNT_PRESETS = [5, 10, 15, 20];
const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25];

const formatDuration = (totalSeconds) => {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}p ${String(rem).padStart(2, '0')}s`;
};

const getTypeBadgeStyle = (type) => {
  switch (type) {
    case 'listen_type':
      return { label: 'Nghe & điền từ', icon: 'hearing', cls: 'bg-sky-600 text-white' };
    case 'en_to_vi':
      return { label: 'Anh → Việt', icon: 'translate', iconText: 'EN', cls: 'bg-crimson-primary text-white' };
    case 'vi_to_en':
      return { label: 'Việt → Anh', icon: 'quiz', iconText: 'VI', cls: 'bg-amber-600 text-white' };
    case 'pattern_or_relation':
      return { label: 'Pattern & Đồng/Gần nghĩa', icon: 'account_tree', cls: 'bg-teal-600 text-white' };
    case 'image_quiz':
      return { label: 'Hình ảnh → Từ vựng', icon: 'image', cls: 'bg-indigo-600 text-white' };
    case 'fill_blank':
      return { label: 'Điền từ vào câu', icon: 'edit_note', cls: 'bg-emerald-600 text-white' };
    default:
      return { label: 'Quiz', icon: 'quiz', cls: 'bg-slate-800 text-white' };
  }
};

function SoundWaveBars({ active = false }) {
  const heights = [10, 20, 15, 24, 12];
  const delays = ['0ms', '110ms', '220ms', '80ms', '170ms'];
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      {heights.map((h, i) => {
        const y = (26 - h) / 2;
        return (
          <rect
            key={i}
            x={2 + i * 5}
            y={y}
            width="3"
            height={h}
            rx="1.5"
            fill="currentColor"
            className={active ? 'flashcard-wave-bar' : ''}
            style={active ? { animationDelay: delays[i] } : undefined}
          />
        );
      })}
    </svg>
  );
}

export default function QuizStage({
  sourceWords = [],
  allVocabs = [],
  title = 'Bài kiểm tra từ vựng',
  restoredSession = null,
  isExiting = false,
  exitRequestToken = 0,
  onExit,
  onInspectVocab,
}) {
  const validSourceWords = useMemo(
    () => (sourceWords || []).filter((w) => w && w.word && w.word.trim()),
    [sourceWords]
  );

  const capabilities = useMemo(
    () => analyzeQuizCapabilities(validSourceWords, allVocabs),
    [validSourceWords, allVocabs]
  );

  const defaultEnabledTypes = useMemo(() => {
    const eligible = QUIZ_TYPE_DEFINITIONS.filter((t) => capabilities.counts[t.id] > 0).map((t) => t.id);
    return eligible.length > 0 ? eligible : ['listen_type'];
  }, [capabilities.counts]);

  // Khôi phục phiên đang dở từ localStorage nếu có, ngược lại mở màn hình Thiết lập
  const [phase, setPhase] = useState(() => restoredSession?.phase || 'setup');
  // Tách riêng danh sách dạng người dùng ĐANG TÍCH CHỌN khỏi số câu từng dạng
  // để khi gõ số nhiều chữ số (VD: gõ "3" rồi "0" thành "30") hoặc chọn mốc nhỏ ("5 câu"),
  // các dạng tạm thời nhận 0 câu không bị tự động bỏ tích mất.
  const [selectedTypes, setSelectedTypes] = useState(() => {
    if (Array.isArray(restoredSession?.enabledTypes) && restoredSession.enabledTypes.length > 0) {
      return restoredSession.enabledTypes;
    }
    if (restoredSession?.typeCounts && typeof restoredSession.typeCounts === 'object') {
      const fromCounts = QUIZ_TYPE_DEFINITIONS.map((d) => d.id).filter(
        (id) => (Number(restoredSession.typeCounts[id]) || 0) > 0
      );
      if (fromCounts.length > 0) return fromCounts;
    }
    return defaultEnabledTypes;
  });
  const [typeCounts, setTypeCounts] = useState(() => {
    if (restoredSession?.typeCounts && typeof restoredSession.typeCounts === 'object') {
      return restoredSession.typeCounts;
    }
    const initTypes =
      Array.isArray(restoredSession?.enabledTypes) && restoredSession.enabledTypes.length > 0
        ? restoredSession.enabledTypes
        : defaultEnabledTypes;
    const initTotal =
      restoredSession?.questionCount || Math.min(10, Math.max(1, validSourceWords.length));
    return distributeQuestionCounts(initTotal, initTypes, capabilities.counts, capabilities.totalWords);
  });
  const [imageAnswerMode, setImageAnswerMode] = useState(() => restoredSession?.imageAnswerMode || 'mix');
  const [listenMode, setListenMode] = useState(() => restoredSession?.listenMode || 'mix'); // 'mix' | 'word' | 'sentence'

  const effectiveCapabilityCounts = useMemo(
    () => ({
      ...capabilities.counts,
      listen_type:
        listenMode === 'sentence'
          ? capabilities.listenSentenceCount || 0
          : capabilities.counts.listen_type || 0,
    }),
    [capabilities.counts, capabilities.listenSentenceCount, listenMode]
  );

  const listenModeOptions = useMemo(() => ({ listenMode }), [listenMode]);

  // Các dạng giới hạn theo dữ liệu (Hình ảnh, Pattern/Đồng nghĩa, Điền câu ví dụ, hoặc Nghe chế độ Chỉ câu) luôn kẹp trần đúng bằng số từ hợp lệ
  const sanitizedTypeCounts = useMemo(() => {
    const out = {};
    QUIZ_TYPE_DEFINITIONS.forEach((def) => {
      const typeMax = getMaxCountForQuizType(
        def.id,
        effectiveCapabilityCounts[def.id] || 0,
        listenModeOptions
      );
      const raw = Math.max(0, Math.floor(Number(typeCounts[def.id]) || 0));
      out[def.id] = Math.min(raw, typeMax);
    });
    return out;
  }, [typeCounts, effectiveCapabilityCounts, listenModeOptions]);

  // Danh sách dạng đang được người dùng bật VÀ đủ dữ liệu trong bộ từ hiện tại
  const enabledTypes = useMemo(() => {
    const selectedSet = new Set(selectedTypes);
    return QUIZ_TYPE_DEFINITIONS.map((d) => d.id).filter(
      (id) => selectedSet.has(id) && (effectiveCapabilityCounts[id] || 0) > 0
    );
  }, [selectedTypes, effectiveCapabilityCounts]);

  // Danh sách dạng thực sự có > 0 câu để sinh đề khi bấm Bắt đầu
  const typesWithQuestions = useMemo(
    () =>
      QUIZ_TYPE_DEFINITIONS.map((d) => d.id).filter(
        (id) => (sanitizedTypeCounts[id] || 0) > 0
      ),
    [sanitizedTypeCounts]
  );

  const totalSelectedQuestions = useMemo(
    () =>
      Object.values(sanitizedTypeCounts).reduce((sum, n) => sum + (Number(n) || 0), 0),
    [sanitizedTypeCounts]
  );

  const [questions, setQuestions] = useState(() =>
    Array.isArray(restoredSession?.questions) ? restoredSession.questions : []
  );
  const [currentIndex, setCurrentIndex] = useState(() => restoredSession?.currentIndex || 0);
  const [answers, setAnswers] = useState(() =>
    Array.isArray(restoredSession?.answers) ? restoredSession.answers : []
  );
  const [currentStreak, setCurrentStreak] = useState(() => restoredSession?.currentStreak || 0);
  const [bestStreak, setBestStreak] = useState(() => restoredSession?.bestStreak || 0);
  const [elapsedSeconds, setElapsedSeconds] = useState(() => restoredSession?.elapsedSeconds || 0);
  // Lưu phiên gốc khi đang "Làm lại câu sai" để sau khi làm xong gộp lại đầy đủ toàn bộ câu (vd: 7 câu đúng cũ + 3 câu vừa làm lại = 10 câu)
  const [retrySessionBase, setRetrySessionBase] = useState(
    () => restoredSession?.retrySessionBase || null
  );

  // State cục bộ cho câu đang làm
  const [typingInput, setTypingInput] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isAudioLooping, setIsAudioLooping] = useState(false);
  const [sentenceCheckResult, setSentenceCheckResult] = useState(null);
  const [sfxEnabled, setSfxEnabled] = useState(() => loadQuizSfxEnabled());
  const [imageErrorMap, setImageErrorMap] = useState({});
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all' | 'wrong'
  const [setupError, setSetupError] = useState('');
  const [customTotalInput, setCustomTotalInput] = useState('');
  const [isCustomTotalFocused, setIsCustomTotalFocused] = useState(false);
  const [editingTypeDraft, setEditingTypeDraft] = useState(null);
  const [isLaunchingQuiz, setIsLaunchingQuiz] = useState(false);
  const [justLaunched, setJustLaunched] = useState(false);
  // null | 'setup' (thoát về thiết lập) | 'exit_quiz' (thoát hẳn khỏi chế độ Quiz từ Header/ESC)
  const [exitConfirmMode, setExitConfirmMode] = useState(null);
  const isExitConfirmOpen = Boolean(exitConfirmMode);

  const inputRef = useRef(null);
  const inputMirrorRef = useRef(null);
  const pendingLaunchQuestionsRef = useRef(null);
  const playbackSpeedRef = useRef(playbackSpeed);
  const isAudioLoopingRef = useRef(isAudioLooping);
  const loopRepeatTimerRef = useRef(null);
  const prevExitRequestTokenRef = useRef(exitRequestToken);

  const currentQuestion = phase === 'active' ? questions[currentIndex] || null : null;
  const currentAnswerRecord = phase === 'active' ? answers[currentIndex] || null : null;
  const isCurrentAnswered = Boolean(currentAnswerRecord);

  const activeLoopGuardRef = useRef({
    phase,
    isCurrentAnswered,
    isExitConfirmOpen,
    questionId: currentQuestion?.id || null,
  });

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    isAudioLoopingRef.current = isAudioLooping;
  }, [isAudioLooping]);

  useEffect(() => {
    activeLoopGuardRef.current = {
      phase,
      isCurrentAnswered,
      isExitConfirmOpen,
      questionId: currentQuestion?.id || null,
    };
  }, [phase, isCurrentAnswered, isExitConfirmOpen, currentQuestion?.id]);

  const clearAudioLoopTimer = useCallback(() => {
    if (loopRepeatTimerRef.current) {
      clearTimeout(loopRepeatTimerRef.current);
      loopRepeatTimerRef.current = null;
    }
  }, []);

  // Mở hộp thoại xác nhận hành tinh khi người dùng bấm "Thoát Quiz" trên Header hoặc nhấn ESC
  useEffect(() => {
    if (exitRequestToken === prevExitRequestTokenRef.current) return;
    prevExitRequestTokenRef.current = exitRequestToken;
    if (isExiting) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setExitConfirmMode((prev) => prev || 'exit_quiz');
  }, [exitRequestToken, isExiting]);

  // Đếm thời gian khi đang làm bài (tạm dừng khi mở hộp thoại xác nhận thoát)
  useEffect(() => {
    if (phase !== 'active' || isExiting || isExitConfirmOpen) return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, isExiting, isExitConfirmOpen]);

  const compactSourceWords = useMemo(
    () => validSourceWords.map(compactVocabForQuizStorage).filter(Boolean),
    [validSourceWords]
  );

  const sourceWordIds = useMemo(
    () => validSourceWords.map((w) => String(w.id ?? w.word)),
    [validSourceWords]
  );

  // Đồng bộ trạng thái phiên tạm vào localStorage ở cả 3 pha (setup, active, review) để F5 không bị thoát
  useEffect(() => {
    if (isExiting) return;
    // Tránh ghi đè phiên cũ bằng dữ liệu trống khi vocabList đang tải bất đồng bộ sau F5
    if (compactSourceWords.length === 0 && questions.length === 0) return;

    saveQuizSessionToStorage({
      phase,
      title,
      sourceWords: compactSourceWords,
      sourceWordIds,
      enabledTypes,
      typeCounts: sanitizedTypeCounts,
      questionCount: totalSelectedQuestions,
      imageAnswerMode,
      listenMode,
      questions,
      currentIndex,
      answers,
      currentStreak,
      bestStreak,
      elapsedSeconds,
      retrySessionBase,
    });
  }, [
    isExiting,
    phase,
    title,
    compactSourceWords,
    sourceWordIds,
    enabledTypes,
    sanitizedTypeCounts,
    totalSelectedQuestions,
    imageAnswerMode,
    listenMode,
    questions,
    currentIndex,
    answers,
    currentStreak,
    bestStreak,
    elapsedSeconds,
    retrySessionBase,
  ]);

  // Dừng âm thanh & bộ lặp khi thoát component
  useEffect(() => {
    return () => {
      clearAudioLoopTimer();
      stopVoicePlayback();
    };
  }, [clearAudioLoopTimer]);

  // Dừng vòng lặp khi câu đã chấm xong, chuyển câu khác, mở hộp thoại thoát hoặc rời pha làm bài
  useEffect(() => {
    if (phase !== 'active' || isCurrentAnswered || isExitConfirmOpen) {
      clearAudioLoopTimer();
      if (isCurrentAnswered || isExitConfirmOpen) {
        stopVoicePlayback();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsSpeaking(false);
      }
    }
  }, [phase, isCurrentAnswered, isExitConfirmOpen, currentIndex, clearAudioLoopTimer]);

  // Phát âm thống nhất 1 giọng Mỹ chuẩn duy nhất + cache RAM + tốc độ thực (0.5x -> 1.25x) + lặp lại MP3
  const speakWord = useCallback(
    (wordText, _audioUrl, speedOverride = null, allowLoop = false) => {
      if (!wordText) return;
      clearAudioLoopTimer();
      const targetQuestionId = activeLoopGuardRef.current.questionId;
      const playOnce = (overrideRate) => {
        const rate =
          typeof overrideRate === 'number'
            ? overrideRate
            : overrideRate === true
            ? 0.75
            : playbackSpeedRef.current;
        speakVocabVoice(wordText, {
          rate,
          onStart: () => setIsSpeaking(true),
          onEnd: () => {
            setIsSpeaking(false);
            const guard = activeLoopGuardRef.current;
            if (
              allowLoop &&
              isAudioLoopingRef.current &&
              guard.phase === 'active' &&
              !guard.isCurrentAnswered &&
              !guard.isExitConfirmOpen &&
              guard.questionId === targetQuestionId
            ) {
              loopRepeatTimerRef.current = setTimeout(() => {
                const latest = activeLoopGuardRef.current;
                if (
                  isAudioLoopingRef.current &&
                  latest.phase === 'active' &&
                  !latest.isCurrentAnswered &&
                  !latest.isExitConfirmOpen &&
                  latest.questionId === targetQuestionId
                ) {
                  playOnce(null);
                }
              }, 850);
            }
          },
        });
      };
      playOnce(speedOverride);
    },
    [clearAudioLoopTimer]
  );

  // Tải trước âm thanh cho câu hiện tại + 3 câu kế tiếp để "Nghe & điền từ" phát ngay không delay
  useEffect(() => {
    if (phase !== 'active' || questions.length === 0) return;
    const upcoming = questions.slice(currentIndex, currentIndex + 4);
    preloadVoices(upcoming, 4);
  }, [phase, currentIndex, questions]);

  // Tự động phát âm khi vào câu "Nghe & điền từ" và tự focus ô nhập
  useEffect(() => {
    if (phase !== 'active' || !currentQuestion) return;
    if (currentQuestion.type === 'listen_type' && !isCurrentAnswered) {
      const t = setTimeout(() => {
        speakWord(
          currentQuestion.speakText || currentQuestion.word,
          currentQuestion.audioUrl,
          null,
          true
        );
      }, 120);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase, currentIndex, currentQuestion, isCurrentAnswered, speakWord]);

  useEffect(() => {
    if (phase === 'active' && currentQuestion?.inputMode === 'typing' && !isCurrentAnswered) {
      const t = setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase, currentIndex, currentQuestion?.inputMode, isCurrentAnswered]);

  // Hoàn tất & thoát — XÓA SẠCH dữ liệu tạm trong localStorage
  const handleFinishAndExit = useCallback(() => {
    clearAudioLoopTimer();
    stopVoicePlayback();
    pendingLaunchQuestionsRef.current = null;
    setExitConfirmMode(null);
    setRetrySessionBase(null);
    setSentenceCheckResult(null);
    setIsAudioLooping(false);
    setIsLaunchingQuiz(false);
    clearQuizSessionFromStorage();
    if (onExit) onExit();
  }, [onExit, clearAudioLoopTimer]);

  // Quay lại màn hình thiết lập bài kiểm tra (giữ nguyên cấu hình dạng & số câu hiện tại)
  const handleReturnToSetup = useCallback(() => {
    clearAudioLoopTimer();
    stopVoicePlayback();
    pendingLaunchQuestionsRef.current = null;
    setExitConfirmMode(null);
    setRetrySessionBase(null);
    setSentenceCheckResult(null);
    setIsAudioLooping(false);
    setIsLaunchingQuiz(false);
    setJustLaunched(false);
    setQuestions([]);
    setCurrentIndex(0);
    setAnswers([]);
    setCurrentStreak(0);
    setBestStreak(0);
    setElapsedSeconds(0);
    setTypingInput('');
    setHintLevel(0);
    setImageErrorMap({});
    setSetupError('');
    setPhase('setup');
  }, [clearAudioLoopTimer]);

  const toggleType = (typeId) => {
    const eligible = effectiveCapabilityCounts[typeId] || 0;
    const typeMax = getMaxCountForQuizType(typeId, eligible, listenModeOptions);
    if (typeMax === 0) return;
    setSetupError('');
    setCustomTotalInput('');
    const isCurrentlySelected = selectedTypes.includes(typeId);
    if (isCurrentlySelected) {
      setSelectedTypes((prev) => prev.filter((id) => id !== typeId));
      setTypeCounts((prev) => ({
        ...prev,
        [typeId]: 0,
      }));
    } else {
      setSelectedTypes((prev) => (prev.includes(typeId) ? prev : [...prev, typeId]));
      setTypeCounts((prev) => ({
        ...prev,
        [typeId]: Math.min(2, typeMax),
      }));
    }
  };

  const setCountForType = (typeId, rawVal) => {
    const eligible = effectiveCapabilityCounts[typeId] || 0;
    const typeMax = getMaxCountForQuizType(typeId, eligible, listenModeOptions);
    if (typeMax === 0) return;
    setSetupError('');
    setCustomTotalInput('');
    const parsed = Number.parseInt(String(rawVal), 10);
    const nextVal = Number.isNaN(parsed) ? 0 : Math.min(typeMax, Math.max(0, parsed));
    setSelectedTypes((prev) => {
      if (nextVal > 0) {
        return prev.includes(typeId) ? prev : [...prev, typeId];
      }
      return prev.filter((id) => id !== typeId);
    });
    setTypeCounts((prev) => ({
      ...prev,
      [typeId]: nextVal,
    }));
  };

  const applyPresetTotal = (targetTotal) => {
    setSetupError('');
    setCustomTotalInput('');
    const targetTypes = enabledTypes.length > 0 ? enabledTypes : defaultEnabledTypes;
    if (enabledTypes.length === 0) {
      setSelectedTypes(defaultEnabledTypes);
    }
    setTypeCounts(
      distributeQuestionCounts(
        targetTotal,
        targetTypes,
        effectiveCapabilityCounts,
        capabilities.totalWords,
        listenModeOptions
      )
    );
  };

  const handleCustomTotalChange = (rawVal, maxAllowedTotal) => {
    setSetupError('');
    const digitsOnly = String(rawVal).replace(/[^\d]/g, '');
    if (!digitsOnly) {
      setCustomTotalInput('');
      return;
    }
    const parsed = Number.parseInt(digitsOnly, 10);
    const clamped = Math.min(Math.max(1, maxAllowedTotal), Math.max(0, parsed));
    setCustomTotalInput(String(clamped));
    if (clamped > 0) {
      const targetTypes = enabledTypes.length > 0 ? enabledTypes : defaultEnabledTypes;
      if (enabledTypes.length === 0) {
        setSelectedTypes(defaultEnabledTypes);
      }
      setTypeCounts(
        distributeQuestionCounts(
          clamped,
          targetTypes,
          effectiveCapabilityCounts,
          capabilities.totalWords,
          listenModeOptions
        )
      );
    }
  };

  const commitLaunchedQuestions = useCallback((generated, fromAnimation = false) => {
    setSetupError('');
    setQuestions(generated);
    setCurrentIndex(0);
    setAnswers([]);
    setCurrentStreak(0);
    setBestStreak(0);
    setElapsedSeconds(0);
    setTypingInput('');
    setHintLevel(0);
    setSentenceCheckResult(null);
    setImageErrorMap({});
    setReviewFilter('all');
    setJustLaunched(fromAnimation);
    setPhase('active');
  }, []);

  const handleLaunchRevealActive = useCallback(() => {
    const pending = pendingLaunchQuestionsRef.current;
    if (!pending || pending.length === 0) return;
    pendingLaunchQuestionsRef.current = null;
    commitLaunchedQuestions(pending, true);
  }, [commitLaunchedQuestions]);

  const handleLaunchComplete = useCallback(() => {
    setIsLaunchingQuiz(false);
  }, []);

  const launchQuiz = useCallback(
    (wordsForRun, countForRun, typesForRun, countsByTypeForRun = null, options = {}) => {
      if (isLaunchingQuiz) return;
      const effectiveTypes = (typesForRun || enabledTypes).filter((t) =>
        QUIZ_TYPE_DEFINITIONS.some((def) => def.id === t)
      );
      if (effectiveTypes.length === 0) {
        setSetupError('Hãy chọn ít nhất 1 dạng bài tập và số lượng câu lớn hơn 0 để bắt đầu.');
        return;
      }

      const generated = generateQuizQuestions({
        sourceWords: wordsForRun,
        allVocabs,
        enabledTypes: effectiveTypes,
        questionCount: countForRun,
        typeCounts: countsByTypeForRun,
        imageAnswerMode,
        listenMode,
      });

      if (generated.length === 0) {
        setSetupError('Không tạo được câu hỏi phù hợp với các dạng đã chọn. Hãy bật thêm dạng bài tập khác.');
        return;
      }

      // Tải trước âm thanh 4 câu đầu ngay trong lúc chạy hiệu ứng phóng 2D
      preloadVoices(generated.slice(0, 4), 4);
      setRetrySessionBase(null);

      const shouldAnimate = options.animate !== false;
      if (shouldAnimate) {
        if (sfxEnabled) playQuizLaunchSound();
        setSetupError('');
        pendingLaunchQuestionsRef.current = generated;
        setIsLaunchingQuiz(true);
        return;
      }

      commitLaunchedQuestions(generated, false);
    },
    [
      isLaunchingQuiz,
      enabledTypes,
      allVocabs,
      imageAnswerMode,
      listenMode,
      sfxEnabled,
      commitLaunchedQuestions,
    ]
  );

  // Chấm điểm ngay từng câu (Instant Grading)
  const recordAnswer = useCallback(
    (userAnswer, isCorrect) => {
      if (!currentQuestion || isCurrentAnswered) return;

      const record = {
        questionId: currentQuestion.id,
        vocabId: currentQuestion.vocabId,
        type: currentQuestion.type,
        userAnswer,
        correctAnswer: currentQuestion.correctAnswer,
        isCorrect,
        usedHint: hintLevel > 0,
      };

      clearAudioLoopTimer();
      setSentenceCheckResult(null);

      setAnswers((prev) => {
        const next = [...prev];
        next[currentIndex] = record;
        return next;
      });

      if (isCorrect) {
        if (sfxEnabled) playCorrectSound(currentStreak + 1);
        setCurrentStreak((prev) => {
          const nextStreak = prev + 1;
          setBestStreak((best) => Math.max(best, nextStreak));
          return nextStreak;
        });
      } else {
        if (sfxEnabled) playWrongSound();
        setCurrentStreak(0);
      }
    },
    [
      currentQuestion,
      isCurrentAnswered,
      currentIndex,
      hintLevel,
      sfxEnabled,
      currentStreak,
      clearAudioLoopTimer,
    ]
  );

  const handleSelectOption = useCallback(
    (optionText) => {
      if (!currentQuestion || isCurrentAnswered) return;
      const isCorrect =
        normalizeAnswerForCompare(optionText) ===
        normalizeAnswerForCompare(currentQuestion.correctAnswer);
      recordAnswer(optionText, isCorrect);
    },
    [currentQuestion, isCurrentAnswered, recordAnswer]
  );

  const handleSubmitTyping = useCallback(
    (e) => {
      if (e) e.preventDefault();
      if (!currentQuestion || isCurrentAnswered) return;
      const trimmed = typingInput.trim();
      if (!trimmed) return;
      const expectedTarget = currentQuestion.acceptedAnswers || currentQuestion.correctAnswer;
      const isCorrect = checkTypingAnswer(trimmed, expectedTarget);

      // Riêng câu dài (nghe chép câu ví dụ): nếu còn từ sai, tô xanh/đỏ trực tiếp từng từ ngay trong ô nhập và cho sửa + kiểm tra nhiều lần
      if (currentQuestion.subType === 'listen_sentence' && !isCorrect) {
        const diff = compareSentenceDictation(trimmed, currentQuestion.correctAnswer);
        const userWordStatuses = diff.items
          .filter((it) => it.status !== 'missing')
          .map((it) => ({
            norm: normalizeAnswerForCompare(it.text),
            status: it.status,
          }));
        if (sfxEnabled) playWrongSound();
        setSentenceCheckResult((prev) => ({
          ...diff,
          userWordStatuses,
          attemptCount: (prev?.attemptCount || 0) + 1,
        }));
        inputRef.current?.focus();
        return;
      }

      recordAnswer(trimmed, isCorrect);
    },
    [currentQuestion, isCurrentAnswered, typingInput, sfxEnabled, recordAnswer]
  );

  // Làm lại chỉ các câu sai, đồng thời lưu lại phiên gốc để sau khi xong vẫn xem đủ toàn bộ các câu (vd: 7 câu đúng cũ + 3 câu làm lại = 10 câu)
  const handleRetryWrongQuestions = useCallback(() => {
    if (isLaunchingQuiz) return;
    const wrongSlots = questions
      .map((q, idx) => ({ q, ans: answers[idx], idx }))
      .filter(({ ans }) => !ans?.isCorrect);

    if (wrongSlots.length === 0) return;

    const poolForLookup = allVocabs && allVocabs.length > 0 ? allVocabs : validSourceWords;
    const stamp = Date.now();
    const retryQuestions = wrongSlots.map(({ q, idx }, k) => {
      const matchedVocab = poolForLookup.find(
        (v) =>
          (q.vocabId && String(v.id) === String(q.vocabId)) ||
          (v.word || '').trim().toLowerCase() === (q.word || '').trim().toLowerCase()
      );

      let rebuilt = null;
      if (matchedVocab) {
        const freshlyBuilt = generateQuizQuestions({
          sourceWords: [matchedVocab],
          allVocabs: poolForLookup,
          enabledTypes: [q.type],
          questionCount: 1,
          typeCounts: { [q.type]: 1 },
          imageAnswerMode,
          listenMode:
            q.type === 'listen_type'
              ? q.subType === 'listen_sentence'
                ? 'sentence'
                : 'word'
              : listenMode,
        });
        if (freshlyBuilt.length > 0) {
          rebuilt = freshlyBuilt[0];
        }
      }

      if (!rebuilt) {
        const shuffledOpts =
          Array.isArray(q.options) && q.options.length > 1
            ? [...q.options].sort(() => Math.random() - 0.5)
            : q.options || [];
        rebuilt = {
          ...q,
          options: shuffledOpts,
        };
      }

      return {
        ...rebuilt,
        id: `retry-${idx}-${stamp}-${k}`,
        retryTargetIndex: idx,
      };
    });

    setRetrySessionBase({
      questions: [...questions],
      answers: [...answers],
      elapsedSeconds,
      bestStreak,
    });

    preloadVoices(retryQuestions.slice(0, 4), 4);
    if (sfxEnabled) playQuizLaunchSound();
    pendingLaunchQuestionsRef.current = retryQuestions;
    setIsLaunchingQuiz(true);
  }, [
    isLaunchingQuiz,
    questions,
    answers,
    allVocabs,
    validSourceWords,
    imageAnswerMode,
    listenMode,
    elapsedSeconds,
    bestStreak,
    sfxEnabled,
  ]);

  const handleNextQuestion = useCallback(() => {
    if (!isCurrentAnswered) return;
    clearAudioLoopTimer();
    setSentenceCheckResult(null);
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setTypingInput('');
      setHintLevel(0);
    } else if (retrySessionBase && Array.isArray(retrySessionBase.questions)) {
      // Gộp kết quả các câu vừa làm lại vào đúng vị trí cũ trong bộ đề gốc (giữ nguyên các câu đã đúng trước đó)
      const mergedQuestions = [...retrySessionBase.questions];
      const mergedAnswers = [...retrySessionBase.answers];

      questions.forEach((retriedQ, rIdx) => {
        const targetIdx = retriedQ.retryTargetIndex;
        if (typeof targetIdx === 'number' && targetIdx >= 0 && targetIdx < mergedQuestions.length) {
          const cleanQuestion = { ...retriedQ, isRetried: true };
          delete cleanQuestion.retryTargetIndex;
          mergedQuestions[targetIdx] = cleanQuestion;
          if (answers[rIdx]) {
            mergedAnswers[targetIdx] = {
              ...answers[rIdx],
              questionId: cleanQuestion.id,
              isRetried: true,
            };
          }
        }
      });

      if (sfxEnabled && mergedQuestions.length > 0) {
        const rightCount = mergedAnswers.filter((a) => a?.isCorrect).length;
        playQuizCompleteSound(Math.round((rightCount / mergedQuestions.length) * 100));
      }

      setQuestions(mergedQuestions);
      setAnswers(mergedAnswers);
      setElapsedSeconds((retrySessionBase.elapsedSeconds || 0) + elapsedSeconds);
      setBestStreak((prevBest) => Math.max(retrySessionBase.bestStreak || 0, prevBest));
      setRetrySessionBase(null);
      setReviewFilter('all');
      setPhase('review');
    } else {
      if (sfxEnabled && questions.length > 0) {
        const rightCount = answers.filter((a) => a?.isCorrect).length;
        playQuizCompleteSound(Math.round((rightCount / questions.length) * 100));
      }
      setPhase('review');
    }
  }, [
    isCurrentAnswered,
    currentIndex,
    questions,
    answers,
    retrySessionBase,
    sfxEnabled,
    elapsedSeconds,
    clearAudioLoopTimer,
  ]);

  const handleRevealHint = () => {
    if (!currentQuestion || isCurrentAnswered) return;
    setHintLevel((prev) => Math.min(2, prev + 1));
    inputRef.current?.focus();
  };

  // Nhấn ESC khi đang mở hộp thoại xác nhận thoát -> đóng hộp thoại (chặn ESC thoát hẳn Quiz ở App.jsx)
  useEffect(() => {
    if (!isExitConfirmOpen) return undefined;
    const handleModalEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setExitConfirmMode(null);
      }
    };
    window.addEventListener('keydown', handleModalEsc, true);
    return () => window.removeEventListener('keydown', handleModalEsc, true);
  }, [isExitConfirmOpen]);

  // Phím tắt tiện lợi khi làm bài: 1-4 chọn đáp án, Enter đi tiếp, R nghe lại
  useEffect(() => {
    if (phase !== 'active' || !currentQuestion || isExitConfirmOpen) return undefined;

    const handleKeyDown = (e) => {
      const targetTag = e.target?.tagName?.toLowerCase();
      const isTypingField = targetTag === 'input' || targetTag === 'textarea';

      if (e.key === 'Enter' && isCurrentAnswered) {
        e.preventDefault();
        handleNextQuestion();
        return;
      }

      if (!isTypingField && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        speakWord(
          currentQuestion.speakText || currentQuestion.word,
          currentQuestion.audioUrl,
          null,
          currentQuestion.type === 'listen_type'
        );
        return;
      }

      if (!isTypingField && currentQuestion.inputMode === 'mcq' && !isCurrentAnswered) {
        const num = Number(e.key);
        if (num >= 1 && num <= currentQuestion.options.length) {
          e.preventDefault();
          handleSelectOption(currentQuestion.options[num - 1]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, currentQuestion, isCurrentAnswered, isExitConfirmOpen, handleNextQuestion, handleSelectOption, speakWord]);

  // Tính toán tổng kết ở màn Review
  const stats = useMemo(() => {
    const total = questions.length;
    const correct = answers.filter((a) => a?.isCorrect).length;
    const wrong = total - correct;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    const byType = {};
    questions.forEach((q, idx) => {
      const ans = answers[idx];
      if (!byType[q.type]) {
        byType[q.type] = { total: 0, correct: 0 };
      }
      byType[q.type].total += 1;
      if (ans?.isCorrect) byType[q.type].correct += 1;
    });

    const missedVocabs = [];
    const seenMissed = new Set();
    questions.forEach((q, idx) => {
      const ans = answers[idx];
      if (ans && !ans.isCorrect) {
        const key = q.vocabId || q.word.toLowerCase();
        if (seenMissed.has(key)) return;
        seenMissed.add(key);
        const found = (allVocabs || []).find(
          (v) =>
            (q.vocabId && String(v.id) === String(q.vocabId)) ||
            (v.word || '').trim().toLowerCase() === q.word.toLowerCase()
        );
        if (found) missedVocabs.push(found);
      }
    });

    return { total, correct, wrong, accuracy, byType, missedVocabs };
  }, [questions, answers, allVocabs]);

  const buildHintDisplay = (wordStr, level) => {
    if (!wordStr) return '';
    const trimmed = wordStr.trim();
    if (level <= 0) return '';
    if (level === 1) {
      return trimmed
        .split(' ')
        .map((part) => (part.length <= 1 ? part : `${part[0]}${'·'.repeat(part.length - 1)}`))
        .join('  ');
    }
    return trimmed
      .split(' ')
      .map((part) => {
        if (part.length <= 2) return part;
        const keep = Math.ceil(part.length / 2);
        return `${part.slice(0, keep)}${'·'.repeat(part.length - keep)}`;
      })
      .join('  ');
  };

  let stageContent = null;

  // ========================================================
  // PHASE 1: SETUP — TRẠM CHUẨN BỊ NHIỆM VỤ VŨ TRỤ
  // ========================================================
  if (phase === 'setup') {
    const maxCount = validSourceWords.length;
    const activeTargetTypes = enabledTypes.length > 0 ? enabledTypes : defaultEnabledTypes;
    const maxCustomAllowed = Math.min(
      MAX_QUIZ_QUESTIONS,
      activeTargetTypes.reduce(
        (sum, id) =>
          sum + getMaxCountForQuizType(id, effectiveCapabilityCounts[id] || 0, listenModeOptions),
        0
      )
    );
    const availablePresets = COUNT_PRESETS.filter(
      (n) => n < maxCount && n <= maxCustomAllowed
    );
    const allPresetTarget = Math.min(maxCount, maxCustomAllowed);
    const matchesAnyPreset =
      availablePresets.includes(totalSelectedQuestions) ||
      (allPresetTarget > 0 && totalSelectedQuestions === allPresetTarget);
    const isDerivedCustomTotal = totalSelectedQuestions > 0 && !matchesAnyPreset;
    const isCustomTotalActive =
      isCustomTotalFocused || Boolean(customTotalInput) || isDerivedCustomTotal;
    const displayedCustomTotal = isCustomTotalFocused
      ? customTotalInput
      : customTotalInput || (isDerivedCustomTotal ? String(totalSelectedQuestions) : '');

    stageContent = (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="relative isolate min-h-[calc(100vh-64px)] max-lg:min-h-[calc(100dvh-64px)] w-full flex items-center justify-center px-4 sm:px-6 py-7 overflow-hidden">
        <CosmicBackdrop2D />

        <div
          className={`relative z-10 w-full max-w-[960px] bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(4,9,24,0.65)] overflow-hidden ${
            isLaunchingQuiz ? 'quiz-setup-retract' : 'quiz-cockpit-enter'
          }`}
        >
          {/* Header trạm vũ trụ */}
          <div className="relative px-6 sm:px-8 pt-6 pb-5 bg-[#0F1A34] text-white flex items-center justify-between gap-4 border-b border-slate-800">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center shrink-0 overflow-hidden p-1">
                <img
                  src={astronautImg}
                  alt="Phi hành gia LexiconVocab"
                  className="w-full h-full object-contain select-none"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-headline text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                  {title}
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-300 mt-0.5">
                  {maxCount} từ vựng sẵn sàng · Chấm ngay từng câu · Tự xóa sau khi xem lại
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinishAndExit}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Quay lại"
              aria-label="Đóng bài kiểm tra"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Nội dung cài đặt bài kiểm tra */}
          <div className="p-6 sm:p-8 flex flex-col gap-6">
            {maxCount === 0 ? (
              <div className="py-10 text-center flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">inventory_2</span>
                </div>
                <p className="font-headline font-bold text-base text-slate-900">
                  Nguồn này chưa có từ vựng để tạo đề
                </p>
                <p className="text-xs text-slate-500 max-w-sm">
                  Hãy thêm ít nhất 1 từ vựng vào danh sách trước khi bắt đầu bài kiểm tra.
                </p>
                <button
                  type="button"
                  onClick={handleFinishAndExit}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-[#0F1A34] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Quay lại
                </button>
              </div>
            ) : (
              <>
                {/* 1. Phân bổ nhanh tổng số câu hỏi (tự chia đều cho các dạng đang bật) */}
                <div className="flex flex-col gap-2.5">
                  <h2 className="text-sm font-bold text-slate-900">Phân bổ nhanh số câu hỏi</h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    {availablePresets.map((n) => {
                      const active = !isCustomTotalActive && totalSelectedQuestions === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setIsCustomTotalFocused(false);
                            applyPresetTotal(n);
                          }}
                          className={`h-9 px-4 rounded-xl text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                            active
                              ? 'bg-[#0F1A34] text-white border-[#0F1A34] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F1A34]/50 hover:text-slate-950'
                          }`}
                        >
                          {n} câu
                        </button>
                      );
                    })}
                    {allPresetTarget > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomTotalFocused(false);
                          applyPresetTotal(allPresetTarget);
                        }}
                        className={`h-9 px-4 rounded-xl text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                          !isCustomTotalActive && totalSelectedQuestions === allPresetTarget
                            ? 'bg-[#0F1A34] text-white border-[#0F1A34] shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F1A34]/50 hover:text-slate-950'
                        }`}
                      >
                        Tất cả ({allPresetTarget} câu)
                      </button>
                    )}

                    {/* Ô nhập số lượng câu hỏi tùy chỉnh (đồng bộ hoàn toàn kiểu pill với các mốc bên cạnh) */}
                    <label
                      className={`h-9 px-3.5 rounded-xl border inline-flex items-center gap-1.5 transition-all cursor-text ${
                        isCustomTotalActive
                          ? 'bg-[#0F1A34] text-white border-[#0F1A34] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F1A34]/50 hover:text-slate-950'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[15px] shrink-0 ${
                          isCustomTotalActive ? 'text-white/80' : 'text-slate-400'
                        }`}
                      >
                        edit
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={displayedCustomTotal}
                        onFocus={(e) => {
                          setIsCustomTotalFocused(true);
                          if (!customTotalInput && isDerivedCustomTotal) {
                            setCustomTotalInput(String(totalSelectedQuestions));
                            requestAnimationFrame(() => e.target?.select?.());
                          }
                        }}
                        onBlur={() => {
                          setIsCustomTotalFocused(false);
                          if (customTotalInput && matchesAnyPreset) {
                            setCustomTotalInput('');
                          }
                        }}
                        onChange={(e) => handleCustomTotalChange(e.target.value, maxCustomAllowed)}
                        placeholder={isCustomTotalFocused ? 'VD: 30' : 'Tùy chỉnh'}
                        aria-label="Nhập số lượng câu hỏi tùy chỉnh"
                        title={`Nhập số câu mong muốn (tối đa ${maxCustomAllowed} câu với các dạng đang bật)`}
                        className={`bg-transparent text-xs font-bold outline-none tabular-nums transition-all ${
                          displayedCustomTotal ? 'w-9 text-center' : 'w-[62px]'
                        } ${
                          isCustomTotalActive
                            ? 'text-white placeholder:text-white/55 caret-white'
                            : 'text-slate-800 placeholder:text-slate-500 placeholder:font-bold'
                        }`}
                      />
                      {displayedCustomTotal && (
                        <span className="text-xs font-bold text-white/85 select-none">câu</span>
                      )}
                    </label>
                  </div>
                </div>

                {/* 2. Chọn 5 dạng bài tập + số lượng câu riêng cho từng dạng */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900">Dạng câu hỏi &amp; số câu mỗi dạng</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSetupError('');
                        setCustomTotalInput('');
                        setSelectedTypes(defaultEnabledTypes);
                        const target = Math.max(
                          totalSelectedQuestions,
                          Math.min(10, Math.max(1, maxCount))
                        );
                        setTypeCounts(
                          distributeQuestionCounts(
                            target,
                            defaultEnabledTypes,
                            effectiveCapabilityCounts,
                            capabilities.totalWords,
                            listenModeOptions
                          )
                        );
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-[#0F1A34] transition-colors cursor-pointer"
                    >
                      Chia đều tất cả dạng hợp lệ
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {QUIZ_TYPE_DEFINITIONS.map((def) => {
                      const eligibleCount = effectiveCapabilityCounts[def.id] || 0;
                      const typeMax = getMaxCountForQuizType(
                        def.id,
                        eligibleCount,
                        listenModeOptions
                      );
                      const isStrictCap =
                        STRICT_CAP_QUIZ_TYPES.has(def.id) ||
                        (def.id === 'listen_type' && listenMode === 'sentence');
                      const isDisabled = typeMax === 0;
                      const currentTypeCount = sanitizedTypeCounts[def.id] || 0;
                      const isChecked = !isDisabled && enabledTypes.includes(def.id);
                      const isImageCard = def.id === 'image_quiz';
                      const isListenCard = def.id === 'listen_type';
                      const hasListenSentences = (capabilities.listenSentenceCount || 0) > 0;

                      return (
                        <div
                          key={def.id}
                          role="checkbox"
                          aria-checked={isChecked}
                          aria-disabled={isDisabled}
                          tabIndex={isDisabled ? -1 : 0}
                          onClick={() => !isDisabled && toggleType(def.id)}
                          onKeyDown={(e) => {
                            if (isDisabled) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleType(def.id);
                            }
                          }}
                          className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 ${
                            isDisabled
                              ? 'bg-slate-50 border-slate-200/70 opacity-55 cursor-not-allowed'
                              : isChecked
                              ? 'bg-white text-slate-900 border-[#0F1A34] ring-1 ring-[#0F1A34]/15 shadow-xs cursor-pointer'
                              : 'bg-white text-slate-800 border-slate-200 hover:border-slate-400 cursor-pointer'
                          }`}
                        >
                          {/* Hàng trên: Icon xanh đen + Tiêu đề/Mô tả + Dấu tích chọn */}
                          <div className="flex items-start gap-3">
                            <span
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                isChecked
                                  ? 'bg-[#0F1A34] text-white'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {def.iconText ? (
                                <span className="font-headline text-[13px] font-black tracking-tight leading-none">
                                  {def.iconText}
                                </span>
                              ) : (
                                <span className="material-symbols-outlined text-[20px]">{def.icon}</span>
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-bold text-slate-900 truncate">
                                  {def.label}
                                </span>
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                                    isChecked
                                      ? 'bg-[#0F1A34] border-[#0F1A34] text-white'
                                      : 'bg-white border-slate-300 text-transparent'
                                  }`}
                                  aria-hidden="true"
                                >
                                  <span className="material-symbols-outlined text-[13px]">check</span>
                                </span>
                              </div>
                              <p className="text-[11.5px] mt-0.5 leading-snug text-slate-500">
                                {isDisabled
                                  ? 'Bộ từ này chưa có dữ liệu cho dạng này'
                                  : def.description}
                              </p>
                            </div>
                          </div>

                          {/* Hàng dưới: Bộ chọn số câu riêng cho từng dạng (+ kiểu trả lời ảnh trên thẻ Hình ảnh) */}
                          {!isDisabled && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap"
                            >
                              {/* Tuỳ chọn kiểu câu hỏi gọn ngay trên thẻ Nghe & Hình ảnh */}
                              {isListenCard ? (
                                <div className="flex items-center gap-1 flex-wrap">
                                  {[
                                    { id: 'mix', label: 'Trộn' },
                                    { id: 'word', label: 'Chỉ từ' },
                                    { id: 'sentence', label: 'Chỉ câu' },
                                  ].map((modeOpt) => {
                                    const modeDisabled =
                                      !isChecked || (modeOpt.id === 'sentence' && !hasListenSentences);
                                    return (
                                      <button
                                        key={modeOpt.id}
                                        type="button"
                                        disabled={modeDisabled}
                                        onClick={() => setListenMode(modeOpt.id)}
                                        title={
                                          modeOpt.id === 'sentence' && !hasListenSentences
                                            ? 'Bộ từ này chưa có câu ví dụ tiếng Anh'
                                            : modeOpt.id === 'sentence'
                                            ? `Nghe câu ví dụ tiếng Anh (tối đa ${capabilities.listenSentenceCount} câu)`
                                            : undefined
                                        }
                                        className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                          listenMode === modeOpt.id && isChecked
                                            ? 'bg-[#0F1A34] text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                                        }`}
                                      >
                                        {modeOpt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : isImageCard ? (
                                <div className="flex items-center gap-1 flex-wrap">
                                  {[
                                    { id: 'mix', label: 'Trộn' },
                                    { id: 'mcq', label: 'Trắc nghiệm' },
                                    { id: 'typing', label: 'Điền từ' },
                                  ].map((modeOpt) => (
                                    <button
                                      key={modeOpt.id}
                                      type="button"
                                      disabled={!isChecked}
                                      onClick={() => setImageAnswerMode(modeOpt.id)}
                                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                        imageAnswerMode === modeOpt.id && isChecked
                                          ? 'bg-[#0F1A34] text-white'
                                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                                      }`}
                                    >
                                      {modeOpt.label}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[11px] font-semibold text-slate-400">
                                  Số câu hỏi
                                </span>
                              )}

                              {/* Stepper tăng/giảm & nhập trực tiếp số câu cho dạng này */}
                              <div className="inline-flex items-center gap-1 ml-auto">
                                <button
                                  type="button"
                                  disabled={currentTypeCount <= 0}
                                  onClick={() => {
                                    setEditingTypeDraft(null);
                                    setCountForType(def.id, currentTypeCount - 1);
                                  }}
                                  aria-label={`Giảm số câu ${def.label}`}
                                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:border-[#0F1A34] hover:text-[#0F1A34] text-slate-600 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <span className="material-symbols-outlined text-[15px]">remove</span>
                                </button>

                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={
                                    editingTypeDraft?.typeId === def.id
                                      ? editingTypeDraft.value
                                      : String(currentTypeCount)
                                  }
                                  onFocus={(e) => {
                                    setEditingTypeDraft({
                                      typeId: def.id,
                                      value: String(currentTypeCount),
                                    });
                                    requestAnimationFrame(() => e.target?.select?.());
                                  }}
                                  onBlur={() => {
                                    if (editingTypeDraft?.typeId === def.id && editingTypeDraft.value === '') {
                                      setCountForType(def.id, 0);
                                    }
                                    setEditingTypeDraft(null);
                                  }}
                                  onChange={(e) => {
                                    const digitsOnly = String(e.target.value).replace(/[^\d]/g, '');
                                    if (!digitsOnly) {
                                      setEditingTypeDraft({ typeId: def.id, value: '' });
                                      return;
                                    }
                                    const normalized = Math.min(
                                      typeMax,
                                      Math.max(0, Number.parseInt(digitsOnly, 10))
                                    );
                                    setEditingTypeDraft({
                                      typeId: def.id,
                                      value: String(normalized),
                                    });
                                    setCountForType(def.id, normalized);
                                  }}
                                  aria-label={`Số câu cho dạng ${def.label}`}
                                  title={
                                    isStrictCap
                                      ? `Tối đa ${typeMax} câu (theo số lượng dữ liệu hiện có)`
                                      : `Nhập số câu cho dạng này (tối đa ${typeMax} câu)`
                                  }
                                  className={`w-12 h-7 rounded-lg border text-center text-xs font-extrabold tabular-nums outline-none transition-colors ${
                                    isChecked
                                      ? 'border-[#0F1A34]/35 bg-slate-50 text-[#0F1A34] focus:border-[#0F1A34] focus:bg-white'
                                      : 'border-slate-200 bg-slate-50 text-slate-400 focus:border-[#0F1A34] focus:text-slate-900 focus:bg-white'
                                  }`}
                                />

                                <button
                                  type="button"
                                  disabled={currentTypeCount >= typeMax}
                                  onClick={() => {
                                    setEditingTypeDraft(null);
                                    setCountForType(def.id, currentTypeCount + 1);
                                  }}
                                  aria-label={`Tăng số câu ${def.label}`}
                                  title={
                                    isStrictCap
                                      ? `Tối đa ${typeMax} câu (chỉ có ${typeMax} từ đủ dữ liệu)`
                                      : `Tối đa ${typeMax} câu`
                                  }
                                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:border-[#0F1A34] hover:text-[#0F1A34] text-slate-600 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <span className="material-symbols-outlined text-[15px]">add</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {setupError && (
                  <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <span className="material-symbols-outlined text-[17px]">error</span>
                    <span>{setupError}</span>
                  </div>
                )}

                {/* Nút phóng nhiệm vụ */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={handleFinishAndExit}
                    className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={totalSelectedQuestions <= 0 || isLaunchingQuiz}
                    onClick={() =>
                      launchQuiz(
                        validSourceWords,
                        totalSelectedQuestions,
                        typesWithQuestions,
                        sanitizedTypeCounts,
                        { animate: true }
                      )
                    }
                    className="quiz-start-btn cursor-pointer disabled:cursor-not-allowed focus:outline-none"
                  >
                    <span className="quiz-start-btn-surface text-sm font-bold">
                      <span className="quiz-start-btn-sheen" aria-hidden="true" />
                      <span className="relative z-10">Bắt đầu bài kiểm tra</span>
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  } else if (phase === 'review') {
    // ========================================================
    // PHASE 3: REVIEW — TỔNG KẾT & XEM LẠI (XÓA LOCALSTORAGE KHI THOÁT)
    // ========================================================
    const filteredReview = questions
      .map((q, idx) => ({ q, ans: answers[idx], idx }))
      .filter((entry) => (reviewFilter === 'wrong' ? !entry.ans?.isCorrect : true));

    const missionHeadline =
      stats.accuracy >= 90
        ? 'Hoàn thành xuất sắc hành trình!'
        : stats.accuracy >= 70
        ? 'Làm rất tốt, tiếp tục giữ phong độ!'
        : 'Đã hoàn tất — cùng ôn lại các từ còn nhầm nhé!';

    stageContent = (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="relative isolate min-h-[calc(100vh-64px)] max-lg:min-h-[calc(100dvh-64px)] w-full px-4 sm:px-6 py-8 overflow-hidden">
        <CosmicBackdrop2D />

        <div className="relative z-10 max-w-[960px] mx-auto flex flex-col gap-5 animate-in fade-in duration-300">
          {/* Card tổng kết chính */}
          <section className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(4,9,24,0.65)] overflow-hidden">
            <div className="px-6 sm:px-8 py-6 bg-[#0F1A34] text-white flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-800/90 border border-slate-700 p-1.5 shrink-0">
                  <img
                    src={astronautImg}
                    alt="Phi hành gia chúc mừng"
                    className="w-full h-full object-contain select-none"
                  />
                </div>
                <div>
                  <h1 className="font-headline text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                    {missionHeadline}
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-300 mt-1">
                    {title} · {stats.correct}/{stats.total} câu đúng · Thời gian {formatDuration(elapsedSeconds)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="px-4 py-2.5 rounded-2xl bg-slate-800/90 border border-slate-700 text-center">
                  <div className="font-headline text-2xl font-black text-amber-300 tabular-nums leading-none">
                    {stats.accuracy}%
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-300 mt-1">Chính xác</div>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-slate-800/90 border border-slate-700 text-center">
                  <div className="font-headline text-2xl font-black text-emerald-400 tabular-nums leading-none">
                    {bestStreak}
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-300 mt-1">Chuỗi cao nhất</div>
                </div>
              </div>
            </div>

            {/* Phân tích theo dạng câu hỏi (lưới cân đối + thanh tiến độ chính xác) + thanh hành động */}
            {(() => {
              const typeOrder = QUIZ_TYPE_DEFINITIONS.map((d) => d.id);
              const typeEntries = Object.entries(stats.byType).sort(
                ([a], [b]) => typeOrder.indexOf(a) - typeOrder.indexOf(b)
              );
              const gridColsClass =
                typeEntries.length === 1
                  ? 'grid-cols-1'
                  : typeEntries.length === 2 || typeEntries.length === 4
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

              return (
                <div className="p-6 sm:p-7 flex flex-col gap-6">
                  {typeEntries.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Kết quả theo từng dạng bài
                        </h2>
                        <span className="text-[11px] font-medium text-slate-400">
                          {typeEntries.length} dạng đã làm
                        </span>
                      </div>

                      <div className={`grid ${gridColsClass} gap-3`}>
                        {typeEntries.map(([tId, info]) => {
                          const badge = getTypeBadgeStyle(tId);
                          const pct = info.total > 0 ? Math.round((info.correct / info.total) * 100) : 0;
                          const isPerfect = info.correct === info.total && info.total > 0;
                          const isZero = info.correct === 0;

                          const scorePillCls = isPerfect
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                            : isZero
                            ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                            : 'bg-amber-50 text-amber-800 border-amber-200/80';

                          const barFillCls = isPerfect
                            ? 'bg-emerald-500'
                            : isZero
                            ? 'bg-rose-400'
                            : 'bg-amber-500';

                          return (
                            <div
                              key={tId}
                              className="p-3.5 rounded-2xl bg-slate-50/75 border border-slate-200/80 flex flex-col gap-2.5"
                            >
                              <div className="flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-8 h-8 rounded-xl bg-[#0F1A34] text-white flex items-center justify-center shrink-0">
                                    {badge.iconText ? (
                                      <span className="font-headline text-[11px] font-black tracking-tight leading-none">
                                        {badge.iconText}
                                      </span>
                                    ) : (
                                      <span className="material-symbols-outlined text-[17px]">
                                        {badge.icon}
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-xs font-bold text-slate-800 truncate">
                                    {badge.label}
                                  </span>
                                </div>

                                <span
                                  className={`px-2 py-0.5 rounded-lg border text-[11.5px] font-extrabold tabular-nums shrink-0 ${scorePillCls}`}
                                >
                                  {info.correct}/{info.total}
                                </span>
                              </div>

                              <div className="h-1.5 w-full rounded-full bg-slate-200/75 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ease-out ${barFillCls}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Thanh hành động căn đối trái - phải rõ ràng thứ bậc */}
                  <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          clearQuizSessionFromStorage();
                          setRetrySessionBase(null);
                          setSelectedTypes(defaultEnabledTypes);
                          setCustomTotalInput('');
                          setTypeCounts(
                            distributeQuestionCounts(
                              Math.min(10, Math.max(1, validSourceWords.length)),
                              defaultEnabledTypes,
                              effectiveCapabilityCounts,
                              capabilities.totalWords,
                              listenModeOptions
                            )
                          );
                          setSetupError('');
                          setPhase('setup');
                        }}
                        className="h-10 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 hover:border-slate-300 text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[17px]">tune</span>
                        <span>Tạo đề mới</span>
                      </button>

                      <div className="flex items-center justify-end gap-2.5 flex-wrap">
                        {stats.wrong > 0 && (
                          <button
                            type="button"
                            onClick={handleRetryWrongQuestions}
                            className="h-10 px-4 rounded-xl bg-[#0F1A34] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs active:scale-[0.98]"
                          >
                            <span className="material-symbols-outlined text-[17px]">replay</span>
                            <span>Làm lại câu sai ({stats.wrong})</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleFinishAndExit}
                          className="h-10 px-5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 active:scale-[0.98]"
                        >
                          <span className="material-symbols-outlined text-[17px]">check_circle</span>
                          <span>Hoàn tất &amp; thoát</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[14px]">info</span>
                      <span>
                        Phiên bài làm chỉ lưu tạm cục bộ và sẽ tự xóa khi bạn bấm &ldquo;Hoàn tất &amp; thoát&rdquo;.
                      </span>
                    </p>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Danh sách chi tiết từng câu đã làm để xem lại */}
          <section className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_20px_50px_-14px_rgba(4,9,24,0.5)] p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-headline text-base font-extrabold text-slate-900">
                Xem lại chi tiết câu trả lời
              </h2>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setReviewFilter('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    reviewFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tất cả ({stats.total})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('wrong')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    reviewFilter === 'wrong'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Câu sai ({stats.wrong})
                </button>
              </div>
            </div>

            {filteredReview.length === 0 ? (
              <div className="py-10 text-center text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-2xl border border-emerald-200">
                Tuyệt vời! Bạn không làm sai câu nào.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredReview.map(({ q, ans, idx }) => {
                  const badge = getTypeBadgeStyle(q.type);
                  const isRight = Boolean(ans?.isCorrect);
                  const matchedVocab = (allVocabs || []).find(
                    (v) =>
                      (q.vocabId && String(v.id) === String(q.vocabId)) ||
                      (v.word || '').trim().toLowerCase() === q.word.toLowerCase()
                  );

                  return (
                    <div
                      key={q.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isRight
                          ? 'bg-slate-50/80 border-slate-200/90'
                          : 'bg-rose-50/50 border-rose-200/90'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            isRight ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {isRight ? 'check' : 'close'}
                          </span>
                        </span>

                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                              Câu {idx + 1}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                            {(q.isRetried || ans?.isRetried) && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/80 text-slate-700">
                                Đã làm lại
                              </span>
                            )}
                            <span className="font-bold text-sm text-slate-900">{q.word}</span>
                            {q.meaning && (
                              <span className="text-xs text-slate-500">— {q.meaning}</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span>
                              <span className="text-slate-500">Bạn chọn: </span>
                              <strong className={isRight ? 'text-emerald-700' : 'text-rose-700'}>
                                {ans?.userAnswer || '(Bỏ trống)'}
                              </strong>
                            </span>
                            {!isRight && (
                              <span>
                                <span className="text-slate-500">Đáp án đúng: </span>
                                <strong className="text-emerald-700">{q.correctAnswer}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onPointerEnter={() => preloadVoice(q.speakText || q.word)}
                          onClick={() => speakWord(q.speakText || q.word, q.audioUrl, 1)}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:border-slate-400 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                          title="Nghe phát âm"
                        >
                          <span className="material-symbols-outlined text-[17px]">volume_up</span>
                        </button>
                        {matchedVocab && onInspectVocab && (
                          <button
                            type="button"
                            onClick={() => onInspectVocab(matchedVocab)}
                            className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-900 hover:border-slate-900 text-slate-700 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            Xem thẻ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  } else if (currentQuestion) {
    // ========================================================
    // PHASE 2: ACTIVE — ĐANG LÀM BÀI (CHẤM NGAY TỪNG CÂU)
    // ========================================================
    const typeBadge = getTypeBadgeStyle(currentQuestion.type);
    const answeredCorrectCount = answers.filter((a) => a?.isCorrect).length;
    const answeredWrongCount = answers.filter((a) => a && !a.isCorrect).length;
    const currentImgFailed = Boolean(imageErrorMap[currentQuestion.id]);
    const hintPreview = buildHintDisplay(currentQuestion.correctAnswer, hintLevel);

    stageContent = (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="relative isolate min-h-[calc(100vh-64px)] max-lg:min-h-[calc(100dvh-64px)] w-full flex flex-col items-center justify-center px-4 sm:px-6 py-6 overflow-hidden">
        <CosmicBackdrop2D />

        <div
          className={`relative z-10 w-full max-w-[920px] flex flex-col gap-4 ${
            justLaunched ? 'quiz-cockpit-launch-in' : 'quiz-cockpit-enter'
          }`}
        >
        {/* Thanh trạng thái hành trình vũ trụ */}
        <div className="px-5 py-3.5 rounded-2xl bg-[#0F1A34]/95 border border-slate-700/80 shadow-lg text-white flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xs font-bold text-slate-200 truncate max-w-[240px] sm:max-w-[360px]">
                {title}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-xs font-bold tabular-nums shrink-0">
              {currentStreak >= 2 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950">
                  <span className="material-symbols-outlined text-[14px]">local_fire_department</span>
                  <span>Chuỗi {currentStreak}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                <span>{answeredCorrectCount}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-rose-400">
                <span className="material-symbols-outlined text-[15px]">cancel</span>
                <span>{answeredWrongCount}</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-amber-300 tabular-nums shrink-0">
                {currentIndex + 1}/{questions.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !sfxEnabled;
                  setSfxEnabled(next);
                  saveQuizSfxEnabled(next);
                }}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  sfxEnabled
                    ? 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                    : 'bg-slate-800/70 hover:bg-slate-700 text-slate-500'
                }`}
                title={sfxEnabled ? 'Tắt âm thanh đúng / sai' : 'Bật âm thanh đúng / sai'}
                aria-label={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {sfxEnabled ? 'music_note' : 'music_off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setExitConfirmMode('setup')}
                className="ml-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                title="Quay lại màn hình thiết lập bài kiểm tra"
              >
                Thoát
              </button>
            </div>
          </div>

          <CosmicOrbitProgress
            total={questions.length}
            currentIndex={currentIndex}
            answers={answers}
          />
        </div>

        {/* Buồng lái câu hỏi (Nền trắng độ tương phản cao trên nền vũ trụ 2D) */}
        <section
          key={currentQuestion.id}
          className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_60px_-14px_rgba(4,9,24,0.68)] p-6 sm:p-8 flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          {/* Hàng nhãn dạng bài tập & từ loại */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shadow-2xs ${typeBadge.cls}`}
              >
                {typeBadge.iconText ? (
                  <span className="font-headline text-[10px] font-black tracking-tight leading-none px-1 py-0.5 rounded bg-white/20">
                    {typeBadge.iconText}
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[15px]">{typeBadge.icon}</span>
                )}
                <span>{typeBadge.label}</span>
              </span>
              {currentQuestion.type === 'listen_type' && currentQuestion.subType === 'listen_sentence' && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  Câu ví dụ
                </span>
              )}
              {currentQuestion.posBadge && currentQuestion.subType !== 'listen_sentence' && (
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${currentQuestion.posBadge.colorClass}`}
                >
                  {currentQuestion.posBadge.label}
                </span>
              )}
            </div>

            {currentQuestion.inputMode === 'mcq' && !isCurrentAnswered && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 [@media(hover:none)]:hidden">
                Phím tắt <kbd className="[@media(hover:none)]:hidden px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">1–{currentQuestion.options.length}</kbd>
              </span>
            )}
          </div>

          {/* KHU VỰC ĐỀ BÀI THEO TỪNG DẠNG */}
          <div className="flex flex-col items-center text-center gap-3 py-2">
            <p className="text-xs sm:text-[13px] font-semibold text-slate-500">
              {currentQuestion.promptLabel}
            </p>

            {/* DẠNG 1: NGHE VOICE (Từ vựng hoặc Câu ví dụ) */}
            {currentQuestion.type === 'listen_type' && (
              <div className="flex flex-col items-center gap-3.5 my-2">
                <button
                  type="button"
                  onClick={() =>
                    speakWord(
                      currentQuestion.speakText || currentQuestion.word,
                      currentQuestion.audioUrl,
                      null,
                      true
                    )
                  }
                  className={`w-20 h-20 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md active:scale-95 ${
                    isSpeaking
                      ? 'bg-crimson-primary text-white ring-4 ring-crimson-primary/25'
                      : 'bg-[#0F1A34] hover:bg-crimson-primary text-white'
                  }`}
                  title={`Nghe phát âm ${playbackSpeed}x (Phím R)`}
                  aria-label="Nghe phát âm"
                >
                  <SoundWaveBars active={isSpeaking} />
                </button>

                {/* Nút lặp lại MP3 bên trái biểu tượng tốc độ + Bộ chọn tốc độ phát âm căn giữa dưới nút tròn */}
                <div
                  role="group"
                  aria-label="Lặp lại và chọn tốc độ phát âm"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80"
                >
                  <button
                    type="button"
                    aria-pressed={isAudioLooping}
                    onClick={() => {
                      const nextLoop = !isAudioLooping;
                      isAudioLoopingRef.current = nextLoop;
                      setIsAudioLooping(nextLoop);
                      if (nextLoop) {
                        if (!isSpeaking) {
                          speakWord(
                            currentQuestion.speakText || currentQuestion.word,
                            currentQuestion.audioUrl,
                            null,
                            true
                          );
                        }
                      } else {
                        clearAudioLoopTimer();
                      }
                    }}
                    className={`h-7 px-2 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer ${
                      isAudioLooping
                        ? 'bg-[#0F1A34] text-amber-300 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-white/80'
                    }`}
                    title={
                      isAudioLooping
                        ? 'Đang lặp lại liên tục — bấm để tắt'
                        : 'Bật lặp lại phát âm liên tục'
                    }
                    aria-label={isAudioLooping ? 'Tắt lặp lại phát âm' : 'Bật lặp lại phát âm'}
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {isAudioLooping ? 'repeat_on' : 'repeat'}
                    </span>
                  </button>

                  <span className="w-px h-4 bg-slate-300/80 mx-0.5 select-none" aria-hidden="true" />

                  <span
                    className="material-symbols-outlined text-[15px] text-slate-400 pl-1 pr-0.5 select-none"
                    aria-hidden="true"
                  >
                    speed
                  </span>
                  {PLAYBACK_SPEEDS.map((speed) => {
                    const active = playbackSpeed === speed;
                    return (
                      <button
                        key={speed}
                        type="button"
                        onClick={() => {
                          setPlaybackSpeed(speed);
                          playbackSpeedRef.current = speed;
                          speakWord(
                            currentQuestion.speakText || currentQuestion.word,
                            currentQuestion.audioUrl,
                            speed,
                            true
                          );
                        }}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-bold tabular-nums transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0F1A34] text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                        }`}
                        title={`Chuyển sang tốc độ ${speed}x và nghe thử`}
                      >
                        {speed}x
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-slate-500 max-w-xl">
                  <span className="tabular-nums font-semibold">
                    {currentQuestion.subType === 'listen_sentence' ? (
                      `${currentQuestion.correctAnswer.trim().split(/\s+/).length} từ`
                    ) : (
                      <>
                        {currentQuestion.correctAnswer.replace(/\s+/g, '').length} chữ cái
                        {currentQuestion.correctAnswer.includes(' ')
                          ? ` · ${currentQuestion.correctAnswer.trim().split(/\s+/).length} từ`
                          : ''}
                      </>
                    )}
                  </span>
                  {hintPreview && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 font-mono font-bold text-amber-900 tracking-wider break-words">
                      {hintPreview}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* DẠNG 2: CHO TỪ TIẾNG ANH -> CHỌN NGHĨA TIẾNG VIỆT */}
            {currentQuestion.type === 'en_to_vi' && (
              <div className="flex flex-col items-center gap-2 my-1">
                <h2 className="font-headline text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
                  {currentQuestion.word}
                </h2>
                {currentQuestion.phonetic && (
                  <span className="text-sm font-mono text-slate-400 font-medium">
                    {currentQuestion.phonetic}
                  </span>
                )}
              </div>
            )}

            {/* DẠNG 3: CHO NGHĨA TIẾNG VIỆT -> CHỌN TỪ TIẾNG ANH */}
            {currentQuestion.type === 'vi_to_en' && (
              <div className="flex items-center justify-center my-2 max-w-xl">
                <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-slate-950 leading-snug">
                  {currentQuestion.meaning}
                </h2>
              </div>
            )}

            {/* DẠNG 4: CHO TỪ TIẾNG ANH -> CHỌN PATTERN / ĐỒNG NGHĨA / GẦN NGHĨA */}
            {currentQuestion.type === 'pattern_or_relation' && (
              <div className="flex flex-col items-center gap-2 my-1">
                <h2 className="font-headline text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight">
                  {currentQuestion.word}
                </h2>
                {(currentQuestion.patternHintMeaning || currentQuestion.meaning) && (
                  <p className="text-sm font-semibold text-slate-600">
                    Nghĩa: <span className="text-slate-900">{currentQuestion.patternHintMeaning || currentQuestion.meaning}</span>
                  </p>
                )}
              </div>
            )}

            {/* DẠNG 5: CHO HÌNH ẢNH -> CHỌN HOẶC ĐIỀN TỪ TIẾNG ANH */}
            {currentQuestion.type === 'image_quiz' && (
              <div className="flex flex-col items-center gap-3 w-full my-1">
                {!currentImgFailed && currentQuestion.imageUrl ? (
                  <div className="w-full max-w-md h-52 sm:h-60 rounded-2xl bg-slate-50 border border-slate-200/90 overflow-hidden flex items-center justify-center p-2 shadow-2xs">
                    <img
                      src={currentQuestion.imageUrl}
                      alt="Hình minh họa từ vựng"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImageErrorMap((prev) => ({ ...prev, [currentQuestion.id]: true }))
                      }
                      className="max-w-full max-h-full object-contain rounded-xl select-none"
                    />
                  </div>
                ) : (
                  <div className="w-full max-w-md py-8 px-4 rounded-2xl bg-slate-50 border border-slate-200 text-center flex flex-col items-center gap-1.5">
                    <span className="material-symbols-outlined text-[28px] text-slate-400">broken_image</span>
                    <span className="text-xs text-slate-500">Không tải được ảnh minh họa — gợi ý nghĩa:</span>
                    <span className="font-bold text-base text-slate-900">{currentQuestion.meaning}</span>
                  </div>
                )}

                {currentQuestion.inputMode === 'typing' && hintPreview && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 font-mono text-xs font-bold text-amber-900 tracking-wider">
                    {hintPreview}
                  </span>
                )}
              </div>
            )}

            {/* DẠNG 6: ĐIỀN TỪ VÀO CÂU VÍ DỤ (ĐỤC LỖ) */}
            {currentQuestion.type === 'fill_blank' && (
              <div className="flex flex-col items-center gap-3.5 w-full max-w-2xl my-1">
                <div className="w-full px-6 py-5 rounded-2xl bg-slate-50 border border-slate-200/90 text-slate-900 text-lg sm:text-xl font-semibold leading-relaxed text-center">
                  <span>{currentQuestion.blankBefore}</span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[104px] px-3 py-0.5 mx-1 rounded-xl border-2 font-extrabold tracking-tight align-baseline transition-colors ${
                      isCurrentAnswered
                        ? currentAnswerRecord.isCorrect
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-800'
                          : 'bg-rose-100 border-rose-500 text-rose-800'
                        : typingInput.trim()
                        ? 'bg-white border-[#0F1A34] text-[#0F1A34]'
                        : 'bg-white border-dashed border-slate-400 text-slate-400'
                    }`}
                  >
                    {isCurrentAnswered
                      ? currentAnswerRecord.isCorrect
                        ? currentAnswerRecord.userAnswer
                        : currentQuestion.correctAnswer
                      : typingInput.trim() || '________'}
                  </span>
                  <span>{currentQuestion.blankAfter}</span>
                </div>

                {currentQuestion.meaning && (
                  <p className="text-sm font-semibold text-slate-600">
                    Nghĩa: <span className="text-slate-900">{currentQuestion.meaning}</span>
                  </p>
                )}

                {hintPreview && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 font-mono text-xs font-bold text-amber-900 tracking-wider">
                    {hintPreview}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* KHU VỰC TRẢ LỜI: TRẮC NGHIỆM 4 ĐÁP ÁN HOẶC ĐIỀN TỪ */}
          {currentQuestion.inputMode === 'mcq' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQuestion.options.map((opt, optIdx) => {
                const isSelected =
                  isCurrentAnswered &&
                  normalizeAnswerForCompare(currentAnswerRecord.userAnswer) ===
                    normalizeAnswerForCompare(opt);
                const isRightOption =
                  normalizeAnswerForCompare(opt) ===
                  normalizeAnswerForCompare(currentQuestion.correctAnswer);

                let btnStyle =
                  'bg-white hover:bg-slate-50 text-slate-900 border-slate-200 hover:border-slate-900 cursor-pointer';
                let badgeStyle = 'bg-slate-100 text-slate-600 group-hover/opt:bg-slate-900 group-hover/opt:text-white';

                if (isCurrentAnswered) {
                  if (isRightOption) {
                    btnStyle = 'bg-emerald-50 text-emerald-950 border-emerald-500 ring-2 ring-emerald-500/20 cursor-default';
                    badgeStyle = 'bg-emerald-600 text-white';
                  } else if (isSelected && !isRightOption) {
                    btnStyle = 'bg-rose-50 text-rose-950 border-rose-500 ring-2 ring-rose-500/20 cursor-default';
                    badgeStyle = 'bg-rose-600 text-white';
                  } else {
                    btnStyle = 'bg-slate-50/70 text-slate-400 border-slate-200/70 opacity-65 cursor-default';
                    badgeStyle = 'bg-slate-200 text-slate-500';
                  }
                }

                const isPatternOpt = currentQuestion.subType === 'pattern';

                return (
                  <button
                    key={`${opt}-${optIdx}`}
                    type="button"
                    disabled={isCurrentAnswered}
                    onClick={() => handleSelectOption(opt)}
                    className={`group/opt p-4 rounded-2xl border-2 text-left transition-all flex items-center gap-3 ${btnStyle}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                    >
                      {OPTION_LETTERS[optIdx] || optIdx + 1}
                    </span>
                    <span
                      className={`text-sm font-bold leading-snug break-words flex-1 ${
                        isPatternOpt ? 'font-mono text-crimson-primary' : ''
                      }`}
                    >
                      {opt}
                    </span>
                    {isCurrentAnswered && isRightOption && (
                      <span className="material-symbols-outlined text-[20px] text-emerald-600 shrink-0">
                        check_circle
                      </span>
                    )}
                    {isCurrentAnswered && isSelected && !isRightOption && (
                      <span className="material-symbols-outlined text-[20px] text-rose-600 shrink-0">
                        cancel
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={handleSubmitTyping} className="flex flex-col gap-3">
              {(() => {
                const showInlineSentenceHighlight =
                  !isCurrentAnswered &&
                  currentQuestion.subType === 'listen_sentence' &&
                  Boolean(sentenceCheckResult?.userWordStatuses?.length) &&
                  Boolean(typingInput);

                let inlineSegments = null;
                if (showInlineSentenceHighlight) {
                  const statuses = sentenceCheckResult.userWordStatuses;
                  let sIdx = 0;
                  inlineSegments = typingInput.split(/(\s+)/).map((seg, segIdx) => {
                    if (!seg || /^\s+$/.test(seg)) {
                      return <span key={`ws-${segIdx}`}>{seg}</span>;
                    }
                    const norm = normalizeAnswerForCompare(seg);
                    let matchedStatus = null;
                    if (norm) {
                      const lookaheadEnd = Math.min(statuses.length, sIdx + 4);
                      for (let k = sIdx; k < lookaheadEnd; k += 1) {
                        if (statuses[k].norm === norm) {
                          matchedStatus = statuses[k].status;
                          sIdx = k + 1;
                          break;
                        }
                      }
                    }
                    const colorCls =
                      matchedStatus === 'correct'
                        ? 'text-emerald-600'
                        : matchedStatus === 'wrong' || matchedStatus === 'extra'
                        ? 'text-rose-600 underline decoration-wavy decoration-rose-400 underline-offset-4'
                        : 'text-slate-950';
                    return (
                      <span key={`wd-${segIdx}`} className={colorCls}>
                        {seg}
                      </span>
                    );
                  });
                }

                const syncMirrorScroll = (el) => {
                  if (inputMirrorRef.current && el) {
                    inputMirrorRef.current.scrollLeft = el.scrollLeft;
                  }
                };

                return (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div
                      className={`relative flex-1 h-12 rounded-2xl border-2 overflow-hidden transition-all ${
                        isCurrentAnswered
                          ? currentAnswerRecord.isCorrect
                            ? 'bg-emerald-50 border-emerald-500'
                            : 'bg-rose-50 border-rose-500'
                          : showInlineSentenceHighlight
                          ? 'bg-white border-slate-900'
                          : 'bg-slate-50 focus-within:bg-white border-slate-200 focus-within:border-slate-900'
                      }`}
                    >
                      {showInlineSentenceHighlight && (
                        <div
                          ref={inputMirrorRef}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 px-4 flex items-center whitespace-pre overflow-hidden text-base font-bold select-none"
                        >
                          {inlineSegments}
                        </div>
                      )}

                      <input
                        ref={inputRef}
                        type="text"
                        value={typingInput}
                        disabled={isCurrentAnswered}
                        onChange={(e) => {
                          setTypingInput(e.target.value);
                          syncMirrorScroll(e.target);
                        }}
                        onScroll={(e) => syncMirrorScroll(e.target)}
                        onKeyUp={(e) => syncMirrorScroll(e.target)}
                        onClick={(e) => syncMirrorScroll(e.target)}
                        placeholder={
                          currentQuestion.subType === 'listen_sentence'
                            ? 'Nghe câu ví dụ và nhập lại bằng tiếng Anh rồi nhấn Enter...'
                            : 'Nhập từ tiếng Anh chính xác rồi nhấn Enter...'
                        }
                        autoComplete="off"
                        spellCheck="false"
                        className={`relative z-10 w-full h-full px-4 bg-transparent text-base font-bold outline-none ${
                          showInlineSentenceHighlight
                            ? 'text-transparent caret-slate-900 selection:bg-sky-200/50'
                            : isCurrentAnswered
                            ? currentAnswerRecord.isCorrect
                              ? 'text-emerald-950'
                              : 'text-rose-950'
                            : 'text-slate-950 placeholder:text-slate-400 placeholder:font-medium'
                        }`}
                      />
                    </div>

                    {!isCurrentAnswered && (
                      <button
                        type="submit"
                        disabled={!typingInput.trim()}
                        className="h-12 px-6 rounded-2xl bg-crimson-primary hover:bg-crimson-dark disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-bold transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
                      >
                        {currentQuestion.subType === 'listen_sentence' && sentenceCheckResult
                          ? 'Kiểm tra lại'
                          : 'Kiểm tra'}
                      </button>
                    )}
                  </div>
                );
              })()}

              {!isCurrentAnswered && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={handleRevealHint}
                      disabled={hintLevel >= 2}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 disabled:opacity-45 inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-[15px]">lightbulb</span>
                      <span>
                        {hintLevel === 0
                          ? 'Gợi ý chữ cái đầu'
                          : hintLevel === 1
                          ? 'Hiện thêm gợi ý'
                          : 'Đã hiện tối đa gợi ý'}
                      </span>
                    </button>

                    {currentQuestion.subType === 'listen_sentence' && sentenceCheckResult && (
                      <span className="text-xs font-semibold text-rose-600 tabular-nums">
                        Đúng {sentenceCheckResult.matchedCount}/{sentenceCheckResult.totalExpected} từ
                        {sentenceCheckResult.missingCount > 0
                          ? ` · thiếu ${sentenceCheckResult.missingCount} từ`
                          : ''}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      recordAnswer(
                        currentQuestion.subType === 'listen_sentence' && typingInput.trim()
                          ? typingInput.trim()
                          : '(Bỏ qua)',
                        false
                      )
                    }
                    className="text-xs font-semibold text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {currentQuestion.subType === 'listen_sentence' && sentenceCheckResult
                      ? 'Chấp nhận & xem đáp án'
                      : 'Không nhớ, xem đáp án'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* PHẢN HỒI CHẤM NGAY TỪNG CÂU (Gọn nhẹ, chỉ hiển thị kết quả & đáp án đúng) */}
          {isCurrentAnswered && (
            <div
              className={`px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150 ${
                currentAnswerRecord.isCorrect
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    currentAnswerRecord.isCorrect
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {currentAnswerRecord.isCorrect ? 'check' : 'close'}
                  </span>
                </span>
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-headline font-extrabold text-sm">
                    {currentAnswerRecord.isCorrect ? 'Chính xác!' : 'Chưa đúng!'}
                  </span>
                  {!currentAnswerRecord.isCorrect && (
                    <span className="text-xs sm:text-[13px] font-semibold">
                      Đáp án đúng:{' '}
                      <strong className="font-extrabold underline decoration-2 underline-offset-2">
                        {currentQuestion.correctAnswer}
                      </strong>
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextQuestion}
                className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98]"
              >
                <span>
                  {currentIndex + 1 < questions.length ? 'Câu tiếp theo' : 'Xem kết quả'}
                </span>
                <span className="material-symbols-outlined text-[17px]">arrow_forward</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
    );
  }

  const overlayPortals = (
    <>
      <QuizLaunchOverlay2D
        active={isLaunchingQuiz}
        onRevealActive={handleLaunchRevealActive}
        onComplete={handleLaunchComplete}
      />

      {/* Hộp thoại xác nhận thoát theo chủ đề Hành tinh 2D Vũ trụ (Portal lên document.body để luôn căn giữa viewport dù trang dài/đang cuộn) */}
      {isExitConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quiz-exit-confirm-title"
          onClick={() => setExitConfirmMode(null)}
          /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
          className="fixed inset-0 z-[75] flex items-center justify-center px-4 bg-[#050A18]/75 backdrop-blur-xs animate-in fade-in duration-150 max-sm:px-2"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-3xl bg-white border border-slate-200/90 shadow-[0_28px_70px_-14px_rgba(4,9,24,0.8)] overflow-hidden quiz-cockpit-enter"
          >
            {/* Header hành tinh 2D cel-shaded trên nền đêm vũ trụ */}
            <div className="relative px-6 pt-7 pb-6 bg-gradient-to-b from-[#091022] via-[#0F1A34] to-[#162447] text-center overflow-hidden">
              {/* Quỹ đạo & các ngôi sao 2D trang trí */}
              <svg
                viewBox="0 0 420 150"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-85"
              >
                <ellipse
                  cx="210"
                  cy="92"
                  rx="178"
                  ry="58"
                  stroke="#334E82"
                  strokeWidth="1.4"
                  strokeDasharray="5 8"
                  opacity="0.55"
                />
                <circle cx="52" cy="34" r="2" fill="#F8FAFC" opacity="0.75" />
                <circle cx="96" cy="112" r="1.5" fill="#99F6E4" opacity="0.7" />
                <circle cx="344" cy="38" r="2" fill="#FDE68A" opacity="0.85" />
                <circle cx="372" cy="102" r="1.6" fill="#F8FAFC" opacity="0.65" />
                {/* Sao 4 cánh comic */}
                <path
                  d="M 80 28 L 82 34 L 88 36 L 82 38 L 80 44 L 78 38 L 72 36 L 78 34 Z"
                  fill="#FDE68A"
                />
                <path
                  d="M 326 86 L 327.6 90.4 L 332 92 L 327.6 93.6 L 326 98 L 324.4 93.6 L 320 92 L 324.4 90.4 Z"
                  fill="#38BDF8"
                />
              </svg>

              {/* Hành tinh có vành đai 2D cel-shaded + vệ tinh nhỏ */}
              <div className="relative z-10 mx-auto w-28 h-20 flex items-center justify-center">
                <svg
                  viewBox="0 0 140 100"
                  fill="none"
                  aria-hidden="true"
                  className="w-28 h-auto drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)] animate-planet-float-a"
                >
                  <defs>
                    <clipPath id="quiz-exit-planet-clip">
                      <circle cx="70" cy="50" r="24" />
                    </clipPath>
                  </defs>
                  {/* Nửa sau vành đai */}
                  <g className="animate-planet-ring-wobble" style={{ transformOrigin: '70px 50px' }}>
                    <path
                      d="M 12 50 A 58 16 0 0 1 128 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
                      fill="#FDE68A"
                    />
                    <path
                      d="M 22 50 A 48 12.8 0 0 1 118 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
                      fill="#F59E0B"
                    />
                    <path d="M 12 50 A 58 16 0 0 1 128 50" stroke="#261512" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M 34 50 A 36 9.5 0 0 1 106 50" stroke="#261512" strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                  {/* Thân hành tinh đỏ Crimson cel-shaded */}
                  <circle cx="70" cy="50" r="24" fill="#E31E24" />
                  <g clipPath="url(#quiz-exit-planet-clip)">
                    <path d="M 40 42 Q 70 35 100 42 L 100 48 Q 70 41 40 48 Z" fill="#F87171" opacity="0.82" />
                    <path d="M 40 53 Q 70 47 100 54 L 100 60 Q 70 53 40 60 Z" fill="#7F1D1D" opacity="0.52" />
                    <ellipse cx="60" cy="38" rx="10" ry="5.5" transform="rotate(-24 60 38)" fill="#FCA5A5" opacity="0.72" />
                    <path d="M 88 26 A 24 24 0 0 1 46 69 A 22 22 0 0 0 88 26 Z" fill="#991B1B" opacity="0.82" />
                  </g>
                  <circle cx="70" cy="50" r="24" stroke="#261512" strokeWidth="3.2" />
                  {/* Nửa trước vành đai */}
                  <g className="animate-planet-ring-wobble" style={{ transformOrigin: '70px 50px' }}>
                    <path
                      d="M 128 50 A 58 16 0 0 1 12 50 L 34 50 A 36 9.5 0 0 0 106 50 Z"
                      fill="#FDE68A"
                    />
                    <path
                      d="M 118 50 A 48 12.8 0 0 1 22 50 L 34 50 A 36 9.5 0 0 0 106 50 Z"
                      fill="#F59E0B"
                    />
                    <path d="M 128 50 A 58 16 0 0 1 12 50" stroke="#261512" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M 106 50 A 36 9.5 0 0 1 34 50" stroke="#261512" strokeWidth="2.4" strokeLinecap="round" />
                  </g>
                  {/* Vệ tinh ngọc bích nhỏ bên cạnh */}
                  <circle cx="114" cy="24" r="6" fill="#5EEAD4" stroke="#261512" strokeWidth="2.4" />
                  <circle cx="112" cy="22.5" r="1.8" fill="#CCFBF1" />
                </svg>
              </div>

              <h2
                id="quiz-exit-confirm-title"
                className="relative z-10 mt-2 font-headline text-lg font-extrabold text-white tracking-tight"
              >
                Bạn có chắc muốn thoát không?
              </h2>
            </div>

            {/* Nội dung & 2 nút hành động */}
            <div className="p-6 flex flex-col gap-5 text-center">
              <p className="text-[13px] text-slate-600 leading-relaxed">
                {exitConfirmMode === 'setup' ? (
                  <>
                    Bạn đang ở câu{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {currentIndex + 1}/{questions.length}
                    </strong>
                    . Nếu thoát bây giờ, tiến độ bài đang làm sẽ không được lưu và quay về màn hình thiết lập.
                  </>
                ) : phase === 'active' ? (
                  <>
                    Bạn đang ở câu{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {currentIndex + 1}/{questions.length}
                    </strong>
                    . Nếu thoát bây giờ, tiến độ bài đang làm sẽ không được lưu và bạn sẽ rời khỏi chế độ bài kiểm tra.
                  </>
                ) : (
                  'Bạn có chắc muốn rời khỏi chế độ bài kiểm tra và quay lại danh sách từ vựng không?'
                )}
              </p>

              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setExitConfirmMode(null)}
                  className="flex-1 h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  {phase === 'active' ? 'Tiếp tục làm bài' : 'Ở lại'}
                </button>
                <button
                  type="button"
                  onClick={exitConfirmMode === 'setup' ? handleReturnToSetup : handleFinishAndExit}
                  className="flex-1 h-11 px-4 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors cursor-pointer active:scale-[0.98]"
                >
                  Chắc chắn thoát
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      {stageContent}
      {typeof document !== 'undefined' ? createPortal(overlayPortals, document.body) : overlayPortals}
    </>
  );
}
