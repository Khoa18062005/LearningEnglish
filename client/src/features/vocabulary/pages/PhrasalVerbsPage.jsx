import { useEffect, useMemo, useState } from 'react';
import { toDisplayImageUrl } from '../../../utils/imageUrl';
import {
  groupPhrasalVerbsByRoot,
  splitPhrasalVerbDisplay,
} from '../../../utils/phrasalVerbGrouper';

const SORT_OPTIONS = [
  { id: 'newest', label: 'Ngày tạo gần nhất', icon: 'schedule' },
  { id: 'most', label: 'Nhiều cụm nhất', icon: 'layers' },
  { id: 'az', label: 'A–Z', title: 'Sắp xếp A–Z theo động từ gốc' },
  { id: 'za', label: 'Z–A', title: 'Sắp xếp Z–A theo động từ gốc' },
];

const VIEW_PREFS_STORAGE_KEY = 'lexiconvocab_phrasal_verbs_prefs_v1';

const readSavedPrefs = () => {
  try {
    const raw = localStorage.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return { sortBy: 'newest', minCountFilter: 'all' };
    const parsed = JSON.parse(raw);
    const validSort = SORT_OPTIONS.some((o) => o.id === parsed?.sortBy)
      ? parsed.sortBy
      : 'newest';
    const validFilter = parsed?.minCountFilter === 'multi' ? 'multi' : 'all';
    return { sortBy: validSort, minCountFilter: validFilter };
  } catch {
    return { sortBy: 'newest', minCountFilter: 'all' };
  }
};

export default function PhrasalVerbsPage({
  vocabList = [],
  onOpenAddModal,
  onSelectVocab,
  onStartFlashcard,
  onStartQuiz,
}) {
  const initialPrefs = useMemo(() => readSavedPrefs(), []);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState(initialPrefs.sortBy);
  const [minCountFilter, setMinCountFilter] = useState(initialPrefs.minCountFilter); // 'all' | 'multi'

  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_PREFS_STORAGE_KEY,
        JSON.stringify({ sortBy, minCountFilter })
      );
    } catch {
      // ignore
    }
  }, [sortBy, minCountFilter]);

  const allGroups = useMemo(
    () => groupPhrasalVerbsByRoot(vocabList),
    [vocabList]
  );

  const multiCount = useMemo(
    () => allGroups.filter((g) => g.count >= 2).length,
    [allGroups]
  );

  const groupsToDisplay = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = allGroups.filter((group) => {
      if (minCountFilter === 'multi' && group.count < 2) return false;
      if (!q) return true;
      if (group.rootVerb.toLowerCase().includes(q)) return true;
      return group.items.some(
        (item) =>
          (item.phrase || '').toLowerCase().includes(q) ||
          (item.meaning || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => {
        if (b.latestCreatedAt !== a.latestCreatedAt) {
          return b.latestCreatedAt - a.latestCreatedAt;
        }
        return a.rootVerb.localeCompare(b.rootVerb, 'en', { sensitivity: 'base' });
      });
    } else if (sortBy === 'most') {
      sorted.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (b.latestCreatedAt !== a.latestCreatedAt) {
          return b.latestCreatedAt - a.latestCreatedAt;
        }
        return a.rootVerb.localeCompare(b.rootVerb, 'en', { sensitivity: 'base' });
      });
    } else if (sortBy === 'az') {
      sorted.sort((a, b) =>
        a.rootVerb.localeCompare(b.rootVerb, 'en', { sensitivity: 'base' })
      );
    } else if (sortBy === 'za') {
      sorted.sort((a, b) =>
        b.rootVerb.localeCompare(a.rootVerb, 'en', { sensitivity: 'base' })
      );
    }

    return sorted;
  }, [allGroups, searchTerm, sortBy, minCountFilter]);

  const showMultiFilterToggle = allGroups.length > 0 && multiCount > 0 && multiCount < allGroups.length;

  return (
    <div className="flex flex-col w-full pb-16 relative">
      {/* ======================================================== */}
      {/* SEARCH, FILTER & SORT TOOLBAR (Đồng bộ h-11, không banner) */}
      {/* ======================================================== */}
      <section
        /* Ghim cố định thanh tìm kiếm & bộ lọc khi cuộn danh sách dài trên cả PC lẫn điện thoại */
        className="sticky top-0 z-[35] bg-canvas-slate/95 backdrop-blur-md max-sm:px-4 px-6 lg:px-8 py-3.5 sm:py-4"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 max-sm:gap-2.5">
          {/* Thanh tìm kiếm */}
          {/* [MOBILE] max-lg:flex-none max-lg:w-full: tránh flex-1 trong flex-col làm xẹp chiều cao h-11 của ô tìm kiếm */}
          <div className="relative flex-1 max-lg:flex-none max-lg:w-full min-w-0 h-11 flex items-center">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo động từ gốc (pick, take...), cụm phrasal verb hoặc nghĩa tiếng Việt..."
              className={`w-full h-full pl-10 ${searchTerm ? 'pr-24' : 'pr-24 max-lg:pr-4'} bg-white border border-slate-200/90 rounded-xl text-[13px] outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10 transition-all text-slate-900 placeholder:text-slate-400 shadow-2xs`}
            />
            {searchTerm && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                  {groupsToDisplay.length} gốc
                </span>
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                  title="Xóa từ khóa"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0 max-sm:w-full">
            {/* Bộ lọc nhanh Tất cả / Từ 2 cụm */}
            {showMultiFilterToggle && (
              <div
                role="group"
                aria-label="Lọc số lượng cụm"
                className="flex items-center gap-1 p-1 h-11 bg-slate-100/95 rounded-xl border border-slate-200/80 shadow-2xs shrink-0 max-sm:w-full"
              >
                <button
                  type="button"
                  onClick={() => setMinCountFilter('all')}
                  className={`h-full px-2.5 rounded-lg text-xs inline-flex items-center justify-center whitespace-nowrap border transition-all duration-150 cursor-pointer max-sm:flex-1 ${
                    minCountFilter === 'all'
                      ? 'bg-teal-600 text-white font-bold border-teal-600 shadow-xs'
                      : 'border-transparent text-slate-600 font-medium hover:text-slate-950 hover:bg-slate-200/75'
                  }`}
                >
                  Tất cả ({allGroups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMinCountFilter('multi')}
                  className={`h-full px-2.5 rounded-lg text-xs inline-flex items-center justify-center whitespace-nowrap border transition-all duration-150 cursor-pointer max-sm:flex-1 ${
                    minCountFilter === 'multi'
                      ? 'bg-teal-600 text-white font-bold border-teal-600 shadow-xs'
                      : 'border-transparent text-slate-600 font-medium hover:text-slate-950 hover:bg-slate-200/75'
                  }`}
                >
                  ≥ 2 cụm ({multiCount})
                </button>
              </div>
            )}

            {/* Bộ lọc sắp xếp */}
            <div
              role="group"
              aria-label="Sắp xếp cụm Phrasal Verb"
              className="flex items-center gap-1 p-1 h-11 bg-slate-100/95 rounded-xl border border-slate-200/80 shadow-2xs shrink-0 overflow-x-auto no-scrollbar max-sm:w-full"
            >
              {SORT_OPTIONS.map((opt) => {
                const isActive = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    title={opt.title || opt.label}
                    className={`h-full px-3 max-sm:px-2 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 max-sm:gap-1 whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 max-sm:flex-auto ${
                      isActive
                        ? 'bg-slate-900 text-white font-bold border-slate-900 shadow-xs'
                        : 'border-transparent text-slate-600 font-medium hover:text-slate-950 hover:bg-slate-200/75'
                    }`}
                  >
                    {opt.icon && (
                      <span
                        className={`material-symbols-outlined text-[15px] ${
                          isActive ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* GRID OF PHRASAL VERB ROOT CLUSTERS                       */}
      {/* ======================================================== */}
      <section /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {groupsToDisplay.length === 0 ? (
          <div className="col-span-full py-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs px-6">
            <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center mb-3 shadow-xs">
              <span className="material-symbols-outlined text-[24px]">
                {searchTerm.trim() ? 'search_off' : 'extension'}
              </span>
            </div>
            <p className="font-headline font-bold text-base text-slate-900">
              {searchTerm.trim()
                ? `Không tìm thấy cụm Phrasal Verb nào khớp "${searchTerm.trim()}"`
                : minCountFilter === 'multi'
                ? 'Chưa có động từ gốc nào có từ 2 cụm Phrasal Verb trở lên'
                : 'Chưa có cụm Phrasal Verb nào'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mt-1 mb-5 leading-relaxed">
              {searchTerm.trim()
                ? 'Thử tìm theo động từ gốc (ví dụ: pick, take, get) hoặc xóa bộ lọc tìm kiếm.'
                : minCountFilter === 'multi'
                ? 'Hãy chuyển sang "Tất cả" hoặc thêm thêm các cụm cùng động từ gốc (ví dụ: pick up, pick on, pick at).'
                : 'Khi bạn thêm các thẻ từ loại Phrasal Verb (như pick up, pick on, pick at), hệ thống sẽ tự động gom chúng theo động từ gốc tại đây.'}
            </p>
            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              {searchTerm.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Xóa tìm kiếm
                </button>
              )}
              {minCountFilter === 'multi' && (
                <button
                  type="button"
                  onClick={() => setMinCountFilter('all')}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Xem tất cả ({allGroups.length})
                </button>
              )}
              {onOpenAddModal && (
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Thêm Phrasal Verb mới</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          groupsToDisplay.map((group) => (
            <PhrasalVerbGroupCard
              key={group.rootVerb}
              group={group}
              onSelectVocab={onSelectVocab}
              onStartFlashcard={onStartFlashcard}
              onStartQuiz={onStartQuiz}
            />
          ))
        )}
      </section>
    </div>
  );
}

function PhrasalVerbGroupCard({ group, onSelectVocab, onStartFlashcard, onStartQuiz }) {
  const [failedImageUrls, setFailedImageUrls] = useState({});

  // Danh sách thẻ thực tế (khử trùng theo id) để mở Flashcard cụm này
  const flashcardWords = useMemo(() => {
    const seen = new Set();
    const list = [];
    group.items.forEach((item) => {
      if (!item.vocab) return;
      const key = String(item.vocab.id || item.vocab.word);
      if (seen.has(key)) return;
      seen.add(key);
      list.push(item.vocab);
    });
    return list;
  }, [group.items]);

  return (
    <article className="bg-white rounded-2xl border border-slate-200/85 hover:border-slate-300 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_28px_-6px_rgba(15,23,42,0.09)] transition-all p-5 flex flex-col gap-3.5 group">
      {/* Header: Động từ gốc + số lượng cụm + nút xem Verb gốc / Flashcard */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
            <span className="material-symbols-outlined text-[18px]">extension</span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {group.baseVerbVocab && onSelectVocab ? (
              <button
                type="button"
                onClick={() => onSelectVocab(group.baseVerbVocab)}
                title={`Mở thẻ động từ gốc "${group.baseVerbVocab.word}" (Verb)`}
                className="font-headline font-extrabold text-[17px] tracking-tight truncate text-slate-900 hover:text-teal-700 transition-colors cursor-pointer text-left"
              >
                {group.rootVerb}
              </button>
            ) : (
              <span
                className="font-headline font-extrabold text-[17px] tracking-tight truncate text-slate-900"
                title={group.rootVerb}
              >
                {group.rootVerb}
              </span>
            )}

            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 tabular-nums shrink-0">
              {group.count} cụm
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {group.baseVerbVocab && onSelectVocab && (
            <button
              type="button"
              onClick={() => onSelectVocab(group.baseVerbVocab)}
              title={`Xem thẻ động từ gốc "${group.baseVerbVocab.word}"`}
              className="h-7 px-2 rounded-lg text-[10px] font-bold uppercase tracking-wide bg-crimson-primary text-white hover:bg-crimson-dark transition-colors cursor-pointer shrink-0 shadow-2xs"
            >
              Verb
            </button>
          )}

          {onStartFlashcard && flashcardWords.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onStartFlashcard(flashcardWords, `Phrasal Verbs — ${group.rootVerb}`)
              }
              title={`Luyện Flashcard cụm "${group.rootVerb}" (${flashcardWords.length} thẻ)`}
              aria-label={`Luyện Flashcard cụm ${group.rootVerb}`}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]">style</span>
            </button>
          )}

          {onStartQuiz && flashcardWords.length > 0 && (
            <button
              type="button"
              onClick={(e) =>
                onStartQuiz(flashcardWords, `Phrasal Verbs — ${group.rootVerb}`, e)
              }
              title={`Làm bài Quiz cụm "${group.rootVerb}" (${flashcardWords.length} từ)`}
              aria-label={`Làm bài Quiz cụm ${group.rootVerb}`}
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-surface-crimson-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]">quiz</span>
            </button>
          )}
        </div>
      </div>

      {/* Danh sách các cụm Phrasal Verb trong nhóm */}
      <div className="flex flex-col gap-2 flex-1">
        {group.items.map((item) => {
          const rawImageUrl = toDisplayImageUrl(item.imageUrl);
          const itemImageUrl =
            rawImageUrl && !failedImageUrls[rawImageUrl] ? rawImageUrl : '';
          const { prefix, verbPart, restPart } = splitPhrasalVerbDisplay(item.phrase);

          return (
            <div
              key={item.key}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (item.vocab && onSelectVocab) {
                  onSelectVocab(item.vocab);
                }
              }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && item.vocab && onSelectVocab) {
                  e.preventDefault();
                  onSelectVocab(item.vocab);
                }
              }}
              title={`Bấm để xem chi tiết "${item.phrase}"`}
              className="relative overflow-hidden isolate px-3 py-2.5 rounded-xl bg-slate-50/80 hover:bg-teal-50/45 border border-slate-200/75 hover:border-teal-300/80 transition-all flex flex-col gap-1 cursor-pointer group/item"
            >
              {/* Ảnh minh họa mờ dần ở mép phải từng cụm (đồng bộ WordFamiliesPage) */}
              {itemImageUrl && (
                <img
                  src={itemImageUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() =>
                    setFailedImageUrls((prev) => ({ ...prev, [rawImageUrl]: true }))
                  }
                  className="pointer-events-none select-none absolute inset-y-0 right-0 w-[48%] h-full object-cover opacity-80 group-hover/item:opacity-95 transition-opacity duration-300 -z-10 [mask-image:linear-gradient(to_left,black_18%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_left,black_18%,transparent_96%)]"
                />
              )}

              <div className="relative z-10 flex items-center gap-1.5 min-w-0">
                <span className="text-[13.5px] leading-snug truncate">
                  {prefix && (
                    <span className="text-slate-400 font-medium">{prefix}</span>
                  )}
                  <span className="font-bold text-slate-900 group-hover/item:text-slate-950">
                    {verbPart}
                  </span>
                  {restPart && (
                    <span className="font-extrabold text-teal-700"> {restPart}</span>
                  )}
                </span>
              </div>

              {item.meaning ? (
                <p className="relative z-10 text-[11.5px] text-slate-500 line-clamp-1 leading-snug">
                  {item.meaning}
                </p>
              ) : (
                <p className="relative z-10 text-[11px] text-slate-400 italic leading-snug">
                  Chưa cập nhật nghĩa
                </p>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}
