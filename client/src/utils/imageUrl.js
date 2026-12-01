/**
 * Chuyển link ảnh người dùng dán vào thành link hiển thị được trong thẻ <img>.
 * - Google Drive (file/d/<id>/view, open?id=, uc?id=) → ảnh thumbnail công khai của Drive
 *   (file phải được chia sẻ "Bất kỳ ai có đường liên kết").
 * - Link kết quả Google Hình ảnh (google.com/imgres?imgurl=...) → lấy link ảnh gốc trong imgurl.
 * - Link ảnh trực tiếp khác giữ nguyên.
 * Chỉ nhận http(s); trả về '' nếu không hợp lệ.
 */
export function toDisplayImageUrl(rawUrl) {
  const url = (rawUrl || '').trim();
  if (!/^https?:\/\//i.test(url)) return '';

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }

  const host = parsed.hostname.toLowerCase();

  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const pathMatch = parsed.pathname.match(/\/file\/d\/([\w-]{10,})/);
    const id = pathMatch?.[1] || parsed.searchParams.get('id');
    if (id) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1000`;
  }

  if (/(^|\.)google\.[a-z.]+$/.test(host) && parsed.pathname === '/imgres') {
    const imgUrl = parsed.searchParams.get('imgurl');
    if (imgUrl && /^https?:\/\//i.test(imgUrl)) return imgUrl;
  }

  return url;
}
