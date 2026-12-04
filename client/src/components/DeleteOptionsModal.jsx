import { useEffect, useState } from 'react';

/**
 * DeleteOptionsModal: hộp thoại xác nhận xóa có nhiều lựa chọn (xóa thư mục / danh sách).
 * Component được mount lại mỗi lần mở (truyền `key` khác nhau từ component cha),
 * nên lựa chọn luôn bắt đầu từ `defaultValue`.
 *
 * Props:
 * - isOpen: boolean
 * - title: string
 * - summary: string | ReactNode (mô tả ngắn đối tượng sắp xóa)
 * - options: [{ value, label, description, danger }]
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
      /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 max-sm:p-2"
      onClick={() => !isLoading && onClose()}
    >
      <div
        className="relative w-full max-w-[480px] bg-white rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.25)] border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-crimson-dark via-crimson-primary to-rose-400 shrink-0" />

        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
          title="Đóng (ESC)"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>

        <div className="p-6 pt-5">
          <div className="flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-2xl border flex items-center justify-center mb-3.5 shadow-xs bg-rose-50 text-crimson-primary border-rose-200/60">
              <span className="material-symbols-outlined text-[26px]">delete_forever</span>
            </div>
            <h3 className="font-headline text-lg font-bold text-text-high-contrast tracking-tight">{title}</h3>
            {summary && (
              <div className="text-xs sm:text-[13px] text-text-muted mt-2 leading-relaxed px-2">{summary}</div>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2" role="radiogroup">
            {options.map((option) => {
              const active = option.value === selected;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isLoading}
                  onClick={() => setSelected(option.value)}
                  className={`w-full text-left flex items-start gap-3 px-3.5 py-3 rounded-xl border transition-colors disabled:opacity-60 ${
                    active
                      ? option.danger
                        ? 'border-crimson-primary bg-rose-50/70'
                        : 'border-slate-400 bg-slate-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      active ? (option.danger ? 'border-crimson-primary' : 'border-slate-700') : 'border-slate-300'
                    }`}
                  >
                    {active && (
                      <span
                        className={`w-2 h-2 rounded-full ${option.danger ? 'bg-crimson-primary' : 'bg-slate-700'}`}
                      />
                    )}
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span
                      className={`text-[13px] font-bold ${
                        option.danger ? 'text-crimson-primary' : 'text-text-high-contrast'
                      }`}
                    >
                      {option.label}
                    </span>
                    {option.description && (
                      <span className="text-[11.5px] text-text-muted leading-snug mt-0.5">{option.description}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedOption?.danger && (
            <p className="mt-3 text-[11.5px] font-semibold text-crimson-primary text-center">
              Thao tác này không thể hoàn tác.
            </p>
          )}
        </div>

        <div className="px-6 pb-5 pt-1 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold text-text-muted hover:text-text-high-contrast hover:bg-slate-100 border border-slate-200/80 transition-colors disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={() => selected && onConfirm(selected)}
            disabled={isLoading || !selected}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all focus:ring-4 outline-none disabled:opacity-50 bg-crimson-primary hover:bg-crimson-dark text-white shadow-xs focus:ring-crimson-primary/20"
          >
            {isLoading ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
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
