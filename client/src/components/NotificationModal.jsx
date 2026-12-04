import React, { useEffect } from 'react';

/**
 * NotificationModal: Hộp thoại thông báo & xác nhận trung tâm dùng chung toàn ứng dụng.
 */
export default function NotificationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  type = 'danger',
  confirmText,
  cancelText = 'Hủy bỏ',
  isAlertOnly = false,
  isLoading = false,
  zIndex = 'z-[70]',
}) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter' && !isLoading) {
        e.stopPropagation();
        if (isAlertOnly) {
          onClose();
        } else if (onConfirm) {
          onConfirm();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onConfirm, isAlertOnly, isLoading]);

  if (!isOpen) return null;

  const config = {
    danger: {
      defaultTitle: 'Xác nhận xóa',
      defaultConfirmText: 'Xác nhận xóa',
      icon: 'delete_outline',
      iconContainerClass: 'bg-rose-50 text-crimson-primary border-rose-200/70',
      confirmBtnClass:
        'bg-crimson-primary hover:bg-crimson-dark text-white shadow-xs focus:ring-crimson-primary/20',
    },
    warning: {
      defaultTitle: 'Cảnh báo',
      defaultConfirmText: 'Tiếp tục',
      icon: 'warning_amber',
      iconContainerClass: 'bg-amber-50 text-amber-600 border-amber-200/70',
      confirmBtnClass:
        'bg-amber-600 hover:bg-amber-700 text-white shadow-xs focus:ring-amber-500/20',
    },
    success: {
      defaultTitle: 'Thành công',
      defaultConfirmText: 'Đã hiểu',
      icon: 'check_circle',
      iconContainerClass: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
      confirmBtnClass:
        'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs focus:ring-emerald-500/20',
    },
    info: {
      defaultTitle: 'Thông báo',
      defaultConfirmText: 'Đã hiểu',
      icon: 'info',
      iconContainerClass: 'bg-blue-50 text-blue-600 border-blue-200/70',
      confirmBtnClass:
        'bg-blue-600 hover:bg-blue-700 text-white shadow-xs focus:ring-blue-500/20',
    },
  }[type] || {
    defaultTitle: 'Thông báo',
    defaultConfirmText: 'Xác nhận',
    icon: 'notifications',
    iconContainerClass: 'bg-slate-50 text-slate-700 border-slate-200',
    confirmBtnClass: 'bg-slate-900 hover:bg-slate-800 text-white',
  };

  const finalTitle = title || config.defaultTitle;
  const finalConfirmText = confirmText || (isAlertOnly ? 'Đã hiểu' : config.defaultConfirmText);

  const handleConfirm = () => {
    if (isLoading) return;
    if (isAlertOnly) {
      onClose();
    } else if (onConfirm) {
      onConfirm();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndex || 'z-[70]'} flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-in fade-in duration-150 max-sm:p-2`} /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[440px] bg-white rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Nút đóng góc phải */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          title="Đóng (ESC)"
          aria-label="Đóng"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>

        {/* Header & Body căn trái rõ ràng, dễ quét mắt */}
        <div className="p-6 pb-5 flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${config.iconContainerClass}`}
          >
            <span className="material-symbols-outlined text-[22px]">{config.icon}</span>
          </div>

          <div className="flex-1 min-w-0 pr-6">
            <h3 className="font-headline text-[17px] font-extrabold text-slate-900 tracking-tight leading-snug">
              {finalTitle}
            </h3>

            <div className="mt-1.5 text-[13px] text-slate-600 leading-relaxed">
              {message}
            </div>
          </div>
        </div>

        {/* Footer tách biệt nhẹ nhàng, nút hành động căn phải chuẩn mực */}
        <div className="px-6 py-4 bg-slate-50/90 border-t border-slate-100 flex items-center justify-end gap-2.5">
          {!isAlertOnly && (
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="h-10 px-4 rounded-xl bg-white text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/90 transition-colors cursor-pointer disabled:opacity-50"
            >
              {cancelText}
            </button>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className={`h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-[0.98] focus:ring-4 outline-none disabled:opacity-50 ${config.confirmBtnClass}`}
          >
            {isLoading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <span>{finalConfirmText}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
