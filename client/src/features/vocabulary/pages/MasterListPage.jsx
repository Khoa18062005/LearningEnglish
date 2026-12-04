import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import VocabCard from '../components/VocabCard';
import SortDropdown, { sortVocabularies } from '../../../components/SortDropdown';
import PosFilterDropdown from '../../../components/PosFilterDropdown'; // [MOBILE]
import astronautImg from '../../../assets/Chibi_PhiHanhGia.png';
import { vocabApi } from '../../../api/vocabApi';

export default function MasterListPage({
  vocabList = [],
  onOpenAddModal,
  onEditVocab,
  onDeleteVocab,
  onPronounce,
  searchTerm = '',
  setSearchTerm,
  selectedPos = 'all',
  setSelectedPos,
  selectedCategory = null,
  lastMutation = null,
  onSelectRelatedWord,
  onOpenRelatedGroup,
  onSelectReadingList,
  onMergeCollocation,
  sortBy = 'newest',
  setSortBy,
  onStartQuiz,
}) {
  const [items, setItems] = useState([]);
  const [localSortBy, setLocalSortBy] = useState('newest');
  const activeSortBy = setSortBy ? sortBy : localSortBy;
  const handleSortChange = setSortBy || setLocalSortBy;
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);

  // Đồng bộ tức thì (0ms) khi có thêm / sửa / xóa từ vựng từ bất kỳ modal/component nào
  useEffect(() => {
    if (!lastMutation || !lastMutation.data) return;
    const { type, data } = lastMutation;

    if (type === 'create') {
      setItems((prev) => {
        const exists = prev.some((i) => i.id === data.id || (i.word && data.word && i.word.toLowerCase() === data.word.toLowerCase()));
        if (exists) {
          return prev.map((i) => (i.id === data.id || (i.word && data.word && i.word.toLowerCase() === data.word.toLowerCase()) ? data : i));
        }
        return [data, ...prev];
      });
      setTotalCount((prev) => prev + 1);
    } else if (type === 'update') {
      setItems((prev) =>
        prev.map((i) => (i.id === data.id || (i.word && data.word && i.word.toLowerCase() === data.word.toLowerCase()) ? data : i))
      );
    } else if (type === 'delete') {
      setItems((prev) => prev.filter((i) => i.id !== data));
      setTotalCount((prev) => Math.max(0, prev - 1));
    }
  }, [lastMutation]);

  const observerRef = useRef(null);
  const sentinelRef = useRef(null);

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

  // Fallback to local vocabList slice if offline
  const fallbackLocalData = useCallback((cursor) => {
    let filtered = vocabList.filter((item) => {
      if (!item) return false;
      if (selectedPos && selectedPos !== 'all') {
        const hasPos = item.pos === selectedPos || item.forms?.some((f) => f.pos === selectedPos);
        if (!hasPos) return false;
      }
      if (selectedCategory && !item.categories?.includes(selectedCategory)) return false;
      if (searchTerm && searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchWord = item.word?.toLowerCase().includes(q);
        const matchMeaning = item.meaning?.toLowerCase().includes(q);
        const matchFamily = item.wordFamily?.some((wf) => wf.toLowerCase().includes(q));
        if (!matchWord && !matchMeaning && !matchFamily) return false;
      }
      return true;
    });

    filtered = sortVocabularies(filtered, activeSortBy);

    if (cursor) {
      filtered = filtered.filter((v) => (v.id || 0) < cursor);
    }

    const pageSize = 12;
    const batch = filtered.slice(0, pageSize);
    const more = filtered.length > pageSize;
    const last = batch.length > 0 ? (batch[batch.length - 1].id || null) : null;

    if (cursor) {
      setItems((prev) => [...prev, ...batch]);
    } else {
      setItems(batch);
      setTotalCount(filtered.length);
    }
    setNextCursor(last);
    setHasMore(more);
  }, [vocabList, selectedPos, selectedCategory, searchTerm, activeSortBy]);

  // Lắng nghe sự kiện thay đổi star / bookmark từ bất kỳ thẻ nào để re-render lọc tức thì
  const [prefVersion, setPrefVersion] = useState(0);
  useEffect(() => {
    const handlePrefChange = () => setPrefVersion((v) => v + 1);
    window.addEventListener('vocab_preference_changed', handlePrefChange);
    return () => window.removeEventListener('vocab_preference_changed', handlePrefChange);
  }, []);

  const isSpecialFolder = activeSortBy === 'starred' || activeSortBy === 'bookmarked';

  // Sắp xếp danh sách hiển thị theo tiêu chí người dùng đã chọn
  // Khi chọn thư mục thông minh "Đã đánh dấu sao" hoặc "Đã lưu", quét toàn bộ kho từ vựng (vocabList)
  const displayItems = useMemo(() => {
    if (isSpecialFolder) {
      const sourceList = (vocabList && vocabList.length > 0) ? vocabList : items;
      let filtered = sourceList.filter((item) => {
        if (!item) return false;
        if (selectedPos && selectedPos !== 'all') {
          const hasPos = item.pos === selectedPos || item.forms?.some((f) => f.pos === selectedPos);
          if (!hasPos) return false;
        }
        if (selectedCategory && !item.categories?.includes(selectedCategory)) return false;
        if (searchTerm && searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchWord = item.word?.toLowerCase().includes(q);
          const matchMeaning = item.meaning?.toLowerCase().includes(q);
          const matchFamily = item.wordFamily?.some((wf) => wf.toLowerCase().includes(q));
          if (!matchWord && !matchMeaning && !matchFamily) return false;
        }
        return true;
      });
      return sortVocabularies(filtered, activeSortBy);
    }
    return sortVocabularies(items, activeSortBy);
  }, [items, vocabList, activeSortBy, selectedPos, selectedCategory, searchTerm, isSpecialFolder, prefVersion]);

  // Fetch initial batch with Cursor-based pagination (cursor = null)
  const fetchInitialBatch = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await vocabApi.getByCursor({
        cursor: null,
        limit: 12,
        keyword: searchTerm,
        pos: selectedPos !== 'all' ? selectedPos : null,
        categoryName: selectedCategory,
      });

      if (res && Array.isArray(res.items)) {
        setItems(res.items);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
        setTotalCount(res.totalCount || res.items.length);
      } else {
        fallbackLocalData(null);
      }
    } catch (err) {
      console.warn('Không thể tải cursor API, sử dụng dữ liệu cục bộ:', err.message);
      fallbackLocalData(null);
    } finally {
      setIsLoading(false);
    }
  }, [searchTerm, selectedPos, selectedCategory, fallbackLocalData]);

  // Re-fetch whenever filters or initial vocabList change
  useEffect(() => {
    fetchInitialBatch();
  }, [fetchInitialBatch]);

  // Lazy loading next batch via cursor when scrolling
  const loadNextBatch = useCallback(async () => {
    if (!hasMore || isLoadingMore || !nextCursor) return;

    setIsLoadingMore(true);
    try {
      const res = await vocabApi.getByCursor({
        cursor: nextCursor,
        limit: 12,
        keyword: searchTerm,
        pos: selectedPos !== 'all' ? selectedPos : null,
        categoryName: selectedCategory,
      });

      if (res && Array.isArray(res.items)) {
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id || i.word));
          const uniqueNew = res.items.filter((i) => !seen.has(i.id || i.word));
          return [...prev, ...uniqueNew];
        });
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } else {
        fallbackLocalData(nextCursor);
      }
    } catch (err) {
      console.warn('Lỗi khi tải tiếp bằng cursor:', err.message);
      fallbackLocalData(nextCursor);
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoadingMore, nextCursor, searchTerm, selectedPos, selectedCategory, fallbackLocalData]);

  // IntersectionObserver for lazy loading trigger on scroll
  useEffect(() => {
    if (!sentinelRef.current) return;

    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore && !isLoading) {
          loadNextBatch();
        }
      },
      { rootMargin: '300px' }
    );

    observerRef.current.observe(sentinelRef.current);

    return () => {
      if (observerRef.current) observerRef.current.disconnect();
    };
  }, [loadNextBatch, hasMore, isLoadingMore, isLoading]);

  const handleDeleteItem = async (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (onDeleteVocab) {
      await onDeleteVocab(id);
    }
  };

  // Metrics for the Hero Banner
  const hasActiveFilter = Boolean(
    (searchTerm && searchTerm.trim()) ||
      (selectedPos && selectedPos !== 'all') ||
      selectedCategory ||
      isSpecialFolder
  );

  const quizSourceWords = useMemo(() => {
    const basePool = vocabList && vocabList.length > 0 ? vocabList : items;
    if (!hasActiveFilter) return basePool;
    const filtered = basePool.filter((item) => {
      if (!item) return false;
      if (selectedPos && selectedPos !== 'all') {
        const hasPos = item.pos === selectedPos || item.forms?.some((f) => f.pos === selectedPos);
        if (!hasPos) return false;
      }
      if (selectedCategory && !item.categories?.includes(selectedCategory)) return false;
      if (searchTerm && searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchWord = item.word?.toLowerCase().includes(q);
        const matchMeaning = item.meaning?.toLowerCase().includes(q);
        const matchFamily = item.wordFamily?.some((wf) => wf.toLowerCase().includes(q));
        if (!matchWord && !matchMeaning && !matchFamily) return false;
      }
      return true;
    });
    return sortVocabularies(filtered, activeSortBy);
  }, [vocabList, items, hasActiveFilter, selectedPos, selectedCategory, searchTerm, activeSortBy, prefVersion]);

  const totalPatternsCount = vocabList.reduce(
    (acc, w) => acc + (w.forms?.filter((f) => f.type === 'pattern' || (f.pattern && !f.collocation)).length || 0),
    0
  );
  const totalCollocationsCount = vocabList.reduce(
    (acc, w) => acc + (w.forms?.filter((f) => f.type === 'collocation' || (f.collocation && !f.pattern)).length || 0),
    0
  );
  const totalPhrasalVerbsCount = vocabList.filter((w) => {
    if (!w) return false;
    const p = (w.pos || w.forms?.[0]?.pos || '').toLowerCase();
    return (
      p === 'phrasal_verb' ||
      p === 'phrasal verb' ||
      w.forms?.some((f) => f.pos === 'phrasal_verb' || f.type === 'phrasal_verb')
    );
  }).length;
  const totalIdiomsCount = vocabList.filter((w) => {
    if (!w) return false;
    const p = (w.pos || w.forms?.[0]?.pos || '').toLowerCase();
    return (
      p === 'idiom' ||
      p === 'idioms' ||
      w.forms?.some((f) => f.pos === 'idiom' || f.type === 'idiom')
    );
  }).length;

  // Ô "Từ vựng" trên banner luôn là TỔNG số từ trong kho, không đổi theo bộ lọc từ loại / chủ đề / tìm kiếm
  // (giống các ô Pattern, Collocation, Phrasal Verb, Idioms bên cạnh vốn đã tính trên toàn bộ kho).
  // totalCount từ API chỉ dùng tạm khi danh sách đầy đủ chưa tải xong và đang không lọc.
  const displayedVocabCount = vocabList.length || (hasActiveFilter ? 0 : totalCount);

  return (
    <div className="flex flex-col w-full pb-16">
      {/* ======================================================== */}
      {/* TOP RED HERO CARD (Master Vocabulary + Astronaut Mascot) */}
      {/* ======================================================== */}
      <section /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pt-5 pb-1">
        <div
          /* [MOBILE] max-sm:px-4 max-sm:py-4: gọn lề cover đỏ trên điện thoại */
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#be1824] via-[#d3202b] to-[#b91622] shadow-lg shadow-red-950/10 border border-red-400/20 px-6 py-5 sm:px-8 sm:py-6 max-sm:px-4 max-sm:py-4 text-white"
        >
          {/* Subtle ambient depth */}
          <div
            aria-hidden="true"
            className="absolute -left-16 -top-20 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute -right-12 -bottom-20 w-72 h-72 bg-rose-200/10 rounded-full blur-3xl pointer-events-none"
          />

          {/* Quiet concentric rings (aligned with Profile hero language) */}
          <svg
            aria-hidden="true"
            className="absolute -left-12 -top-12 w-96 h-96 text-white/[0.06] pointer-events-none"
            viewBox="0 0 200 200"
          >
            <circle cx="100" cy="100" r="28" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="100" cy="100" r="56" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="100" cy="100" r="84" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            {/* Left Column: Title, Concise Subtitle, Separated Actions & Metrics */}
            <div className="flex flex-col gap-5 max-sm:gap-3.5 flex-1 min-w-0">
              <div className="flex flex-col gap-1.5">
                <h1 className="font-headline text-2xl sm:text-[26px] lg:text-[30px] max-sm:text-xl max-sm:text-center font-extrabold text-white tracking-[-0.02em] leading-tight">
                  Tất cả từ vựng
                </h1>
                {/* [MOBILE] max-sm:hidden: ẩn dòng mô tả phụ trên điện thoại cho cover gọn gàng */}
                <p className="text-xs sm:text-sm text-rose-50/90 leading-relaxed max-w-2xl max-sm:hidden">
                  Kho từ vựng trung tâm — tra cứu nghĩa, pattern, collocation, phrasal verb và idioms.
                </p>
              </div>

              {/* [MOBILE] max-sm:flex-col max-sm:items-stretch: xếp nút bấm và dải chỉ số cân 2 hàng full chiều ngang */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-3.5">
                {/* Primary & Secondary Actions */}
                {/* [MOBILE] chia đều 2 nút 50%-50% trên điện thoại */}
                <div
                  className={`flex flex-wrap items-center gap-2.5 max-sm:grid max-sm:w-full max-sm:gap-2 ${
                    onStartQuiz ? 'max-sm:grid-cols-2' : 'max-sm:grid-cols-1'
                  }`}
                >
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="h-10 px-4 max-sm:px-3 max-sm:justify-center rounded-xl bg-white hover:bg-rose-50 text-[#b91c1c] font-bold text-xs shadow-sm hover:shadow-md active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                  >
                    <span className="material-symbols-outlined text-[18px] leading-none">add</span>
                    <span>Thêm từ mới</span>
                  </button>

                  {onStartQuiz && (
                    <button
                      type="button"
                      disabled={quizSourceWords.length === 0}
                      onClick={(e) =>
                        onStartQuiz(
                          quizSourceWords,
                          hasActiveFilter
                            ? `Từ vựng đã lọc (${quizSourceWords.length} từ)`
                            : 'Tất cả từ vựng (Master List)',
                          e
                        )
                      }
                      className="h-10 px-4 max-sm:px-3 max-sm:justify-center rounded-xl bg-slate-950/85 hover:bg-slate-950 text-white font-semibold text-xs border border-white/15 shadow-sm hover:shadow-md active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                    >
                      <span className="material-symbols-outlined text-[17px] leading-none text-amber-300">quiz</span>
                      <span>Làm bài Quiz</span>
                    </button>
                  )}
                </div>

                {/* Hairline divider between actions and quiet metrics */}
                <div aria-hidden="true" className="hidden sm:block h-8 w-px bg-white/20 shrink-0" />

                {/* Quiet Typographic Metrics */}
                {/* [MOBILE] lưới 5 cột đều nhau, có đường kẻ mảnh tách với hàng nút bấm */}
                <dl className="flex flex-wrap items-center gap-x-5 gap-y-2.5 max-sm:grid max-sm:grid-cols-5 max-sm:w-full max-sm:items-stretch max-sm:gap-x-1 max-sm:gap-y-0 max-sm:pt-3 max-sm:border-t max-sm:border-white/20">
                  <div className="flex flex-col-reverse items-center text-center max-sm:justify-end max-sm:min-w-0">
                    <dt className="text-[11px] max-sm:text-[10px] max-sm:leading-tight max-sm:whitespace-normal font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Từ vựng
                    </dt>
                    <dd className="font-headline text-xl max-sm:text-lg font-extrabold text-white leading-none tabular-nums">
                      {displayedVocabCount}
                    </dd>
                  </div>

                  <div className="flex flex-col-reverse items-center text-center max-sm:justify-end max-sm:min-w-0">
                    <dt className="text-[11px] max-sm:text-[10px] max-sm:leading-tight max-sm:whitespace-normal font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Pattern
                    </dt>
                    <dd className="font-headline text-xl max-sm:text-lg font-extrabold text-white leading-none tabular-nums">
                      {totalPatternsCount}
                    </dd>
                  </div>

                  <div className="flex flex-col-reverse items-center text-center max-sm:justify-end max-sm:min-w-0">
                    <dt className="text-[11px] max-sm:text-[10px] max-sm:leading-tight max-sm:whitespace-normal font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Collocation
                    </dt>
                    <dd className="font-headline text-xl max-sm:text-lg font-extrabold text-white leading-none tabular-nums">
                      {totalCollocationsCount}
                    </dd>
                  </div>

                  <div className="flex flex-col-reverse items-center text-center max-sm:justify-end max-sm:min-w-0">
                    <dt className="text-[11px] max-sm:text-[10px] max-sm:leading-tight max-sm:whitespace-normal font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Phrasal Verb
                    </dt>
                    <dd className="font-headline text-xl max-sm:text-lg font-extrabold text-white leading-none tabular-nums">
                      {totalPhrasalVerbsCount}
                    </dd>
                  </div>

                  <div className="flex flex-col-reverse items-center text-center max-sm:justify-end max-sm:min-w-0">
                    <dt className="text-[11px] max-sm:text-[10px] max-sm:leading-tight max-sm:whitespace-normal font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Idioms
                    </dt>
                    <dd className="font-headline text-xl max-sm:text-lg font-extrabold text-white leading-none tabular-nums">
                      {totalIdiomsCount}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Right Column: Chibi Astronaut Mascot */}
            <div className="relative shrink-0 hidden sm:flex items-center justify-center self-center md:self-auto md:pr-2 group/mascot">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-white/15 rounded-full blur-2xl scale-75 group-hover/mascot:scale-95 transition-transform duration-500 pointer-events-none"
              />
              <img
                src={astronautImg}
                alt="LexiconVocab Mascot"
                className="relative z-10 w-auto h-32 md:h-36 lg:h-40 object-contain select-none drop-shadow-xl transition-transform duration-300 ease-out group-hover/mascot:scale-105 group-hover/mascot:-translate-y-1"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* SEARCH TOOLBAR & POS FILTER PILLS (Đồng bộ chiều cao h-11) */}
      {/* ======================================================== */}
      <section
        /* Ghim cố định thanh tìm kiếm & bộ lọc khi cuộn danh sách dài trên cả PC lẫn điện thoại */
        className="sticky top-0 z-[35] bg-canvas-slate/95 backdrop-blur-md max-sm:px-4 px-6 lg:px-8 py-2.5 sm:py-3 flex flex-col gap-3"
      >
        {/* [MOBILE] max-sm:flex-nowrap max-sm:gap-1.5: gom tìm kiếm + dropdown từ loại + bộ lọc sắp xếp trên cùng 1 hàng */}
        <div className="flex flex-wrap max-sm:flex-nowrap lg:flex-nowrap items-center gap-2.5 max-sm:gap-1.5 lg:gap-3">
          {/* Search Input Bar - Đồng bộ chiều cao h-11 (44px) */}
          <div /* [MOBILE] max-sm:min-w-0: co giãn cạnh 2 dropdown trên cùng 1 hàng */ className="relative flex-1 min-w-[200px] max-sm:min-w-0 lg:max-w-[340px] h-11 flex items-center">
            <span className="material-symbols-outlined absolute left-3.5 max-sm:left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm && setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm từ vựng, pattern, collocation, nghĩa tiếng Việt..."
              className="w-full h-full pl-10 pr-9 max-sm:pl-9 max-sm:pr-7 bg-white border border-slate-200/90 rounded-xl text-xs outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all text-text-high-contrast placeholder:text-slate-400 shadow-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm && setSearchTerm('')}
                className="absolute right-3 max-sm:right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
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

          {/* POS Filter Pills (Ở giữa) - Đồng bộ chiều cao h-11 (44px) */}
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
      </section>

      {/* ======================================================== */}
      {/* DANH SÁCH TỪ VỰNG (CARD VIEW) + LAZY LOADING (Yêu cầu 3) */}
      {/* ======================================================== */}
      <section /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pt-1 flex flex-col gap-4">
        {isLoading && items.length === 0 ? (
          // Skeleton Loading lúc bắt đầu
          <div className="flex flex-col gap-4">
            {[1, 2, 3].map((sk) => (
              <div
                key={sk}
                className="p-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col gap-3 animate-pulse"
              >
                <div className="h-6 w-48 bg-slate-200 rounded-md" />
                <div className="h-4 w-72 bg-slate-100 rounded-md" />
                <div className="h-16 w-full bg-slate-50 rounded-xl" />
              </div>
            ))}
          </div>
        ) : displayItems.length > 0 ? (
          <div className="flex flex-col gap-4">
            {displayItems.map((item) => (
              <VocabCard
                key={item.id || item.word}
                vocab={item}
                vocabList={vocabList}
                onPronounce={onPronounce}
                onEdit={onEditVocab}
                onDelete={handleDeleteItem}
                onSelectRelatedWord={onSelectRelatedWord}
                onOpenRelatedGroup={onOpenRelatedGroup}
                onSelectReadingList={onSelectReadingList}
                onMergeCollocation={onMergeCollocation}
                showReadingList={true}
              />
            ))}

            {/* Bottom Sentinel Trigger cho Lazy Loading (Infinite Scroll) - Ẩn khi đang xem Thư mục Đã đánh dấu sao / Đã lưu */}
            {!isSpecialFolder && (
              <div ref={sentinelRef} className="py-4 flex items-center justify-center">
                {isLoadingMore && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-crimson-primary bg-white px-4 py-2 rounded-full border border-red-100 shadow-xs animate-pulse">
                    <span className="w-4 h-4 border-2 border-crimson-primary border-t-transparent rounded-full animate-spin" />
                    <span>Đang tải thêm từ vựng...</span>
                  </div>
                )}
                {!hasMore && items.length > 0 && (
                  <span className="text-[11px] text-text-muted italic">
                    Đã tải hết toàn bộ {items.length} từ vựng
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          // Empty State khi không có từ nào
          <div className="py-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200/80 shadow-xs p-8">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 ${
              activeSortBy === 'starred'
                ? 'bg-amber-50 text-amber-500'
                : activeSortBy === 'bookmarked'
                ? 'bg-surface-crimson-subtle text-crimson-primary'
                : 'bg-surface-crimson-subtle text-crimson-primary'
            }`}>
              <span className="material-symbols-outlined text-[32px]">
                {activeSortBy === 'starred'
                  ? 'star'
                  : activeSortBy === 'bookmarked'
                  ? 'bookmark'
                  : 'menu_book'}
              </span>
            </div>
            <p className="font-bold text-base text-text-high-contrast">
              {activeSortBy === 'starred'
                ? 'Chưa có từ vựng nào được đánh dấu sao'
                : activeSortBy === 'bookmarked'
                ? 'Chưa có từ vựng nào được lưu (Bookmark)'
                : searchTerm || (selectedPos && selectedPos !== 'all') || selectedCategory
                ? 'Không tìm thấy từ vựng nào phù hợp'
                : 'Chưa có từ vựng nào trong kho'}
            </p>
            <p className="text-xs text-text-muted max-w-md mt-1 mb-4 leading-relaxed">
              {activeSortBy === 'starred'
                ? 'Nhấn vào biểu tượng ngôi sao (☆) ở góc phải của bất kỳ thẻ từ vựng nào để đánh dấu các từ quan trọng bạn muốn ưu tiên học.'
                : activeSortBy === 'bookmarked'
                ? 'Nhấn vào biểu tượng bookmark (🔖) ở góc phải của bất kỳ thẻ từ vựng nào để lưu vào danh sách cần ôn tập.'
                : searchTerm || (selectedPos && selectedPos !== 'all') || selectedCategory
                ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc từ loại/chủ đề (Topic Vocabulary).'
                : 'Kho từ vựng của bạn đang trống. Hãy thêm các từ vựng mới để bắt đầu học tập và quản trị theo phương pháp Lexicon.'}
            </p>
            {activeSortBy === 'starred' || activeSortBy === 'bookmarked' ? (
              <button
                type="button"
                onClick={() => handleSortChange('newest')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Quay lại tất cả từ vựng</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs cursor-pointer active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>
                  {searchTerm || (selectedPos && selectedPos !== 'all') || selectedCategory
                    ? 'Thêm Từ Mới'
                    : 'Thêm Từ Đầu Tiên'}
                </span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
