import { useState, useEffect, useMemo, useRef } from 'react';
import { submitFormSoon } from '../utils/submitShortcut';
import {
  TOPIC_ICON_GROUPS,
  ALL_TOPIC_ICONS,
  searchTopicIcons,
  normalizeMaterialSymbolSlug,
  isValidMaterialSymbolLigature,
  getTopicIcon,
} from '../utils/topicIcons';

const PRESET_COLORS = [
  { label: 'Đỏ thương hiệu', value: '#E31E24' },
  { label: 'Xanh dương', value: '#2563EB' },
  { label: 'Xanh lá', value: '#059669' },
  { label: 'Tím', value: '#7C3AED' },
  { label: 'Cam', value: '#EA580C' },
  { label: 'Hồng', value: '#DB2777' },
  { label: 'Xanh ngọc', value: '#0891B2' },
  { label: 'Xám đậm', value: '#475569' },
];

export default function CategoryModal({
  isOpen,
  initialCategory = null,
  onClose,
  onSave,
  existingCategories = [],
}) {
  if (!isOpen) return null;

  const modalKey = initialCategory
    ? `edit-${initialCategory.id ?? initialCategory.name}-${initialCategory.icon ?? ''}-${initialCategory.colorCode ?? ''}`
    : 'create-new';

  return (
    <CategoryModalContent
      key={modalKey}
      initialCategory={initialCategory}
      onClose={onClose}
      onSave={onSave}
      existingCategories={existingCategories}
    />
  );
}

function CategoryModalContent({
  initialCategory = null,
  onClose,
  onSave,
  existingCategories = [],
}) {
  const initialIcon = getTopicIcon(initialCategory);
  const initialMatchedMeta = ALL_TOPIC_ICONS.find((item) => item.id === initialIcon);

  const [name, setName] = useState(initialCategory?.name || '');
  const [colorCode, setColorCode] = useState(initialCategory?.colorCode || '#E31E24');
  const [icon, setIcon] = useState(initialIcon);
  const [description, setDescription] = useState(initialCategory?.description || '');
  const [iconSearch, setIconSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState(initialMatchedMeta?.groupId || 'popular');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const formRef = useRef(null);
  const isEditing = Boolean(initialCategory);
  const isMac = useMemo(
    () => typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || ''),
    []
  );

  const selectedIconMeta = useMemo(
    () => ALL_TOPIC_ICONS.find((item) => item.id === icon) || null,
    [icon]
  );

  const displayedIcons = useMemo(() => {
    if (iconSearch.trim()) {
      return searchTopicIcons(iconSearch);
    }
    if (activeGroup === 'all') {
      return ALL_TOPIC_ICONS;
    }
    const group = TOPIC_ICON_GROUPS.find((g) => g.id === activeGroup);
    return group ? group.icons : ALL_TOPIC_ICONS;
  }, [iconSearch, activeGroup]);

  const customMaterialSlug = useMemo(() => {
    const slug = normalizeMaterialSymbolSlug(iconSearch);
    if (!slug) return null;
    const alreadyInDisplayed = displayedIcons.some((item) => item.id === slug);
    if (alreadyInDisplayed) return null;
    return isValidMaterialSymbolLigature(slug) ? slug : null;
  }, [iconSearch, displayedIcons]);

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMessage('Vui lòng nhập tên chủ đề từ vựng.');
      return;
    }

    // Kiểm tra trùng tên (không phân biệt hoa thường), ngoại trừ chủ đề đang sửa
    const isDuplicate = existingCategories.some((cat) => {
      if (isEditing && cat.id === initialCategory.id) return false;
      return (cat.name || '').toLowerCase() === cleanName.toLowerCase();
    });

    if (isDuplicate) {
      setErrorMessage(`Chủ đề "${cleanName}" đã tồn tại. Vui lòng chọn tên khác.`);
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const payload = {
        name: cleanName,
        colorCode: colorCode || '#E31E24',
        icon: getTopicIcon(icon),
        description: description.trim() || null,
      };

      await onSave(payload, initialCategory?.id);
    } catch (err) {
      console.error('Lỗi khi lưu chủ đề:', err);
      setErrorMessage(err.message || 'Có lỗi xảy ra khi lưu chủ đề từ vựng. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        submitFormSoon(formRef.current);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-sm overflow-y-auto max-sm:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <div className="relative w-full max-w-[640px] bg-white rounded-2xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] flex flex-col my-auto max-h-[92vh] max-sm:max-h-[calc(100dvh-1rem)] overflow-hidden border border-slate-200/90">
        {/* Header tối giản đồng bộ với AddVocabModal */}
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4 border-b border-slate-100 bg-white shrink-0">
          <div className="min-w-0">
            <h2
              id="category-modal-title"
              className="font-headline text-lg sm:text-xl font-bold text-slate-900 tracking-tight"
            >
              {isEditing ? 'Chỉnh sửa chủ đề' : 'Tạo chủ đề mới'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {isEditing
                ? 'Cập nhật tên, biểu tượng, màu nhận diện hoặc mô tả của chủ đề.'
                : 'Chọn tên, biểu tượng và màu sắc để phân nhóm từ vựng rõ ràng trên thanh điều hướng.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              type="button"
              aria-label="Đóng cửa sổ"
              title="Đóng cửa sổ (ESC)"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Form Body + Pinned Footer */}
        <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-6 py-5 overflow-y-auto custom-scrollbar flex flex-col gap-5 bg-white">
            {errorMessage && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-crimson-dark flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-crimson-primary shrink-0">error</span>
                <span>{errorMessage}</span>
              </div>
            )}

            {/* 1. Tên chủ đề */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="category-name-input"
                className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2"
              >
                <span>
                  Tên chủ đề <span className="text-crimson-primary">*</span>
                </span>
                <span className="text-[11px] font-normal text-slate-400 truncate">
                  vd: Con người, Kế toán, Công nghệ, Du lịch
                </span>
              </label>
              <input
                id="category-name-input"
                type="text"
                value={name}
                maxLength={100} // [INPUT] trùng giới hạn server
                onChange={(e) => setName(e.target.value)}
                placeholder="Nhập tên chủ đề từ vựng..."
                className="w-full h-10 px-3.5 bg-white rounded-xl text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                autoFocus
                required
              />
            </div>

            {/* 2. Biểu tượng đại diện (Material Symbols Outlined - đồng bộ thanh nav) */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Biểu tượng đại diện</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <span
                    className="material-symbols-outlined text-[16px]"
                    style={{ color: colorCode }}
                  >
                    {icon}
                  </span>
                  <span>{selectedIconMeta?.name || icon}</span>
                </span>
              </div>

              {/* Ô tìm kiếm icon */}
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px] pointer-events-none">
                  search
                </span>
                <input
                  type="text"
                  value={iconSearch}
                  onChange={(e) => setIconSearch(e.target.value)}
                  placeholder="Tìm icon (vd: tài chính, y tế, travel) hoặc nhập mã Material Symbols..."
                  className="w-full h-9 pl-9 pr-16 bg-slate-50/70 focus:bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                />
                {iconSearch && (
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                      {displayedIcons.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIconSearch('')}
                      aria-label="Xóa từ khóa tìm biểu tượng"
                      className="w-5 h-5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">close</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Nhóm lọc nhanh luôn giữ cố định trên 1 hàng để chiều cao modal không bị nhảy khi gõ */}
              <div
                onWheel={(e) => {
                  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    e.currentTarget.scrollLeft += e.deltaY;
                  }
                }}
                className="flex items-center gap-1 overflow-x-auto thin-scrollbar-x pb-1.5"
              >
                {[
                  ...TOPIC_ICON_GROUPS.map((g) => ({
                    id: g.id,
                    label: g.label,
                  })),
                  { id: 'all', label: `Tất cả (${ALL_TOPIC_ICONS.length})` },
                ].map((tab) => {
                  const isActive = !iconSearch.trim() && activeGroup === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setIconSearch('');
                        setActiveGroup(tab.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Lưới chọn icon cố định chiều cao để không gây nhảy bố cục khi tìm kiếm */}
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-2 h-[176px] overflow-y-auto custom-scrollbar flex flex-col gap-2">
                {displayedIcons.length > 0 && (
                  <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                    {displayedIcons.map((item) => {
                      const isSelected = icon === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setIcon(item.id)}
                          title={`${item.name} (${item.id})`}
                          aria-label={item.name}
                          aria-pressed={isSelected}
                          className={`h-9 rounded-lg flex items-center justify-center transition-all cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'text-white shadow-sm ring-2 ring-offset-1 ring-slate-900/20'
                              : 'bg-white text-slate-600 border border-slate-200/75 hover:border-slate-300 hover:text-slate-950'
                          }`}
                          style={isSelected ? { backgroundColor: colorCode } : undefined}
                        >
                          <span className="material-symbols-outlined text-[20px]">{item.id}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {displayedIcons.length === 0 && !customMaterialSlug && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-slate-400 px-4">
                    <span className="material-symbols-outlined text-[22px] text-slate-300 mb-1">search_off</span>
                    <span>Không tìm thấy biểu tượng phù hợp với &ldquo;{iconSearch}&rdquo;.</span>
                  </div>
                )}

                {/* Chỉ hiện khi slug thực sự là icon hợp lệ của Google Material Symbols */}
                {customMaterialSlug && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white border border-slate-200 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 bg-slate-50 shrink-0 overflow-hidden"
                        style={{ color: colorCode }}
                      >
                        <span className="material-symbols-outlined text-[20px]">{customMaterialSlug}</span>
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          Dùng mã Material Symbols:{' '}
                          <code className="font-mono text-slate-900">{customMaterialSlug}</code>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Icon hợp lệ từ thư viện Google Material Symbols Outlined.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIcon(customMaterialSlug)}
                      className="h-8 px-3 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-colors cursor-pointer shrink-0"
                    >
                      Chọn icon này
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Màu sắc nhận diện & Xem trước thanh điều hướng */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Màu sắc nhận diện</span>
                <span className="text-[11px] font-mono text-slate-400 uppercase">{colorCode}</span>
              </div>

              <div className="grid grid-cols-8 gap-2 max-sm:gap-1.5">
                {PRESET_COLORS.map((c) => {
                  const isSelected = colorCode.toLowerCase() === c.value.toLowerCase();
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setColorCode(c.value)}
                      title={c.label}
                      aria-label={c.label}
                      aria-pressed={isSelected}
                      className={`h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-slate-900 scale-[1.03]'
                          : 'hover:scale-105 opacity-90 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.value }}
                    >
                      {isSelected && (
                        <span className="material-symbols-outlined text-white text-[16px] font-bold">
                          check
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer text-xs font-semibold text-slate-700 transition-colors">
                  <input
                    type="color"
                    value={colorCode}
                    onChange={(e) => setColorCode(e.target.value)}
                    className="w-4 h-4 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                  <span>Màu tùy chỉnh</span>
                </label>

                {/* Xem trước trực tiếp giống mục trên thanh điều hướng */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">Trên thanh nav:</span>
                  <div className="flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/90 min-w-[168px] max-w-[230px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="material-symbols-outlined text-[17px] shrink-0"
                        style={{ color: colorCode }}
                      >
                        {icon}
                      </span>
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {name.trim() || 'Tên chủ đề'}
                      </span>
                    </div>
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-200/75 text-slate-500 tabular-nums shrink-0">
                      {initialCategory?.count ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Mô tả chủ đề */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="category-desc-input"
                className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2"
              >
                <span>Mô tả</span>
                <span className="text-[11px] font-normal text-slate-400">Không bắt buộc</span>
              </label>
              <textarea
                id="category-desc-input"
                rows={2}
                value={description}
                maxLength={500} // [INPUT] trùng giới hạn server
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú ngắn về phạm vi từ vựng thuộc chủ đề này..."
                className="w-full px-3.5 py-2.5 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Footer cố định đồng bộ với AddVocabModal */}
          <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
              <span>Nhấn</span>
              <kbd className="px-1.5 py-0.5 font-sans font-semibold text-slate-500 bg-slate-100 rounded border border-slate-200">
                {isMac ? '⌘ + Enter' : 'Ctrl + Enter'}
              </kbd>
              <span>để lưu nhanh</span>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-10 px-4 rounded-xl text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 px-5 rounded-xl text-xs font-bold text-white bg-crimson-primary hover:bg-crimson-dark shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">
                      {isEditing ? 'check' : 'add'}
                    </span>
                    <span>{isEditing ? 'Lưu thay đổi' : 'Tạo chủ đề'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
