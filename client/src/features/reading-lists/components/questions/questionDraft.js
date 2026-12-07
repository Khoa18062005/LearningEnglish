// [READING] Bản nháp chế độ soạn: tải lại trang (F5) khi đang soạn vẫn quay lại đúng chỗ, không mất nội dung chưa lưu.
// Lưu ở sessionStorage theo bài đọc; xóa khi Lưu, Hủy hoặc đăng xuất.
export const DRAFT_STORAGE_PREFIX = 'reading_question_draft_';

export const loadQuestionDraft = (passageId) => {
  try {
    const raw = passageId ? sessionStorage.getItem(DRAFT_STORAGE_PREFIX + passageId) : null;
    const data = raw ? JSON.parse(raw) : null;
    return data && Array.isArray(data.groups) ? data : null;
  } catch {
    return null;
  }
};

export const saveQuestionDraft = (passageId, draft) => {
  try {
    sessionStorage.setItem(DRAFT_STORAGE_PREFIX + passageId, JSON.stringify(draft));
  } catch {
    /* hết dung lượng / bị chặn — bỏ qua */
  }
};

export const clearQuestionDraft = (passageId) => {
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_PREFIX + passageId);
  } catch {
    /* bỏ qua */
  }
};
