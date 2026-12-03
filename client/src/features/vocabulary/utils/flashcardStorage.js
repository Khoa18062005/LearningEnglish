export const FLASHCARD_STORAGE_KEY = 'lexiconvocab_active_flashcard_session_v1';

const isSafeStorageImageUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  // Tránh lưu ảnh base64 quá lớn vào localStorage gây tràn quota
  if (/^data:/i.test(trimmed) && trimmed.length > 16384) return '';
  return trimmed;
};

export const getFlashcardVocabKey = (vocab) => {
  if (!vocab) return '';
  if (vocab.id !== undefined && vocab.id !== null && String(vocab.id).trim() !== '') {
    return String(vocab.id);
  }
  return String(vocab.word || '').trim().toLowerCase();
};

export const compactVocabForFlashcardStorage = (vocab) => {
  if (!vocab || !vocab.word) return null;
  return {
    id: vocab.id ?? null,
    word: vocab.word,
    phonetic: vocab.phonetic || '',
    audioUrl: vocab.audioUrl || '',
    pos: vocab.pos || '',
    posLabel: vocab.posLabel || '',
    countability: vocab.countability || '',
    meaning: vocab.meaning || '',
    meanings: Array.isArray(vocab.meanings) ? vocab.meanings : undefined,
    meaningDetails: Array.isArray(vocab.meaningDetails) ? vocab.meaningDetails : undefined,
    meaningDetailsJson:
      typeof vocab.meaningDetailsJson === 'string' ? vocab.meaningDetailsJson : undefined,
    forms: Array.isArray(vocab.forms)
      ? vocab.forms.map((f) => ({
          pos: f?.pos || '',
          type: f?.type || '',
          countability: f?.countability || '',
          pattern: f?.pattern || '',
          collocation: f?.collocation || '',
          phrase: f?.phrase || '',
          meaning: f?.meaning || '',
          example: f?.example || '',
          note: f?.note || '',
          anchorWord: f?.anchorWord || '',
          keywords: f?.keywords || '',
        }))
      : [],
    imageUrl: isSafeStorageImageUrl(vocab.imageUrl),
    synonyms: vocab.synonyms,
    synonym: vocab.synonym,
    closeMeanings: vocab.closeMeanings,
    nearSynonyms: vocab.nearSynonyms,
    anchorWord: vocab.anchorWord || '',
    wordFamilyId: vocab.wordFamilyId ?? null,
  };
};

export const saveFlashcardSessionToStorage = (session) => {
  if (typeof window === 'undefined' || !session) return;
  try {
    const payload = {
      ...session,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Fallback nhẹ nếu bộ từ quá lớn vượt hạn mức localStorage: chỉ giữ danh sách ID + trạng thái thẻ
    try {
      const litePayload = {
        ...session,
        words: [],
        deck: [],
        savedAt: Date.now(),
      };
      window.localStorage.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify(litePayload));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }
};

export const loadFlashcardSessionFromStorage = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FLASHCARD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const hasWords = Array.isArray(parsed.words) && parsed.words.length > 0;
    const hasWordIds = Array.isArray(parsed.wordIds) && parsed.wordIds.length > 0;
    if (!hasWords && !hasWordIds) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const clearFlashcardSessionFromStorage = () => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FLASHCARD_STORAGE_KEY);
  } catch {
    // Bỏ qua lỗi quyền truy cập
  }
};
