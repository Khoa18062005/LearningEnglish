/**
 * Tiện ích nhận diện & chuyển đổi bài đọc dạng hình ảnh (TOEIC vé, hóa đơn, ảnh chụp màn hình)
 * được lưu chuẩn bằng thẻ <img src="https://..."> bên trong passage.content.
 */

const escapeAttr = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Trích xuất toàn bộ link ảnh http(s) trong HTML bài đọc */
export function extractPassageImages(html) {
  if (!html || typeof html !== 'string') return [];
  const urls = [];
  const regex = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const src = (match[1] || '').trim();
    if (/^https?:\/\//i.test(src)) {
      urls.push(src);
    }
  }
  return urls;
}

/** Kiểm tra bài đọc chỉ gồm hình ảnh (không có nội dung văn bản) */
export function isImageOnlyPassage(html) {
  const images = extractPassageImages(html);
  if (images.length === 0) return false;
  const plainText = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plainText.length === 0;
}

/** Kiểm tra bài đọc hoàn toàn trống (không có chữ và không có hình ảnh) */
export function isEmptyPassageContent(html) {
  if (!html || typeof html !== 'string') return true;
  if (extractPassageImages(html).length > 0) return false;
  const plainText = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plainText.length === 0;
}

/** Tạo HTML chuẩn (tương thích HtmlSanitizer Jsoup) từ danh sách URL ảnh */
export function buildImagePassageHtml(urls = []) {
  const clean = (urls || []).map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u));
  if (clean.length === 0) return '';
  return clean
    .map((url, idx) => `<p><img src="${escapeAttr(url)}" alt="Ảnh bài đọc ${idx + 1}" /></p>`)
    .join('');
}
