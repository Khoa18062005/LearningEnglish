import React, { useState, useEffect, useMemo } from 'react';
import VocabCard from '../../vocabulary/components/VocabCard';
import SortDropdown, { sortVocabularies } from '../../../components/SortDropdown';
import PosFilterDropdown from '../../../components/PosFilterDropdown'; // [MOBILE]

export default function CategoryView({
  category,
  vocabList = [],
  onOpenAddModal,
  onPronounce,
  onEditVocab,
  onDeleteVocab,
  onEditCategory,
  onDeleteCategory,
  onBackToTopicVocabulary,
  searchTerm = '',
  setSearchTerm,
  selectedPos = 'all',
  setSelectedPos,
  onSelectRelatedWord,
  onOpenRelatedGroup,
  onSelectReadingList,
  onMergeCollocation,
  sortBy = 'newest',
  setSortBy,
  onStartFlashcard,
  onStartQuiz,
}) {
  const [localSortBy, setLocalSortBy] = useState('newest');
  const activeSortBy = setSortBy ? sortBy : localSortBy;
  const handleSortChange = setSortBy || setLocalSortBy;

  const posOptions = [
    {
      id: 'all',
      label: 'Tất cả',
      activeClass: 'bg-slate-900 text-white shadow-xs border-slate-900',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'n',
      label: 'Noun',
      activeClass: 'bg-blue-600 text-white shadow-xs border-blue-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'v',
      label: 'Verb',
      activeClass: 'bg-crimson-primary text-white shadow-xs border-crimson-primary',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'adj',
      label: 'Adjective',
      activeClass: 'bg-emerald-600 text-white shadow-xs border-emerald-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'adv',
      label: 'Adverb',
      activeClass: 'bg-violet-600 text-white shadow-xs border-violet-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'phrasal_verb',
      label: 'Phrasal Verb',
      activeClass: 'bg-teal-600 text-white shadow-xs border-teal-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'idiom',
      label: 'Idioms',
      activeClass: 'bg-amber-600 text-white shadow-xs border-amber-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
    {
      id: 'collocation',
      label: 'Collocation',
      activeClass: 'bg-indigo-600 text-white shadow-xs border-indigo-600',
      inactiveClass: 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/75',
    },
  ];

  // Lắng nghe sự kiện cập nhật star/bookmark để cập nhật danh sách ngay lập tức
  const [prefVersion, setPrefVersion] = useState(0);
  useEffect(() => {
    const handlePrefChange = () => setPrefVersion((v) => v + 1);
    window.addEventListener('vocab_preference_changed', handlePrefChange);
    return () => window.removeEventListener('vocab_preference_changed', handlePrefChange);
  }, []);

  // Filter words that belong to this category (de-duplicated)
  const categoryNameLower = (category?.name || '').toLowerCase();
  const categoryWords = useMemo(() => {
    if (!category) return [];
    const seenKeys = new Set();
    const filtered = vocabList.filter((item) => {
      const key = item.id ? `id-${item.id}` : `word-${item.word?.toLowerCase()}`;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);

      const inCategory =
        Array.isArray(item.categories) &&
        item.categories.some((c) => {
          if (typeof c === 'string') {
            return c.toLowerCase() === categoryNameLower;
          }
          if (c && c.name) {
            return c.name.toLowerCase() === categoryNameLower;
          }
          return false;
        });

      if (!inCategory) return false;

      // Filter by POS if selected
      if (selectedPos && selectedPos !== 'all') {
        const hasPos = item.pos === selectedPos || item.forms?.some((f) => f.pos === selectedPos);
        if (!hasPos) return false;
      }

      // Filter by search query if present
      if (searchTerm && searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchWord = item.word?.toLowerCase().includes(q);
        const matchMeaning = item.meaning?.toLowerCase().includes(q);
        const matchFamily = item.wordFamily?.some((wf) => wf.toLowerCase().includes(q));
        const matchForms = item.forms?.some(
          (f) =>
            f.meaning?.toLowerCase().includes(q) ||
            f.pattern?.toLowerCase().includes(q) ||
            f.collocation?.toLowerCase().includes(q) ||
            f.example?.toLowerCase().includes(q)
        );
        if (!matchWord && !matchMeaning && !matchFamily && !matchForms) return false;
      }

      return true;
    });

    return sortVocabularies(filtered, activeSortBy);
  }, [category, categoryNameLower, vocabList, selectedPos, searchTerm, activeSortBy, prefVersion]);

  // Derived metrics
  const totalCollocationsCount = useMemo(() => {
    return categoryWords.reduce(
      (acc, w) => acc + (w.forms?.filter((f) => f.type === 'collocation' || (f.collocation && !f.pattern)).length || 0),
      0
    );
  }, [categoryWords]);

  const highBandWordsCount = useMemo(() => {
    return categoryWords.filter(
      (w) =>
        w.categories?.includes('IELTS Acad') ||
        w.pos === 'adj' ||
        w.pos === 'adv' ||
        w.forms?.some((f) => f.pattern || f.collocation)
    ).length;
  }, [categoryWords]);

  if (!category) return null;

  const masteryLevel = categoryWords.length > 0 ? Math.min(100, Math.round((highBandWordsCount / categoryWords.length) * 100)) : 0;


  return (
    <div className="flex flex-col w-full pb-16">
      <div /* [MOBILE] max-sm:px-4 max-sm:gap-3: lề ngang 16px & nhịp dọc gọn trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pt-5 max-sm:pt-4 pb-1 max-w-[1600px] mx-auto w-full flex flex-col gap-5 max-sm:gap-3">
        {/* ======================================================== */}
        {/* TOP HERO BANNER CARD (GIỐNG THẺ LIST ĐỎ GRADIENT EDTECH) */}
        {/* ======================================================== */}
        <section /* [MOBILE] banner gọn đồng bộ trang chi tiết danh sách & Tất cả từ vựng */ className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#c41b26] via-[#d3212c] to-[#c61e27] shadow-lg border border-red-500/25 p-6 lg:p-7 max-sm:p-4 transition-all text-white">
          {/* Decorative glowing halos in background */}
          <div className="absolute -left-12 -top-12 w-80 h-80 bg-white/15 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -right-12 -bottom-12 w-72 h-72 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute left-1/4 -top-12 w-64 h-64 bg-white/10 rounded-full blur-xl pointer-events-none" />

          {/* Decorative concentric ripples */}
          <svg
            className="absolute -left-12 -top-12 w-96 h-96 opacity-15 pointer-events-none text-white"
            viewBox="0 0 200 200"
          >
            <circle cx="100" cy="100" r="25" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="100" cy="100" r="50" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="100" cy="100" r="75" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="100" cy="100" r="100" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>

          <div className="flex flex-col lg:flex-row lg:items-stretch lg:justify-between gap-6 max-sm:gap-3.5 relative z-10">
            {/* Cột trái: Tiêu đề + Mô tả + 4 Thẻ thống kê */}
            <div className="flex flex-col justify-between flex-1 min-w-0 pr-0 lg:pr-4">
              {/* Title & Description */}
              <div className="flex flex-col gap-2 max-sm:gap-1">
                <div className="flex items-center gap-3 flex-wrap max-sm:flex-nowrap max-sm:items-start max-sm:gap-2">
                  {/* Badge TOPIC VOCABULARY vàng nổi bật ([MOBILE] ẩn vì đã có tiêu đề ở Header) */}
                  <span className="max-sm:hidden px-2.5 py-1 rounded-md bg-yellow-400/35 text-yellow-100 text-xs font-black uppercase tracking-wider border border-yellow-300/70 backdrop-blur-xs shrink-0 select-none shadow-[0_0_14px_rgba(250,204,21,0.35)]">
                    TOPIC VOCABULARY
                  </span>

                  <h1 className="font-headline text-xl lg:text-2xl max-sm:text-lg font-black text-white tracking-tight leading-none max-sm:leading-snug drop-shadow-xs max-sm:flex-1 max-sm:min-w-0 max-sm:break-words">
                    {category.name}
                  </h1>

                  <div className="ml-auto flex items-center gap-2 max-sm:ml-0 max-sm:gap-1 max-sm:shrink-0">
                    {onDeleteCategory && (
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(category)}
                        title="Xóa chủ đề này"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    )}

                    {onEditCategory && (
                      <button
                        type="button"
                        onClick={() => onEditCategory(category)}
                        title="Chỉnh sửa chủ đề này"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* [MOBILE] max-sm:hidden: ẩn mô tả phụ cho cover gọn gàng */}
                <p className="text-xs text-white/90 leading-relaxed font-normal mt-0.5 max-sm:hidden">
                  {category.description || 'Bộ từ vựng thuộc chủ đề phân loại theo phương pháp Lexicon, phân tích ngữ cảnh, mẫu câu và collocations tương ứng.'}
                </p>
              </div>

              {/* Lưới 4 Thẻ thống kê trong suốt kiểu kính mờ (PC/tablet; mobile thay bằng dải số liệu gọn phía dưới) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 max-sm:hidden">
                {/* Thẻ 1: Total Words */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">format_list_bulleted</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">TOTAL WORDS</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {categoryWords.length}
                    </span>
                  </div>
                </div>

                {/* Thẻ 2: High Band Words */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">HIGH BAND WORDS</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {highBandWordsCount}
                    </span>
                  </div>
                </div>

                {/* Thẻ 3: Collocations */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">hub</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">COLLOCATIONS</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {totalCollocationsCount}
                    </span>
                  </div>
                </div>

                {/* Thẻ 4: Mastery Level */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center justify-between border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">MASTERY LEVEL</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {masteryLevel}%
                    </span>
                  </div>
                  {/* SVG Dial */}
                  <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
                    <svg className="w-8 h-8 -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-white/20"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                      />
                      <path
                        className="text-white"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        fill="none"
                        stroke="currentColor"
                        strokeDasharray={`${masteryLevel}, 100`}
                        strokeLinecap="round"
                        strokeWidth="3"
                      />
                    </svg>
                    <span className="absolute text-[9px] font-bold text-white">%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cột phải: 3 Nút hành động (PC: 3 nút xếp dọc; [MOBILE]: 1 hàng 3 nút nền trắng đồng bộ) */}
            <div className="flex flex-col justify-between gap-2.5 shrink-0 w-full sm:w-auto lg:w-[210px] max-sm:grid max-sm:grid-cols-3 max-sm:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (onStartFlashcard) {
                    onStartFlashcard(categoryWords, category.name);
                  }
                }}
                disabled={categoryWords.length === 0}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 max-sm:order-2 max-sm:h-10 max-sm:px-2 max-sm:py-0 max-sm:gap-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold border border-white/60 hover:border-white shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-slate-300/40 to-transparent transition-transform duration-700 ease-in-out pointer-events-none max-sm:hidden" />
                <span className="material-symbols-outlined text-[18px] max-sm:text-[15px] text-crimson-primary transition-transform duration-300 group-hover:scale-110 relative z-10 shrink-0">style</span>
                <span className="relative z-10 max-sm:hidden">Luyện Flashcard ({categoryWords.length} từ)</span>
                <span className="relative z-10 hidden max-sm:inline text-[11px] truncate">Flashcard</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  if (onStartQuiz) {
                    onStartQuiz(categoryWords, category.name, e);
                  }
                }}
                disabled={categoryWords.length === 0}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 max-sm:order-3 max-sm:h-10 max-sm:px-2 max-sm:py-0 max-sm:gap-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold border border-white/60 hover:border-white shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-slate-300/40 to-transparent transition-transform duration-700 ease-in-out pointer-events-none max-sm:hidden" />
                <span className="material-symbols-outlined text-[18px] max-sm:text-[15px] text-crimson-primary transition-transform duration-300 group-hover:scale-110 relative z-10 shrink-0">quiz</span>
                <span className="relative z-10 max-sm:hidden">Làm bài Quiz kiểm tra</span>
                <span className="relative z-10 hidden max-sm:inline text-[11px] truncate">Quiz</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddModal}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 max-sm:order-1 max-sm:h-10 max-sm:px-2 max-sm:py-0 max-sm:gap-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 max-sm:hover:bg-rose-50 text-crimson-primary max-sm:text-[#b91c1c] text-xs font-black max-sm:font-bold border border-white/60 hover:border-white shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] cursor-pointer"
              >
                <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-slate-300/40 to-transparent transition-transform duration-700 ease-in-out pointer-events-none max-sm:hidden" />
                <span className="material-symbols-outlined text-[19px] max-sm:text-[16px] text-crimson-primary max-sm:text-[#b91c1c] transition-transform duration-300 group-hover:scale-110 relative z-10 shrink-0">add_circle</span>
                <span className="relative z-10 max-sm:hidden">Thêm từ vựng mới</span>
                <span className="relative z-10 hidden max-sm:inline text-[11px] truncate">Thêm từ</span>
              </button>
            </div>

            {/* [MOBILE] Dải 4 chỉ số tinh gọn 1 hàng có đường kẻ mảnh phân tách, đồng bộ ReadingListView */}
            <dl className="hidden max-sm:grid max-sm:grid-cols-4 max-sm:w-full max-sm:items-stretch max-sm:gap-x-1 max-sm:pt-3 max-sm:border-t max-sm:border-white/20">
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Từ vựng
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {categoryWords.length}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  High Band
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {highBandWordsCount}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Collocation
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {totalCollocationsCount}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Thành thạo
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {masteryLevel}%
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* ======================================================== */}
        {/* SEARCH & POS FILTERS TOOLBAR                             */}
        {/* ======================================================== */}
        {/* Ghim cố định thanh tìm kiếm & bộ lọc khi cuộn danh sách dài trên cả PC lẫn điện thoại */}
        <div className="sticky top-0 z-[35] bg-canvas-slate/95 backdrop-blur-md -mx-6 lg:-mx-8 max-sm:-mx-4 px-6 lg:px-8 max-sm:px-4 py-2.5 sm:py-3 flex flex-wrap max-sm:flex-nowrap lg:flex-nowrap items-center gap-2.5 max-sm:gap-1.5 lg:gap-3">
          {/* Search Input (Bên trái) */}
          <div /* [MOBILE] max-sm:min-w-0: co giãn cạnh 2 dropdown trên cùng 1 hàng */ className="relative flex-1 min-w-[200px] max-sm:min-w-0 lg:max-w-[340px] h-11">
            <span className="material-symbols-outlined absolute left-3 max-sm:left-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[19px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm && setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm từ vựng, pattern, collocation, nghĩa..."
              className="w-full h-full pl-9 pr-8 max-sm:pr-7 bg-white rounded-xl text-xs text-text-high-contrast placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-crimson-primary/20 border border-slate-200/90 focus:border-crimson-primary shadow-xs transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm && setSearchTerm('')}
                className="absolute right-2.5 max-sm:right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-high-contrast text-xs cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          {/* [MOBILE] Menu dropdown từ loại cho điện thoại, nằm ngay bên phải thanh tìm kiếm */}
          <PosFilterDropdown
            posOptions={posOptions}
            selectedPos={selectedPos}
            onSelectPos={setSelectedPos}
            className="hidden max-sm:inline-block"
          />

          {/* POS Filter Pills (Ở giữa) */}
          {/* [MOBILE] max-sm:hidden: trên điện thoại thay bằng PosFilterDropdown ở trên */}
          <div className="flex items-center gap-1 p-1 h-11 bg-slate-100 rounded-xl border border-slate-200/80 shadow-xs overflow-x-auto no-scrollbar min-w-0 max-w-full lg:shrink xl:shrink-0 max-sm:hidden">
            {posOptions.map((opt) => {
              const isActive = selectedPos === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedPos && setSelectedPos(opt.id)}
                  className={`h-full px-2.5 xl:px-3 flex items-center justify-center rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors duration-150 cursor-pointer shrink-0 ${isActive ? opt.activeClass : `border-transparent ${opt.inactiveClass}`}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Nút bộ lọc sắp xếp (Sát mép phải) */}
          <div className="shrink-0 lg:ml-auto">
            <SortDropdown sortBy={activeSortBy} onSortChange={handleSortChange} />
          </div>
        </div>

        {/* ======================================================== */}
        {/* VOCABULARY CARDS LIST                                    */}
        {/* ======================================================== */}
        <div className="flex flex-col gap-4">
          {categoryWords.map((item) => (
            <VocabCard
              key={item.id}
              vocab={item}
              vocabList={vocabList}
              onPronounce={onPronounce}
              onEdit={onEditVocab}
              onDelete={onDeleteVocab}
              onSelectRelatedWord={onSelectRelatedWord}
              onOpenRelatedGroup={onOpenRelatedGroup}
              onSelectReadingList={onSelectReadingList}
              onMergeCollocation={onMergeCollocation}
              showReadingList={true}
            />
          ))}

          {categoryWords.length === 0 && (
            <div className="p-14 text-center bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col items-center justify-center gap-3">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                activeSortBy === 'starred'
                  ? 'bg-amber-50 text-amber-500'
                  : activeSortBy === 'bookmarked'
                  ? 'bg-surface-crimson-subtle text-crimson-primary'
                  : 'bg-surface-crimson-subtle text-crimson-primary'
              }`}>
                <span className="material-symbols-outlined text-[28px]">
                  {activeSortBy === 'starred'
                    ? 'star'
                    : activeSortBy === 'bookmarked'
                    ? 'bookmark'
                    : 'category'}
                </span>
              </div>
              <div>
                <p className="font-bold text-sm text-text-high-contrast">
                  {activeSortBy === 'starred'
                    ? 'Chưa có từ vựng nào được đánh dấu sao trong chủ đề này'
                    : activeSortBy === 'bookmarked'
                    ? 'Chưa có từ vựng nào được lưu (Bookmark) trong chủ đề này'
                    : 'Chưa có từ vựng nào trong chủ đề này'}
                </p>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">
                  {activeSortBy === 'starred'
                    ? 'Nhấn vào biểu tượng ngôi sao (☆) ở góc phải của thẻ từ để đánh dấu các từ vựng trọng tâm trong chủ đề này.'
                    : activeSortBy === 'bookmarked'
                    ? 'Nhấn vào biểu tượng bookmark (🔖) ở góc phải của thẻ từ để lưu từ cần ôn lại trong chủ đề này.'
                    : 'Bấm nút "Thêm từ vựng mới" phía trên để lưu từ vựng kèm ngữ cảnh câu đọc.'}
                </p>
              </div>
              {activeSortBy === 'starred' || activeSortBy === 'bookmarked' ? (
                <button
                  type="button"
                  onClick={() => handleSortChange('newest')}
                  className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-text-body text-xs font-bold transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Quay lại tất cả từ vựng trong chủ đề</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Thêm từ vựng mới</span>
                </button>
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
