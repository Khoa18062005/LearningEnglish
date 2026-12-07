import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';

const VIEWPORT_SIZE = 280; // Khung cắt hình tròn hiển thị (px)
const OUTPUT_SIZE = 512; // Độ phân giải ảnh vuông xuất ra gửi lên CDN

/**
 * AvatarCropModal: Hộp thoại cho phép người dùng kéo vị trí và phóng to/thu nhỏ ảnh
 * trong khung tròn xem trước, xuất ra đúng vùng ảnh vuông 1:1 (WebP/JPEG) đã chọn.
 */
export default function AvatarCropModal({ isOpen, file, onCancel, onConfirm }) {
  const [imageUrl, setImageUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const dragStartRef = useRef({ pointerX: 0, pointerY: 0, offsetX: 0, offsetY: 0 });
  const imgRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !file) {
      setImageUrl('');
      setNaturalSize({ width: 0, height: 0 });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return undefined;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, file]);

  // Tính kích thước hiển thị cơ bản sao cho cạnh ngắn vừa khít khung cắt VIEWPORT_SIZE
  const baseScale =
    naturalSize.width > 0 && naturalSize.height > 0
      ? Math.max(VIEWPORT_SIZE / naturalSize.width, VIEWPORT_SIZE / naturalSize.height)
      : 1;

  const clampOffset = useCallback(
    (nextX, nextY, nextZoom) => {
      if (!naturalSize.width || !naturalSize.height) return { x: 0, y: 0 };
      const dispW = naturalSize.width * baseScale * nextZoom;
      const dispH = naturalSize.height * baseScale * nextZoom;
      const maxX = Math.max(0, (dispW - VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (dispH - VIEWPORT_SIZE) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [naturalSize.width, naturalSize.height, baseScale]
  );

  // Giữ ảnh luôn phủ kín khung tròn khi đổi zoom
  const handleZoomChange = (nextZoomVal) => {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoomVal) || 1));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  // Đóng bằng phím ESC
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !isExporting) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isExporting, onCancel]);

  const handlePointerDown = (e) => {
    if (!naturalSize.width) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(clampOffset(dragStartRef.current.offsetX + dx, dragStartRef.current.offsetY + dy, zoom));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + step);
  };

  const handleApplyCrop = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize.width || !naturalSize.height) return;

    setIsExporting(true);
    try {
      const totalScale = baseScale * zoom;
      const dispW = naturalSize.width * totalScale;
      const dispH = naturalSize.height * totalScale;

      // Tọa độ góc trên-trái của ảnh trong khung VIEWPORT_SIZE
      const imgLeft = (VIEWPORT_SIZE - dispW) / 2 + offset.x;
      const imgTop = (VIEWPORT_SIZE - dispH) / 2 + offset.y;

      // Quy đổi ngược vùng [0..VIEWPORT_SIZE] về tọa độ pixel thật trên ảnh gốc
      const srcX = Math.max(0, -imgLeft / totalScale);
      const srcY = Math.max(0, -imgTop / totalScale);
      const srcSize = Math.min(
        naturalSize.width - srcX,
        naturalSize.height - srcY,
        VIEWPORT_SIZE / totalScale
      );

      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const toBlob = (mime, quality) =>
        new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));

      let blob = await toBlob('image/webp', 0.9);
      let mime = 'image/webp';
      let ext = 'webp';
      if (!blob || blob.type !== 'image/webp') {
        blob = await toBlob('image/jpeg', 0.9);
        mime = 'image/jpeg';
        ext = 'jpg';
      }

      if (!blob) {
        setIsExporting(false);
        return;
      }

      const baseName = (file?.name || 'avatar').replace(/\.[^.]+$/, '');
      const croppedFile = new File([blob], `${baseName}.${ext}`, {
        type: mime,
        lastModified: Date.now(),
      });
      const previewUrl = canvas.toDataURL(mime, 0.9);

      onConfirm?.(croppedFile, previewUrl);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || !file) return null;

  const dispW = naturalSize.width * baseScale * zoom;
  const dispH = naturalSize.height * baseScale * zoom;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) onCancel?.();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-headline font-bold text-base text-slate-900">
              Căn chỉnh ảnh đại diện
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kéo ảnh và phóng to để chọn đúng vùng hiển thị
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[19px]">close</span>
          </button>
        </div>

        {/* Khung cắt tương tác */}
        <div className="p-6 flex flex-col items-center gap-5 bg-slate-50/70">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
            className={`relative rounded-2xl overflow-hidden bg-slate-900 select-none touch-none shadow-inner ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Xem trước ảnh cắt"
                draggable={false}
                onLoad={(e) => {
                  setNaturalSize({
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight,
                  });
                }}
                style={{
                  width: dispW || '100%',
                  height: dispH || '100%',
                  left: naturalSize.width ? (VIEWPORT_SIZE - dispW) / 2 + offset.x : 0,
                  top: naturalSize.height ? (VIEWPORT_SIZE - dispH) / 2 + offset.y : 0,
                }}
                className="absolute max-w-none pointer-events-none"
              />
            )}

            {/* Mặt nạ tối che phần bên ngoài hình tròn avatar */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/95"
              style={{ boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)' }}
            />
          </div>

          {/* Thanh trượt phóng to / thu nhỏ */}
          <div className="w-full max-w-[280px] flex items-center gap-3">
            <span className="material-symbols-outlined text-[18px] text-slate-400">zoom_out</span>
            <input
              type="range"
              min="1"
              max="3"
              step="0.02"
              value={zoom}
              onChange={(e) => handleZoomChange(e.target.value)}
              className="flex-1 accent-crimson-primary cursor-pointer"
              aria-label="Phóng to ảnh"
            />
            <span className="material-symbols-outlined text-[18px] text-slate-400">zoom_in</span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="text-[11px] font-semibold text-slate-500 hover:text-crimson-primary transition-colors cursor-pointer shrink-0"
              title="Đặt lại vị trí ban đầu"
            >
              Đặt lại
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={isExporting || !naturalSize.width}
            className="px-4 py-2 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/35 border-t-white rounded-full animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px]">check</span>
                <span>Áp dụng</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
