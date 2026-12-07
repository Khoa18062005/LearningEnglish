import { useState, useMemo, useEffect } from 'react';
import astronautImg from '../../../assets/Chibi_PhiHanhGia.png';
import { getTopicIcon } from '../../../utils/topicIcons';

const VIEW_PREFS_STORAGE_KEY = 'lexiconvocab_topic_vocab_prefs_v1';

const SORT_OPTIONS = [
  { id: 'newest', label: 'Ngày tạo gần nhất', shortLabel: 'Gần nhất', icon: 'schedule' },
  { id: 'oldest', label: 'Ngày tạo xa nhất', shortLabel: 'Xa nhất', icon: 'history' },
  { id: 'az', label: 'A–Z', shortLabel: 'A–Z', icon: null, title: 'Sắp xếp theo thứ tự A → Z' },
  { id: 'za', label: 'Z–A', shortLabel: 'Z–A', icon: null, title: 'Sắp xếp theo thứ tự Z → A' },
];

const loadSavedSortBy = () => {
  try {
    const raw = localStorage.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return 'newest';
    const parsed = JSON.parse(raw);
    return SORT_OPTIONS.some((o) => o.id === parsed?.sortBy) ? parsed.sortBy : 'newest';
  } catch {
    return 'newest';
  }
};

// Trích xuất timestamp từ ISO date hoặc 8 ký tự đầu của MongoDB ObjectId
const parseTimestamp = (dateVal, idVal) => {
  if (dateVal) {
    const parsed = new Date(dateVal).getTime();
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  if (typeof idVal === 'string' && /^[a-f\d]{24}$/i.test(idVal)) {
    const seconds = parseInt(idVal.slice(0, 8), 16);
    if (!Number.isNaN(seconds) && seconds > 0) return seconds * 1000;
  }
  return 0;
};

export default function TopicVocabularyPage({
  categories = [],
  vocabList = [],
  onSelectCategory,
  onOpenAddCategoryModal,
  onOpenAddModal,
  onEditCategory,
  onDeleteCategory,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState(loadSavedSortBy);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_PREFS_STORAGE_KEY, JSON.stringify({ sortBy }));
    } catch {
      // ignore storage errors
    }
  }, [sortBy]);

  // Tính số lượng từ vựng và lấy mẫu từ cho từng chủ đề
  const topicsWithStats = useMemo(() => {
    return categories.map((cat) => {
      const catName = (cat.name || '').toLowerCase();
      const matchedVocabs = vocabList.filter((v) => {
        if (!v) return false;
        if (Array.isArray(v.categories)) {
          return v.categories.some((c) => {
            if (typeof c === 'string') return c.toLowerCase() === catName;
            if (c && c.name) return c.name.toLowerCase() === catName;
            return false;
          });
        }
        return false;
      });

      const vocabCount = matchedVocabs.length;

      return {
        ...cat,
        vocabCount,
      };
    });
  }, [categories, vocabList]);

  // Tổng số từ vựng duy nhất thuộc các chủ đề
  const totalVocabsInTopics = useMemo(() => {
    const uniqueVocabIds = new Set();
    vocabList.forEach((v) => {
      if (Array.isArray(v.categories) && v.categories.length > 0) {
        uniqueVocabIds.add(v.id || v.word);
      }
    });
    return uniqueVocabIds.size;
  }, [vocabList]);

  // Lọc và sắp xếp danh sách chủ đề
  const filteredAndSortedTopics = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    let result = topicsWithStats;

    if (term) {
      result = result.filter(
        (cat) =>
          (cat.name && cat.name.toLowerCase().includes(term)) ||
          (cat.description && cat.description.toLowerCase().includes(term))
      );
    }

    const sorted = [...result];
    switch (sortBy) {
      case 'oldest':
        sorted.sort(
          (a, b) =>
            (parseTimestamp(a.createdAt, a.id) - parseTimestamp(b.createdAt, b.id)) ||
            String(a.id || '').localeCompare(String(b.id || ''))
        );
        break;
      case 'az':
        sorted.sort((a, b) =>
          (a.name || '').localeCompare(b.name || '', 'vi', { sensitivity: 'base' })
        );
        break;
      case 'za':
        sorted.sort((a, b) =>
          (b.name || '').localeCompare(a.name || '', 'vi', { sensitivity: 'base' })
        );
        break;
      case 'newest':
      default:
        sorted.sort(
          (a, b) =>
            (parseTimestamp(b.createdAt, b.id) - parseTimestamp(a.createdAt, a.id)) ||
            String(b.id || '').localeCompare(String(a.id || ''))
        );
        break;
    }

    return sorted;
  }, [topicsWithStats, searchTerm, sortBy]);

  const formatDate = (dateString) => {
    if (!dateString) return '';
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('vi-VN');
    } catch {
      return '';
    }
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* 1. Red Hero Cover (Đồng bộ ngôn ngữ thiết kế với All Vocabulary) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#be1824] via-[#d3202b] to-[#b91622] shadow-lg shadow-red-950/10 border border-red-400/20 px-6 py-5 sm:px-8 sm:py-6 text-white">
        <div
          aria-hidden="true"
          className="absolute -left-16 -top-20 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -right-12 -bottom-20 w-72 h-72 bg-rose-200/10 rounded-full blur-3xl pointer-events-none"
        />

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
          <div className="flex flex-col gap-5 flex-1 min-w-0">
            <div className="flex flex-col gap-1.5">
              <h1 className="font-headline text-2xl sm:text-[26px] lg:text-[30px] font-extrabold text-white tracking-[-0.02em] leading-tight">
                Chủ đề từ vựng
              </h1>
              <p className="text-xs sm:text-sm text-rose-50/90 leading-relaxed max-w-2xl">
                Phân nhóm từ vựng theo lĩnh vực và ngữ cảnh học tập để dễ ôn tập và mở rộng vốn từ.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenAddCategoryModal}
                  className="h-10 px-4 rounded-xl bg-white hover:bg-rose-50 text-[#b91c1c] font-bold text-xs shadow-sm hover:shadow-md active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                >
                  <span className="material-symbols-outlined text-[18px] leading-none">add</span>
                  <span>Tạo chủ đề mới</span>
                </button>

                {onOpenAddModal && (
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="h-10 px-4 rounded-xl bg-slate-950/85 hover:bg-slate-950 text-white font-semibold text-xs border border-white/15 shadow-sm hover:shadow-md active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                  >
                    <span className="material-symbols-outlined text-[17px] leading-none">post_add</span>
                    <span>Thêm từ mới</span>
                  </button>
                )}
              </div>

              <div aria-hidden="true" className="hidden sm:block h-8 w-px bg-white/20 shrink-0" />

              <dl className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
                <div className="flex flex-col-reverse items-center text-center">
                  <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                    Chủ đề
                  </dt>
                  <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                    {categories.length}
                  </dd>
                </div>

                <div className="flex flex-col-reverse items-center text-center">
                  <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                    Từ trong chủ đề
                  </dt>
                  <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                    {totalVocabsInTopics}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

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

      {/* 2. Thanh tìm kiếm & sắp xếp cân đối (đồng bộ 100% với Word Families) */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1 min-w-0 h-11 flex items-center">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên chủ đề hoặc mô tả..."
            className="w-full h-full pl-10 pr-24 bg-white border border-slate-200/90 rounded-xl text-[13px] outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all text-slate-900 placeholder:text-slate-400 shadow-sm"
          />
          {searchTerm && (
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                {filteredAndSortedTopics.length} chủ đề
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

        <div
          role="group"
          aria-label="Sắp xếp chủ đề"
          className="flex items-center gap-1 p-1 h-11 bg-slate-100/95 rounded-xl border border-slate-200/80 shadow-sm shrink-0 overflow-x-auto no-scrollbar"
        >
          {SORT_OPTIONS.map((opt) => {
            const isActive = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                title={opt.title || opt.label}
                className={`h-full px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-slate-900 text-white font-bold border-slate-900 shadow-sm'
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
                <span className="hidden lg:inline">{opt.label}</span>
                <span className="lg:hidden">{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Lưới thẻ chủ đề */}
      {filteredAndSortedTopics.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-14 text-center max-w-xl mx-auto shadow-sm my-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-[26px]">
              {searchTerm ? 'search_off' : 'category'}
            </span>
          </div>
          <h3 className="font-headline text-base font-bold text-slate-900 mb-1.5">
            {searchTerm ? 'Không tìm thấy chủ đề phù hợp' : 'Chưa có chủ đề từ vựng nào'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto mb-5">
            {searchTerm
              ? `Không có chủ đề nào khớp với "${searchTerm}". Hãy thử từ khóa khác.`
              : 'Tạo chủ đề để gom nhóm từ vựng theo ngữ cảnh, lĩnh vực hoặc mục tiêu ôn tập.'}
          </p>
          {searchTerm ? (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              Xóa bộ lọc tìm kiếm
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAddCategoryModal}
              className="h-10 px-5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tạo chủ đề đầu tiên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAndSortedTopics.map((topic) => {
            const topicColor = topic.colorCode || '#E31E24';
            const createdLabel = formatDate(topic.createdAt);

            return (
              <div
                key={topic.id || topic.name}
                role="button"
                tabIndex={0}
                onClick={() => onSelectCategory && onSelectCategory(topic.name)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (onSelectCategory) onSelectCategory(topic.name);
                  }
                }}
                className="group relative bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 hover:shadow-md transition-all duration-200 p-5 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-primary/40"
              >
                {/* Phần trên: Biểu tượng chủ đề + Tên + Nút sửa/xóa + Mô tả */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      >
                        <span
                          className="material-symbols-outlined text-[19px]"
                          style={{ color: topicColor }}
                        >
                          {getTopicIcon(topic)}
                        </span>
                      </span>
                      <h3 className="font-headline text-base font-extrabold text-slate-900 group-hover:text-crimson-primary transition-colors truncate">
                        {topic.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5">
                      {onEditCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditCategory(topic);
                          }}
                          title="Chỉnh sửa chủ đề"
                          aria-label={`Chỉnh sửa chủ đề ${topic.name}`}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                      )}

                      {onDeleteCategory && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCategory(topic);
                          }}
                          title="Xóa chủ đề"
                          aria-label={`Xóa chủ đề ${topic.name}`}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {topic.description ? (
                    <p
                      className="text-xs text-slate-500 leading-relaxed line-clamp-2"
                      title={topic.description}
                    >
                      {topic.description}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic leading-relaxed line-clamp-2">
                      Chủ đề từ vựng chưa có mô tả.
                    </p>
                  )}
                </div>

                {/* Nút căn giữa "Vào học ngay" kèm hiệu ứng hover chuyển nền đen */}
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectCategory) onSelectCategory(topic.name);
                    }}
                    className="w-full h-10 px-4 rounded-xl bg-slate-50 border border-slate-200/90 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-200 group-hover:bg-slate-900 group-hover:border-slate-900 group-hover:text-white group-hover:shadow-sm active:scale-[0.98] cursor-pointer"
                  >
                    <span>Vào học ngay</span>
                    <span className="material-symbols-outlined text-[16px] transition-transform duration-200 group-hover:translate-x-1">
                      arrow_forward
                    </span>
                  </button>

                  {/* Phần chân thẻ: Số lượng từ + ngày tạo */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-700 tabular-nums">
                      {topic.vocabCount} từ vựng
                    </span>
                    {createdLabel && (
                      <span className="text-[11px] text-slate-400 truncate tabular-nums">
                        {createdLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
