import React, { useState, useRef, useEffect } from 'react';
import { isVocabStarred, isVocabBookmarked } from '../utils/userVocabPreferences';

export const SORT_OPTIONS = [
  { id: 'newest', label: 'Ngày thêm gần nhất', shortLabel: 'Gần nhất', icon: 'schedule', section: 'sort' },
  { id: 'oldest', label: 'Ngày thêm xa nhất', shortLabel: 'Xa nhất', icon: 'history', section: 'sort' },
  { id: 'az', label: 'Từ điển (A → Z)', shortLabel: 'A → Z', icon: 'sort_by_alpha', section: 'sort' },
  { id: 'za', label: 'Từ điển (Z → A)', shortLabel: 'Z → A', icon: 'sort_by_alpha', section: 'sort' },
  { id: 'starred', label: 'Đã đánh dấu sao', shortLabel: 'Đánh dấu sao', icon: 'star', section: 'folder', iconColor: 'text-amber-500' },
  { id: 'bookmarked', label: 'Đã lưu (Bookmark)', shortLabel: 'Đã lưu', icon: 'bookmark', section: 'folder', iconColor: 'text-crimson-primary' },
];

export function sortVocabularies(items, sortBy = 'newest') {
  if (!Array.isArray(items)) return [];
  const copied = [...items];

  switch (sortBy) {
    case 'starred':
      return copied
        .filter((v) => isVocabStarred(v))
        .sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : (a.id || 0);
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : (b.id || 0);
          return timeB - timeA;
        });
    case 'bookmarked':
      return copied
        .filter((v) => isVocabBookmarked(v))
        .sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : (a.id || 0);
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : (b.id || 0);
          return timeB - timeA;
        });
    case 'az':
      return copied.sort((a, b) =>
        (a.word || '').localeCompare(b.word || '', undefined, { sensitivity: 'base' })
      );
    case 'za':
      return copied.sort((a, b) =>
        (b.word || '').localeCompare(a.word || '', undefined, { sensitivity: 'base' })
      );
    case 'oldest':
      return copied.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : (a.id || 0);
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : (b.id || 0);
        return timeA - timeB;
      });
    case 'newest':
    default:
      return copied.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : (a.id || 0);
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : (b.id || 0);
        return timeB - timeA;
      });
  }
}

export default function SortDropdown({ sortBy = 'newest', onSortChange, className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const currentOption = SORT_OPTIONS.find((opt) => opt.id === sortBy) || SORT_OPTIONS[0];
  const isCustomSort = sortBy !== 'newest';

  const sortSectionOptions = SORT_OPTIONS.filter((opt) => opt.section === 'sort');
  const folderSectionOptions = SORT_OPTIONS.filter((opt) => opt.section === 'folder');

  return (
    <div className={`relative inline-block text-left shrink-0 ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        /* Cố định chiều rộng cả PC (sm:w-[190px]) lẫn mobile (max-sm:w-[120px]) để không bị co giật khi đổi bộ lọc */
        className={`h-11 px-3.5 sm:w-[190px] max-sm:w-[120px] max-sm:px-2 max-[360px]:w-auto flex items-center justify-between gap-1.5 max-sm:gap-1 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all duration-150 cursor-pointer ${
          isOpen || isCustomSort
            ? 'bg-white text-slate-900 border-slate-300 shadow-xs ring-2 ring-slate-900/5'
            : 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-slate-200/70 hover:text-slate-900 shadow-xs'
        }`}
        title={`Đang chọn: ${currentOption.label}`}
      >
        <span className="flex items-center gap-1.5 max-sm:gap-1 min-w-0">
          <span
            className={`material-symbols-outlined text-[18px] shrink-0 ${
              currentOption.id === 'starred'
                ? 'text-amber-500'
                : currentOption.id === 'bookmarked'
                ? 'text-crimson-primary'
                : 'text-crimson-primary'
            }`}
          >
            {currentOption.id === 'starred'
              ? 'star'
              : currentOption.id === 'bookmarked'
              ? 'bookmark'
              : 'swap_vert'}
          </span>
          <span className="hidden sm:inline">{currentOption.label}</span>
          {/* [MOBILE] tự cắt gọn bằng truncate trong khung cố định, ẩn chữ ở màn rất hẹp (<360px) */}
          <span className="sm:hidden truncate max-[360px]:hidden">{currentOption.shortLabel}</span>
        </span>
        <span
          className={`material-symbols-outlined text-[16px] shrink-0 transition-transform duration-200 text-slate-400 ${
            isOpen ? 'rotate-180 text-slate-700' : ''
          }`}
        >
          expand_more
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 w-56 max-sm:w-[min(14rem,calc(100vw-2rem))] bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100 divide-y divide-slate-100">
          
          {/* Section 1: Sắp xếp từ vựng theo */}
          <div className="pb-1">
            <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">sort</span>
              <span>Sắp xếp từ vựng theo</span>
            </div>
            <div className="flex flex-col">
              {sortSectionOptions.map((opt) => {
                const isSelected = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (onSortChange) onSortChange(opt.id);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`material-symbols-outlined text-[17px] ${
                          isSelected ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {opt.icon}
                      </span>
                      <span>{opt.label}</span>
                    </div>
                    {isSelected && (
                      <span className="material-symbols-outlined text-[16px] text-slate-900">
                        check
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Thư mục đặc biệt (Đánh dấu sao / Lưu) */}
          <div className="pt-1">
            <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">folder_special</span>
              <span>Thư mục đánh dấu &amp; lưu</span>
            </div>
            <div className="flex flex-col">
              {folderSectionOptions.map((opt) => {
                const isSelected = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (onSortChange) onSortChange(opt.id);
                      setIsOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`material-symbols-outlined text-[18px] ${
                          opt.iconColor || (isSelected ? 'text-slate-900' : 'text-slate-400')
                        }`}
                      >
                        {opt.icon}
                      </span>
                      <span>{opt.label}</span>
                    </div>
                    {isSelected && (
                      <span className="material-symbols-outlined text-[16px] text-slate-900">
                        check
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
