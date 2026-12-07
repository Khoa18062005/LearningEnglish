// [READING] Chuẩn hóa / định dạng mã chia sẻ bài đọc — cùng quy tắc với ShareCodeGenerator.java (zdocument/reading.md mục 14.4)
export const SHARE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const SHARE_CODE_LENGTH = 12;
export const SHARE_CODE_PREFIX = 'LXR';

/** Chỉ giữ chữ/số, viết hoa */
const compact = (raw) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Trả mã 12 ký tự đã chuẩn hóa, hoặc null nếu sai định dạng */
export const normalizeShareCode = (raw) => {
  let s = compact(raw);
  if (s.length === SHARE_CODE_LENGTH + SHARE_CODE_PREFIX.length && s.startsWith(SHARE_CODE_PREFIX)) {
    s = s.slice(SHARE_CODE_PREFIX.length);
  }
  if (s.length !== SHARE_CODE_LENGTH) return null;
  for (const c of s) {
    if (!SHARE_CODE_ALPHABET.includes(c)) return null;
  }
  return s;
};

/** 7K3M9QPD2HXA -> LXR-7K3M-9QPD-2HXA */
export const formatShareCode = (code) => {
  if (!code || code.length !== SHARE_CODE_LENGTH) return code || '';
  return `${SHARE_CODE_PREFIX}-${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
};

/**
 * Tìm mã trong một đoạn văn bất kỳ người dùng dán vào (ví dụ cả tin nhắn "Mã bài đọc: LXR-7K3M-9QPD-2HXA nhé").
 * Trả mã đã chuẩn hóa hoặc null.
 */
export const extractShareCode = (text) => {
  const direct = normalizeShareCode(text);
  if (direct) return direct;
  const match = String(text || '')
    .toUpperCase()
    .match(/LXR[\s-]*([A-Z0-9]{4})[\s-]*([A-Z0-9]{4})[\s-]*([A-Z0-9]{4})/);
  return match ? normalizeShareCode(match[1] + match[2] + match[3]) : null;
};

/** Định dạng dần khi người dùng gõ: thêm tiền tố và dấu gạch, tối đa 12 ký tự mã */
export const formatShareCodeInput = (raw) => {
  let s = compact(raw);
  if (s.startsWith(SHARE_CODE_PREFIX)) s = s.slice(SHARE_CODE_PREFIX.length);
  s = s.slice(0, SHARE_CODE_LENGTH);
  if (!s) return '';
  const parts = s.match(/.{1,4}/g) || [];
  return `${SHARE_CODE_PREFIX}-${parts.join('-')}`;
};
