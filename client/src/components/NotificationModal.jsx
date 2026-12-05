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
  cancelText = 'Hủy',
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
      iconClass: 'text-crimson-primary',
      confirmBtnClass:
        'bg-crimson-primary hover:bg-crimson-dark text-white shadow-xs focus:ring-crimson-primary/20',
    },
    warning: {
      defaultTitle: 'Cảnh báo',
      defaultConfirmText: 'Tiếp tục',
      icon: 'warning_amber',
      iconClass: 'text-amber-600',
      confirmBtnClass:
        'bg-amber-600 hover:bg-amber-700 text-white shadow-xs focus:ring-amber-500/20',
    },
    success: {
      defaultTitle: 'Thành công',
      defaultConfirmText: 'Đã hiểu',
      icon: 'check_circle',
      iconClass: 'text-emerald-600',
      confirmBtnClass:
        'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs focus:ring-emerald-500/20',
    },
    info: {
      defaultTitle: 'Thông báo',
      defaultConfirmText: 'Đã hiểu',
      icon: 'info',
      iconClass: 'text-blue-600',
      confirmBtnClass:
        'bg-blue-600 hover:bg-blue-700 text-white shadow-xs focus:ring-blue-500/20',
    },
  }[type] || {
    defaultTitle: 'Thông báo',
    defaultConfirmText: 'Xác nhận',
    icon: 'notifications',
    iconClass: 'text-slate-700',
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
      aria-labelledby="notification-modal-title"
      className={`fixed inset-0 ${zIndex || 'z-[70]'} flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-in fade-in duration-150 max-sm:p-2`} /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-[440px] bg-white rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header căn trái đồng bộ với DeleteOptionsModal */}
        <div className="px-6 py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-3 max-sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`material-symbols-outlined text-[22px] shrink-0 ${config.iconClass}`}>
              {config.icon}
            </span>
            <h3
              id="notification-modal-title"
              className="font-headline text-[17px] font-bold text-slate-900 tracking-tight truncate"
            >
              {finalTitle}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              title="Đóng (ESC)"
              aria-label="Đóng"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 bg-white max-sm:px-4">
          <div className="text-[13px] text-slate-600 leading-relaxed">
            {message}
          </div>
        </div>

        {/* Footer tách biệt nhẹ nhàng, nút hành động căn phải chuẩn mực */}
        <div className="px-6 py-3.5 bg-slate-50/90 border-t border-slate-100 flex items-center justify-end gap-2.5 max-sm:px-4">
          {!isAlertOnly && (
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="h-10 px-4 rounded-xl bg-white text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {cancelText}
            </button>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className={`h-10 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer focus:ring-2 outline-none disabled:opacity-50 ${config.confirmBtnClass}`}
          >
            {isLoading ? (
              <>
                <span className="material-symbols-outlined text-[16px] animate-spin">
                  progress_activity
                </span>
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
