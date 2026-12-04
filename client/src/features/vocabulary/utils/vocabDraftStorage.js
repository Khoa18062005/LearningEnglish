/**
 * Lưu trữ tạm thời bản nháp form Thêm / Sửa từ vựng vào localStorage.
 * Giúp không mất dữ liệu đang nhập khi lỡ F5, tải lại trang hoặc mất kết nối mạng.
 */

const DRAFT_STORAGE_PREFIX = 'lexiconvocab_vocab_form_draft_v1';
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

const getStorageKey = () => `${DRAFT_STORAGE_PREFIX}:${getCurrentUserScope()}`;

const hasNonEmptyText = (value) => typeof value === 'string' && value.trim().length > 0;

/**
 * Kiểm tra xem bản nháp có thực sự chứa nội dung người dùng đã nhập hay không.
 */
export function hasMeaningfulDraftData(data) {
  if (!data || typeof data !== 'object') return false;

  if (
    hasNonEmptyText(data.word) ||
    hasNonEmptyText(data.phonetic) ||
    hasNonEmptyText(data.imageUrl) ||
    hasNonEmptyText(data.selectedRootWord) ||
    hasNonEmptyText(data.wordFamilySearchInput) ||
    hasNonEmptyText(data.synonyms) ||
    hasNonEmptyText(data.anchorWord) ||
    hasNonEmptyText(data.collocationNote) ||
    hasNonEmptyText(data.customKeywordInput)
  ) {
    return true;
  }

  if (Array.isArray(data.collocationKeywords) && data.collocationKeywords.length > 0) {
    return true;
  }

  if (Array.isArray(data.meanings)) {
    const hasMeaningContent = data.meanings.some((m) => {
      if (typeof m === 'string') return hasNonEmptyText(m);
      if (!m || typeof m !== 'object') return false;
      return (
        hasNonEmptyText(m.text) ||
        hasNonEmptyText(m.example) ||
        hasNonEmptyText(m.note) ||
        hasNonEmptyText(m.synonyms) ||
        hasNonEmptyText(m.closeMeanings) ||
        (Array.isArray(m.exampleList) && m.exampleList.some(hasNonEmptyText)) ||
        (Array.isArray(m.noteList) && m.noteList.some(hasNonEmptyText))
      );
    });
    if (hasMeaningContent) return true;
  }

  if (data.tagInputValues && typeof data.tagInputValues === 'object') {
    if (Object.values(data.tagInputValues).some(hasNonEmptyText)) return true;
  }

  if (
    Array.isArray(data.patterns) &&
    data.patterns.some(
      (p) =>
        p &&
        (hasNonEmptyText(p.pattern) ||
          hasNonEmptyText(p.meaning) ||
          hasNonEmptyText(p.example) ||
          hasNonEmptyText(p.note))
    )
  ) {
    return true;
  }

  if (
    Array.isArray(data.collocations) &&
    data.collocations.some(
      (c) =>
        c &&
        !c.linkedVocabId &&
        (hasNonEmptyText(c.collocation) ||
          hasNonEmptyText(c.meaning) ||
          hasNonEmptyText(c.example) ||
          hasNonEmptyText(c.note))
    )
  ) {
    return true;
  }

  if (
    Array.isArray(data.phrasalVerbs) &&
    data.phrasalVerbs.some(
      (pv) =>
        pv &&
        (hasNonEmptyText(pv.phrase) ||
          hasNonEmptyText(pv.meaning) ||
          hasNonEmptyText(pv.example) ||
          hasNonEmptyText(pv.note))
    )
  ) {
    return true;
  }

  return false;
}

export function loadVocabDraft() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.data) {
      clearVocabDraft();
      return null;
    }
    if (parsed.updatedAt && Date.now() - parsed.updatedAt > MAX_DRAFT_AGE_MS) {
      clearVocabDraft();
      return null;
    }
    if (!hasMeaningfulDraftData(parsed.data)) {
      clearVocabDraft();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveVocabDraft({ mode = 'create', editId = null, editWord = '', wasOpen = true, data }) {
  if (typeof window === 'undefined') return false;
  try {
    if (!hasMeaningfulDraftData(data)) {
      clearVocabDraft();
      return false;
    }
    const payload = {
      version: 1,
      mode: mode === 'edit' && editId ? 'edit' : 'create',
      editId: editId != null ? String(editId) : null,
      editWord: editWord || '',
      wasOpen: Boolean(wasOpen),
      updatedAt: Date.now(),
      data,
    };
    localStorage.setItem(getStorageKey(), JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('Không thể lưu bản nháp từ vựng:', err);
    return false;
  }
}

export function markVocabDraftOpenState(wasOpen) {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadVocabDraft();
    if (!existing) return;
    localStorage.setItem(
      getStorageKey(),
      JSON.stringify({
        ...existing,
        wasOpen: Boolean(wasOpen),
      })
    );
  } catch (err) {
    console.warn('Không thể cập nhật trạng thái bản nháp:', err);
  }
}

export function clearVocabDraft() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(getStorageKey());
  } catch (err) {
    console.warn('Không thể cập nhật trạng thái bản nháp:', err);
  }
}

export function formatDraftTime(timestamp) {
  if (!timestamp) return '';
  try {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
