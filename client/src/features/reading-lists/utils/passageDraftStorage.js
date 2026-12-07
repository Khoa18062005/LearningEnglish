/**
 * Lưu trữ tạm thời bản nháp soạn thảo / chỉnh sửa bài đọc vào localStorage.
 * Giúp không mất dữ liệu đang nhập khi lỡ nhấn F5, tải lại trang hoặc mất kết nối mạng.
 */

const PASSAGE_DRAFT_PREFIX = 'lexiconvocab_passage_draft_v1';
const MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000; // Giữ bản nháp tối đa 7 ngày

const getCurrentUserScope = () => {
  if (typeof window === 'undefined') return 'guest';
  try {
    const raw = localStorage.getItem('current_user');
    if (!raw) return 'guest';
    const user = JSON.parse(raw);
    const id = user?.id || user?._id || user?.email;
    return id ? String(id).trim().toLowerCase() : 'guest';
  } catch {
    return 'guest';
  }
};

const getStorageKey = (readingListId) => {
  if (!readingListId) return null;
  return `${PASSAGE_DRAFT_PREFIX}:${getCurrentUserScope()}:${String(readingListId)}`;
};

export function loadPassageDraft(readingListId) {
  if (typeof window === 'undefined' || !readingListId) return null;
  const key = getStorageKey(readingListId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      localStorage.removeItem(key);
      return null;
    }
    const savedAt = Number(parsed.savedAt || 0);
    if (!savedAt || Date.now() - savedAt > MAX_DRAFT_AGE_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return null;
  }
}

export function savePassageDraft(readingListId, draft) {
  if (typeof window === 'undefined' || !readingListId || !draft) return false;
  const key = getStorageKey(readingListId);
  if (!key) return false;
  try {
    const payload = {
      isCreating: Boolean(draft.isCreating),
      passageId: draft.passageId || null,
      passageIndex: Number.isInteger(draft.passageIndex) ? draft.passageIndex : 0,
      title: typeof draft.title === 'string' ? draft.title : '',
      content: typeof draft.content === 'string' ? draft.content : '',
      wordCount: Number.isFinite(draft.wordCount) ? draft.wordCount : 0,
      mode: draft.mode === 'image' ? 'image' : 'text',
      images: Array.isArray(draft.images) ? draft.images : [],
      examCategory: typeof draft.examCategory === 'string' ? draft.examCategory : '',
      topics: Array.isArray(draft.topics) ? draft.topics : [],
      savedAt: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPassageDraft(readingListId) {
  if (typeof window === 'undefined' || !readingListId) return;
  const key = getStorageKey(readingListId);
  if (!key) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function formatDraftTime(timestamp) {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
