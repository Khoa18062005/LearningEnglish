import { useEffect } from 'react';

/**
 * Popup thông báo lỗi ở góc trên bên trái màn hình, tự ẩn sau `duration` ms.
 * Hiển thị khi `message` khác rỗng; `onClose` được gọi khi bấm đóng hoặc hết thời gian.
 */
export default function ErrorPopup({ message, onClose, title = 'Thao tác thất bại', duration = 6000 }) {
  useEffect(() => {
    if (!message || !duration) return undefined;
    const timer = setTimeout(() => onClose?.(), duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-5 left-5 z-[9999] flex items-center gap-3 w-[calc(100vw-2.5rem)] max-w-sm px-3.5 py-3 rounded-xl bg-white border border-slate-200 shadow-[0_8px_24px_rgba(15,23,42,0.12)] animate-in slide-in-from-left-3 fade-in duration-300"
    >
      <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center shrink-0">
        <span className="material-symbols-outlined text-[18px] text-white">priority_high</span>
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <span className="font-bold text-xs text-slate-900 leading-snug">{title}</span>
        <span className="text-[12px] text-slate-600 leading-relaxed mt-0.5 break-words">{message}</span>
      </div>
      <button
        type="button"
        onClick={() => onClose?.()}
        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        title="Đóng thông báo"
      >
        <span className="material-symbols-outlined text-[16px]">close</span>
      </button>
    </div>
  );
}
