import { useState, useRef, useEffect } from 'react';

const POS_DOT_COLORS = {
  all: 'bg-slate-900',
  n: 'bg-blue-600',
  v: 'bg-crimson-primary',
  adj: 'bg-emerald-600',
  adv: 'bg-violet-600',
  phrasal_verb: 'bg-teal-600',
  idiom: 'bg-amber-600',
  collocation: 'bg-indigo-600',
};

const POS_SHORT_LABELS = {
  all: 'Từ loại',
  n: 'Noun',
  v: 'Verb',
  adj: 'Adjective',
  adv: 'Adverb',
  phrasal_verb: 'Phrasal',
  idiom: 'Idioms',
  collocation: 'Collocation',
};

/**
 * [MOBILE] Dropdown lọc theo từ loại dành cho giao diện điện thoại (< 640px).
 * Đồng bộ phong cách với SortDropdown để đặt gọn bên phải thanh tìm kiếm trên cùng 1 hàng.
 */
export default function PosFilterDropdown({
  posOptions = [],
  selectedPos = 'all',
  onSelectPos,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  const currentOption = posOptions.find((opt) => opt.id === selectedPos) || posOptions[0];
  const isFiltered = Boolean(selectedPos && selectedPos !== 'all');
  const buttonLabel = POS_SHORT_LABELS[selectedPos] || currentOption?.label || 'Từ loại';

  return (
    <div className={`relative text-left shrink-0 ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        /* [MOBILE] Cố định chiều rộng w-[100px] để không nhảy kích thước khi đổi từ loại; căn giữa nội dung; đổi màu cả ô giống bản PC */
        className={`h-11 w-[100px] px-2 flex items-center justify-center gap-1 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all duration-150 cursor-pointer ${
          isFiltered && currentOption?.activeClass
            ? currentOption.activeClass
            : isOpen
            ? 'bg-white text-slate-900 border-crimson-primary/40 shadow-xs ring-2 ring-crimson-primary/10'
            : 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-slate-200/70 hover:text-slate-900 shadow-xs'
        }`}
        title={`Từ loại: ${currentOption?.label || 'Tất cả'}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-1 min-w-0">
          {!isFiltered && (
            <span className="material-symbols-outlined text-[15px] text-slate-500 shrink-0">
              filter_list
            </span>
          )}
          <span className="truncate">{buttonLabel}</span>
        </span>
        <span
          className={`material-symbols-outlined text-[15px] shrink-0 transition-transform duration-200 ${
            isFiltered
              ? 'text-white/85'
              : isOpen
              ? 'text-crimson-primary'
              : 'text-slate-400'
          } ${isOpen ? 'rotate-180' : ''}`}
        >
          expand_more
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 top-full mt-1.5 w-48 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 mb-1">
            <span className="material-symbols-outlined text-[14px]">filter_list</span>
            <span>Lọc theo từ loại</span>
          </div>
          <div className="flex flex-col max-h-[55dvh] overflow-y-auto">
            {posOptions.map((opt) => {
              const isSelected = selectedPos === opt.id;
              const optDot = POS_DOT_COLORS[opt.id] || 'bg-slate-500';
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    if (onSelectPos) onSelectPos(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-red-50 text-crimson-primary font-bold'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${optDot}`} />
                    <span className="truncate">{opt.label}</span>
                  </div>
                  {isSelected && (
                    <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">
                      check
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
