/**
 * Nén và thu gọn ảnh đại diện ngay trên trình duyệt bằng Canvas trước khi gửi lên server/CDN.
 * - Cho phép người dùng chọn ảnh gốc tới 20MB (kể cả ảnh chụp điện thoại độ phân giải cao).
 * - Giữ nguyên tỷ lệ, thu gọn cạnh dài nhất về tối đa 1024px và nén WebP/JPEG (~100–300KB).
 * - Giữ nguyên ảnh GIF động nếu <= 10MB để không làm mất hiệu ứng động.
 */
export async function compressAvatarImage(file, { maxDimension = 1024, quality = 0.86 } = {}) {
  if (!file) return file;

  // Giữ nguyên GIF động nếu nằm trong giới hạn 10MB của Cloudinary
  if (file.type === 'image/gif' && file.size <= 10 * 1024 * 1024) {
    return file;
  }

  let bitmap = null;
  let imgEl = null;
  let objectUrl = null;

  try {
    let width = 0;
    let height = 0;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
    } else {
      objectUrl = URL.createObjectURL(file);
      imgEl = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = objectUrl;
      });
      width = imgEl.naturalWidth || imgEl.width;
      height = imgEl.naturalHeight || imgEl.height;
    }

    if (!width || !height) return file;

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap || imgEl, 0, 0, targetW, targetH);

    const toBlob = (mime, q) =>
      new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, q));

    let blob = await toBlob('image/webp', quality);
    let outputType = 'image/webp';
    let ext = 'webp';

    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob('image/jpeg', quality);
      outputType = 'image/jpeg';
      ext = 'jpg';
    }

    if (!blob) return file;

    // Nếu ảnh gốc đã nhỏ hơn bản nén và nhỏ hơn 1MB thì giữ nguyên file gốc
    if (blob.size >= file.size && file.size <= 1024 * 1024 && scale === 1) {
      return file;
    }

    const baseName = (file.name || 'avatar').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.${ext}`, {
      type: outputType,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
