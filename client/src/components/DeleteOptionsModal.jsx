import { useEffect, useState } from 'react';

/**
 * DeleteOptionsModal: hộp thoại xác nhận xóa có nhiều lựa chọn (xóa thư mục / danh sách / từ vựng).
 * Component được mount lại mỗi lần mở (truyền `key` khác nhau từ component cha),
 * nên lựa chọn luôn bắt đầu từ `defaultValue`.
 *
 * Props:
 * - isOpen: boolean
 * - title: string
 * - summary: string | ReactNode (mô tả ngắn đối tượng sắp xóa)
 * - options: [{ value, label, description, confirmText, danger }]
 * - defaultValue: giá trị lựa chọn mặc định
 * - isLoading: boolean (đang gọi API)
 * - onConfirm: (value) => void
 * - onClose: () => void
 */
export default function DeleteOptionsModal({
  isOpen,
  title,
  summary,
  options = [],
  defaultValue,
  isLoading = false,
  onConfirm,
  onClose,
}) {
  const [selected, setSelected] = useState(defaultValue ?? options[0]?.value);
  const selectedOption = options.find((o) => o.value === selected);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading) {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter' && !isLoading && selected) {
        e.stopPropagation();
        onConfirm(selected);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, selected, onClose, onConfirm]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-options-title"
      /* [MOBILE] modal: lề nhỏ hơn trên màn hình điện thoại */
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-in fade-in duration-150 max-sm:p-2"
      onClick={() => !isLoading && onClose()}
    >
      <div
        className="relative w-full max-w-[460px] bg-white rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header căn trái đồng bộ với modal hệ thống */}
        <div className="px-6 py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-3 max-sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[22px] text-crimson-primary shrink-0">
              delete_outline
            </span>
            <h3
              id="delete-options-title"
              className="font-headline text-[17px] font-bold text-slate-900 tracking-tight truncate"
            >
              {title}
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
              aria-label="Đóng"
              title="Đóng (ESC)"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 bg-white max-sm:px-4">
          {summary && (
            <div className="text-xs text-slate-600 leading-relaxed mb-3.5">
              {summary}
            </div>
          )}

          <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="delete-options-title">
            {options.map((option) => {
              const active = option.value === selected;
              const isDangerActive = active && option.danger;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isLoading}
                  onClick={() => setSelected(option.value)}
                  className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    isDangerActive
                      ? 'border-crimson-primary bg-surface-crimson-subtle/40 ring-1 ring-crimson-primary/15'
                      : active
                      ? 'border-slate-900 bg-slate-50/90 ring-1 ring-slate-900/5'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      isDangerActive
                        ? 'border-crimson-primary'
                        : active
                        ? 'border-slate-900'
                        : 'border-slate-300'
                    }`}
                  >
                    {active && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          option.danger ? 'bg-crimson-primary' : 'bg-slate-900'
                        }`}
                      />
                    )}
                  </span>

                  <span className="flex flex-col min-w-0">
                    <span
                      className={`text-[13px] font-bold leading-snug ${
                        isDangerActive
                          ? 'text-crimson-dark'
                          : 'text-slate-900'
                      }`}
                    >
                      {option.label}
                    </span>
                    {option.description && (
                      <span className="text-xs text-slate-500 leading-relaxed mt-0.5">
                        {option.description}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedOption?.danger && (
            <div className="mt-3.5 flex items-center gap-1.5 text-xs font-medium text-crimson-dark">
              <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">
                warning
              </span>
              <span>Thao tác này không thể hoàn tác.</span>
            </div>
          )}
        </div>

        {/* Footer căn phải đồng bộ với NotificationModal */}
        <div className="px-6 py-3.5 bg-slate-50/90 border-t border-slate-100 flex items-center justify-end gap-2.5 max-sm:px-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="h-10 px-4 rounded-xl bg-white text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => selected && onConfirm(selected)}
            disabled={isLoading || !selected}
            className="h-10 px-5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer focus:ring-2 focus:ring-crimson-primary/20 outline-none bg-crimson-primary hover:bg-crimson-dark text-white shadow-xs disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <span className="material-symbols-outlined text-[16px] animate-spin">
                  progress_activity
                </span>
                <span>Đang xóa...</span>
              </>
            ) : (
              <span>{selectedOption?.confirmText || 'Xác nhận xóa'}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
