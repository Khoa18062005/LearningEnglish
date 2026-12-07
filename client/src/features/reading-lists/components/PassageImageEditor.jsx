import React, { useState, useEffect, useRef, useCallback } from 'react';
import { mediaApi } from '../../../api/mediaApi';
import { compressAvatarImage } from '../../../utils/imageCompress';

/**
 * PassageImageEditor: Trình soạn thảo bài đọc dạng hình ảnh (hỗ trợ dán Ctrl+V/Cmd+V ảnh chụp màn hình,
 * kéo thả nhiều ảnh, tự nén WebP tối đa 1600px rồi tải lên Cloudinary CDN).
 */
export default function PassageImageEditor({
  images = [],
  onChange,
  onUploadingChange,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);
  const imagesRef = useRef(images);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    onUploadingChange?.(uploadingCount > 0);
  }, [uploadingCount, onUploadingChange]);

  const handleFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
      if (files.length === 0) {
        setErrorMsg('Vui lòng chọn hoặc dán tệp hình ảnh (JPG, PNG, WebP, GIF).');
        return;
      }

      setErrorMsg('');
      setUploadingCount((c) => c + files.length);

      const addedUrls = [];
      for (const file of files) {
        try {
          if (file.size > 20 * 1024 * 1024) {
            setErrorMsg(`Ảnh "${file.name}" vượt quá 20MB.`);
            continue;
          }
          // Nén sang WebP tối đa 1600px để chữ trong vé/hóa đơn TOEIC vẫn sắc nét mà dung lượng nhẹ (~150-250KB)
          const compressed = await compressAvatarImage(file, { maxDimension: 1600, quality: 0.86 });
          const res = await mediaApi.uploadPassageImage(compressed);
          const url = res?.url || res?.data?.url;
          if (url) {
            addedUrls.push(url);
          } else {
            setErrorMsg('Máy chủ không trả về đường dẫn ảnh hợp lệ.');
          }
        } catch (err) {
          console.error('Lỗi upload ảnh bài đọc:', err);
          setErrorMsg(
            err?.response?.data?.message ||
              err?.message ||
              'Không thể tải ảnh lên CDN. Vui lòng thử lại.'
          );
        } finally {
          setUploadingCount((c) => Math.max(0, c - 1));
        }
      }

      if (addedUrls.length > 0) {
        onChange?.([...imagesRef.current, ...addedUrls]);
      }
    },
    [onChange]
  );

  // Cho phép dán trực tiếp ảnh chụp màn hình (Cmd+V / Ctrl+V) khi đang mở chế độ Hình ảnh
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFiles]);

  const handleMove = (index, delta) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    onChange?.(copy);
  };

  const handleRemove = (index) => {
    onChange?.(images.filter((_, i) => i !== index));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Vùng kéo thả / dán / chọn ảnh */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer?.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-all cursor-pointer select-none flex flex-col items-center justify-center gap-2 ${
          isDragging
            ? 'border-crimson-primary bg-surface-crimson-subtle/50'
            : 'border-slate-200 hover:border-crimson-primary/60 bg-slate-50/70 hover:bg-slate-50'
        }`}
      >
        <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-crimson-primary">
          {uploadingCount > 0 ? (
            <span className="material-symbols-outlined text-[22px] animate-spin">progress_activity</span>
          ) : (
            <span className="material-symbols-outlined text-[24px]">add_photo_alternate</span>
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs sm:text-sm font-bold text-slate-800">
            {uploadingCount > 0
              ? `Đang nén & tải lên ${uploadingCount} ảnh...`
              : 'Chọn ảnh, kéo thả hoặc dán ảnh chụp màn hình (Ctrl+V / ⌘V)'}
          </span>
          <span className="text-[11px] text-slate-500">
            Hỗ trợ nhiều ảnh (vé tàu xe, hóa đơn, email, bài đọc kép TOEIC) • Tự động nén WebP siêu nhẹ
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-crimson-primary flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Danh sách ảnh đã tải lên */}
      {images.length > 0 && (
        <div className="flex flex-col gap-3">
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs"
            >
              <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-crimson-primary/10 text-crimson-primary flex items-center justify-center text-[10.5px] font-extrabold">
                    {idx + 1}
                  </span>
                  <span>Ảnh bài đọc {idx + 1}</span>
                </span>
                <div className="flex items-center gap-1">
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        title="Di chuyển lên"
                        className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === images.length - 1}
                        title="Di chuyển xuống"
                        className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="Xóa ảnh này"
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-red-50 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">delete</span>
                  </button>
                </div>
              </div>
              <div className="p-3 bg-slate-50/40 flex justify-center">
                <img
                  src={url}
                  alt={`Ảnh bài đọc ${idx + 1}`}
                  className="max-w-full max-h-[520px] object-contain rounded-xl border border-slate-200/70 bg-white"
                  loading="lazy"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
