import { useEffect, useMemo, useRef, useState } from 'react';
import DeleteOptionsModal from '../../../components/DeleteOptionsModal';
import AddStandalonePassageModal from '../components/AddStandalonePassageModal';
import { groupPassagesByMode } from '../utils/passageTaxonomy';

const GROUP_BY_OPTIONS = [
  { id: 'list', label: 'Danh sách', icon: 'newspaper' },
  { id: 'folder', label: 'Thư mục', icon: 'folder' },
  { id: 'exam', label: 'Phạm trù', icon: 'school' },
  { id: 'topic', label: 'Chủ đề', icon: 'sell' },
];

const SORT_OPTIONS = [
  { id: 'newest', label: 'Ngày tạo gần nhất', icon: 'schedule' },
  { id: 'most', label: 'Nhiều bài nhất', icon: 'layers' },
  { id: 'az', label: 'Tên A–Z', icon: 'sort_by_alpha' },
  { id: 'za', label: 'Tên Z–A', icon: 'sort_by_alpha' },
];

const VIEW_PREFS_STORAGE_KEY = 'lexiconvocab_reading_lists_view_prefs_v1';

const readSavedViewPrefs = () => {
  try {
    const raw = localStorage.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return { groupBy: 'list', sortBy: 'newest' };
    const parsed = JSON.parse(raw);
    const validGroup = GROUP_BY_OPTIONS.some((o) => o.id === parsed?.groupBy)
      ? parsed.groupBy
      : 'list';
    const validSort = SORT_OPTIONS.some((o) => o.id === parsed?.sortBy)
      ? parsed.sortBy
      : 'newest';
    return { groupBy: validGroup, sortBy: validSort };
  } catch {
    return { groupBy: 'list', sortBy: 'newest' };
  }
};

export default function ReadingListsOverviewPage({
  readingLists = [],
  noteFolders = [],
  onOpenPassage,
  onSelectReadingList,
  onNavigateToListVocabulary,
  onDeleteReadingTopic,
  onCreateStandalonePassage,
  onOpenRedeemShareCode,
}) {
  const initialPrefs = useMemo(() => readSavedViewPrefs(), []);
  const [searchTerm, setSearchTerm] = useState('');
  const [groupBy, setGroupBy] = useState(initialPrefs.groupBy); // 'list' | 'folder' | 'exam' | 'topic'
  const [sortBy, setSortBy] = useState(initialPrefs.sortBy);
  const [openMenu, setOpenMenu] = useState(null); // 'group' | 'sort' | null
  const [isAddPassageOpen, setIsAddPassageOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_PREFS_STORAGE_KEY, JSON.stringify({ groupBy, sortBy }));
    } catch {
      // localStorage có thể bị chặn; bỏ qua
    }
  }, [groupBy, sortBy]);
  const [deleteTopicModal, setDeleteTopicModal] = useState({
    isOpen: false,
    key: 0,
    topicName: '',
    passageCount: 0,
    isLoading: false,
  });

  const groupMenuRef = useRef(null);
  const sortMenuRef = useRef(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e) => {
      if (
        openMenu === 'group' &&
        groupMenuRef.current &&
        !groupMenuRef.current.contains(e.target)
      ) {
        setOpenMenu(null);
      }
      if (
        openMenu === 'sort' &&
        sortMenuRef.current &&
        !sortMenuRef.current.contains(e.target)
      ) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const currentGroupOption =
    GROUP_BY_OPTIONS.find((opt) => opt.id === groupBy) || GROUP_BY_OPTIONS[0];
  const currentSortOption =
    SORT_OPTIONS.find((opt) => opt.id === sortBy) || SORT_OPTIONS[0];

  const allGroups = useMemo(
    () => groupPassagesByMode({ readingLists, noteFolders, groupBy }),
    [readingLists, noteFolders, groupBy]
  );

  const groupsToDisplay = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const filtered = allGroups
      .map((group) => {
        if (!q) {
          return { ...group, visiblePassages: group.passages };
        }

        const groupMatches =
          group.title.toLowerCase().includes(q) ||
          (group.subtitle || '').toLowerCase().includes(q);

        const matchingPassages = group.passages.filter((p) => {
          if (groupMatches) return true;
          return (
            p.title.toLowerCase().includes(q) ||
            p.plainText.toLowerCase().includes(q) ||
            p.listTitle.toLowerCase().includes(q) ||
            p.folderName.toLowerCase().includes(q) ||
            (p.examCategory || '').toLowerCase().includes(q) ||
            (p.topics || []).some((t) => t.toLowerCase().includes(q))
          );
        });

        if (matchingPassages.length === 0) return null;
        return { ...group, visiblePassages: matchingPassages };
      })
      .filter(Boolean);

    const sorted = [...filtered];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => {
        if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
        if (b.latestAt !== a.latestAt) return b.latestAt - a.latestAt;
        return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' });
      });
    } else if (sortBy === 'most') {
      sorted.sort((a, b) => {
        if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
        if (b.passageCount !== a.passageCount) return b.passageCount - a.passageCount;
        return b.latestAt - a.latestAt;
      });
    } else if (sortBy === 'az') {
      sorted.sort((a, b) => {
        if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
        return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' });
      });
    } else if (sortBy === 'za') {
      sorted.sort((a, b) => {
        if (a.isFallback !== b.isFallback) return a.isFallback ? 1 : -1;
        return b.title.localeCompare(a.title, 'vi', { sensitivity: 'base' });
      });
    }

    return sorted;
  }, [allGroups, searchTerm, sortBy]);

  return (
    <div className="flex flex-col w-full pb-16 relative">
      {/* ======================================================== */}
      {/* SEARCH + 2 DROPDOWNS (XEM THEO & SẮP XẾP)                */}
      {/* ======================================================== */}
      <section className="sticky top-0 z-[35] bg-canvas-slate/95 backdrop-blur-md max-sm:px-4 px-6 lg:px-8 py-3.5 sm:py-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Thanh tìm kiếm */}
          <div className="relative flex-1 min-w-0 h-11 flex items-center">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo tên danh sách, thư mục, phạm trù (IELTS, TOEIC...), chủ đề hoặc nội dung..."
              className={`w-full h-full pl-10 ${searchTerm ? 'pr-24' : 'pr-4'} bg-white border border-slate-200/90 rounded-xl text-[13px] outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all text-slate-900 placeholder:text-slate-400 shadow-2xs`}
            />
            {searchTerm && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                  {groupsToDisplay.length} nhóm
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

          {/* 2 Menu Dropdown: Xem theo & Sắp xếp */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Dropdown 1: Xem theo */}
            <div className="relative flex-1 md:flex-none" ref={groupMenuRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'group' ? null : 'group'))}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'group'}
                className={`w-full md:w-[200px] h-11 px-3.5 rounded-xl bg-white border text-xs font-bold inline-flex items-center justify-between gap-2 transition-all cursor-pointer shadow-2xs ${
                  openMenu === 'group'
                    ? 'border-crimson-primary ring-2 ring-crimson-primary/15 text-slate-900'
                    : 'border-slate-200/90 hover:border-slate-300 text-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">
                    {currentGroupOption.icon}
                  </span>
                  <span className="text-slate-400 font-semibold hidden sm:inline">Xem theo:</span>
                  <span className="truncate">{currentGroupOption.label}</span>
                </span>
                <span
                  className={`material-symbols-outlined text-[18px] text-slate-400 transition-transform duration-150 shrink-0 ${
                    openMenu === 'group' ? 'rotate-180 text-crimson-primary' : ''
                  }`}
                >
                  expand_more
                </span>
              </button>

              {openMenu === 'group' && (
                <div
                  role="listbox"
                  aria-label="Chọn chế độ xem theo"
                  className="absolute right-0 top-full mt-1.5 w-full min-w-[192px] bg-white rounded-xl border border-slate-200 shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  {GROUP_BY_OPTIONS.map((opt) => {
                    const isActive = groupBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          setGroupBy(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`w-full px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-crimson-primary text-white font-bold'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[16px] ${
                              isActive ? 'text-white' : 'text-slate-400'
                            }`}
                          >
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {isActive && (
                          <span className="material-symbols-outlined text-[15px] shrink-0">check</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dropdown 2: Bộ lọc sắp xếp */}
            <div className="relative flex-1 md:flex-none" ref={sortMenuRef}>
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'sort' ? null : 'sort'))}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'sort'}
                className={`w-full md:w-[244px] h-11 px-3.5 rounded-xl bg-white border text-xs font-bold inline-flex items-center justify-between gap-2 transition-all cursor-pointer shadow-2xs ${
                  openMenu === 'sort'
                    ? 'border-slate-900 ring-2 ring-slate-900/10 text-slate-900'
                    : 'border-slate-200/90 hover:border-slate-300 text-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[16px] text-slate-500 shrink-0">
                    {currentSortOption.icon}
                  </span>
                  <span className="text-slate-400 font-semibold hidden sm:inline">Sắp xếp:</span>
                  <span className="truncate">{currentSortOption.label}</span>
                </span>
                <span
                  className={`material-symbols-outlined text-[18px] text-slate-400 transition-transform duration-150 shrink-0 ${
                    openMenu === 'sort' ? 'rotate-180 text-slate-900' : ''
                  }`}
                >
                  expand_more
                </span>
              </button>

              {openMenu === 'sort' && (
                <div
                  role="listbox"
                  aria-label="Chọn cách sắp xếp"
                  className="absolute right-0 top-full mt-1.5 w-full min-w-[208px] bg-white rounded-xl border border-slate-200 shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const isActive = sortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          setSortBy(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`w-full px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white font-bold'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`material-symbols-outlined text-[16px] ${
                              isActive ? 'text-white' : 'text-slate-400'
                            }`}
                          >
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {isActive && (
                          <span className="material-symbols-outlined text-[15px] shrink-0">check</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Nút (+) thêm bài đọc riêng lẻ kèm câu hỏi */}
            {onCreateStandalonePassage && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setIsAddPassageOpen(true);
                }}
                className="h-11 w-11 sm:w-auto sm:px-3.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
                title="Thêm bài đọc riêng lẻ (kèm câu hỏi)"
                aria-label="Thêm bài đọc riêng lẻ"
              >
                <span className="material-symbols-outlined text-[20px]">add</span>
                <span className="hidden sm:inline">Thêm bài đọc</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* GRID OF READING GROUP CARDS                              */}
      {/* ======================================================== */}
      <section className="max-sm:px-4 px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {groupsToDisplay.length === 0 ? (
          <div className="col-span-full py-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs px-6">
            <div className="w-12 h-12 rounded-2xl bg-crimson-primary text-white flex items-center justify-center mb-3 shadow-xs">
              <span className="material-symbols-outlined text-[24px]">
                {searchTerm.trim() ? 'search_off' : 'newspaper'}
              </span>
            </div>
            <p className="font-headline font-bold text-base text-slate-900">
              {searchTerm.trim()
                ? `Không tìm thấy bài đọc nào khớp "${searchTerm.trim()}"`
                : 'Chưa có bài đọc nào trong các danh sách từ vựng'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mt-1 mb-5 leading-relaxed">
              {searchTerm.trim()
                ? 'Thử tìm theo tên danh sách, phạm trù (IELTS, TOEIC...), chủ đề hoặc nội dung khác.'
                : 'Khi bạn thêm bài đọc (văn bản hoặc hình ảnh) vào bất kỳ danh sách từ vựng nào trong List Vocabulary, tất cả sẽ được tổng hợp gọn gàng tại đây.'}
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
              {onCreateStandalonePassage && (
                <button
                  type="button"
                  onClick={() => setIsAddPassageOpen(true)}
                  className="px-4 py-2 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Thêm bài đọc riêng lẻ</span>
                </button>
              )}
              {onNavigateToListVocabulary && (
                <button
                  type="button"
                  onClick={onNavigateToListVocabulary}
                  className={`px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    onCreateStandalonePassage
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      : 'bg-crimson-primary hover:bg-crimson-dark text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">menu_book</span>
                  <span>Đi tới List Vocabulary</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          groupsToDisplay.map((group) => (
            <ReadingGroupCard
              key={group.id}
              group={group}
              groupBy={groupBy}
              onOpenPassage={onOpenPassage}
              onSelectReadingList={onSelectReadingList}
              onRequestDeleteTopic={
                onDeleteReadingTopic
                  ? (topicName, passageCount) =>
                      setDeleteTopicModal((prev) => ({
                        isOpen: true,
                        key: prev.key + 1,
                        topicName,
                        passageCount,
                        isLoading: false,
                      }))
                  : undefined
              }
            />
          ))
        )}
      </section>

      {/* Hộp thoại xác nhận xóa chủ đề bài đọc (Chỉ xóa chủ đề / Xóa hẳn bài đọc bên trong) */}
      <DeleteOptionsModal
        key={deleteTopicModal.key}
        isOpen={deleteTopicModal.isOpen}
        title={`Xóa chủ đề "${deleteTopicModal.topicName}"`}
        summary={`Chủ đề này hiện đang gắn cho ${deleteTopicModal.passageCount} bài đọc. Chọn cách xử lý bên dưới:`}
        defaultValue="TOPIC_ONLY"
        isLoading={deleteTopicModal.isLoading}
        options={[
          {
            value: 'TOPIC_ONLY',
            label: 'Chỉ xóa chủ đề',
            description:
              'Gỡ nhãn chủ đề này khỏi các bài đọc. Những bài không còn chủ đề nào sẽ chuyển sang mục "Chưa gắn chủ đề".',
            confirmText: 'Chỉ xóa chủ đề',
          },
          {
            value: 'TOPIC_AND_PASSAGES',
            label: 'Xóa hẳn bài đọc bên trong',
            description: `Xóa vĩnh viễn ${deleteTopicModal.passageCount} bài đọc (kèm câu hỏi nếu có) thuộc chủ đề này. Không thể hoàn tác.`,
            confirmText: 'Xóa hẳn bài đọc',
            danger: true,
          },
        ]}
        onClose={() =>
          setDeleteTopicModal((prev) => ({ ...prev, isOpen: false, isLoading: false }))
        }
        onConfirm={async (mode) => {
          if (!onDeleteReadingTopic || deleteTopicModal.isLoading) return;
          setDeleteTopicModal((prev) => ({ ...prev, isLoading: true }));
          try {
            await onDeleteReadingTopic(deleteTopicModal.topicName, mode);
            setDeleteTopicModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
          } catch {
            setDeleteTopicModal((prev) => ({ ...prev, isLoading: false }));
          }
        }}
      />
      {/* Modal thêm bài đọc mới (gắn vào danh sách từ vựng hoặc lưu riêng lẻ) kèm câu hỏi */}
      {onCreateStandalonePassage && (
        <AddStandalonePassageModal
          isOpen={isAddPassageOpen}
          onClose={() => setIsAddPassageOpen(false)}
          onSave={onCreateStandalonePassage}
          existingLists={readingLists}
          noteFolders={noteFolders}
          onOpenRedeemShareCode={onOpenRedeemShareCode}
        />
      )}
    </div>
  );
}

function ReadingGroupCard({
  group,
  groupBy,
  onOpenPassage,
  onSelectReadingList,
  onRequestDeleteTopic,
}) {
  const passages = group.visiblePassages || group.passages;
  const canOpenList = groupBy === 'list' && group.listId && onSelectReadingList;
  const canDeleteTopic = groupBy === 'topic' && !group.isFallback && Boolean(onRequestDeleteTopic);

  return (
    <article className="bg-white rounded-2xl border border-slate-200/85 hover:border-slate-300 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_28px_-6px_rgba(15,23,42,0.09)] transition-all p-5 flex flex-col gap-3.5 group">
      {/* Header thẻ nhóm */}
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-2xs ${
              group.isFallback ? 'bg-slate-700' : 'bg-crimson-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{group.icon}</span>
          </div>

          <div className="min-w-0 flex-1">
            {canOpenList ? (
              <button
                type="button"
                onClick={() => onSelectReadingList(group.listId)}
                title={`Mở danh sách "${group.title}"`}
                className="font-headline font-extrabold text-[16px] tracking-tight truncate text-slate-900 hover:text-crimson-primary transition-colors cursor-pointer text-left block max-w-full"
              >
                {group.title}
              </button>
            ) : (
              <h3
                title={group.title}
                className="font-headline font-extrabold text-[16px] tracking-tight truncate text-slate-900"
              >
                {group.title}
              </h3>
            )}

            {group.subtitle && (
              <p className="mt-0.5 text-[11px] text-slate-400 truncate">{group.subtitle}</p>
            )}
          </div>
        </div>

        {canOpenList && (
          <button
            type="button"
            onClick={() => onSelectReadingList(group.listId)}
            title={`Mở danh sách "${group.title}"`}
            aria-label={`Mở danh sách ${group.title}`}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]">open_in_new</span>
          </button>
        )}

        {canDeleteTopic && (
          <button
            type="button"
            onClick={() => onRequestDeleteTopic(group.title, group.passageCount)}
            title={`Xóa chủ đề "${group.title}"`}
            aria-label={`Xóa chủ đề ${group.title}`}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-crimson-primary flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]">delete</span>
          </button>
        )}
      </div>

      {/* Danh sách các bài đọc (giới hạn hiển thị 3 bài, phần còn lại cuộn dọc) */}
      <div className="flex flex-col gap-2 max-h-[214px] overflow-y-auto custom-scrollbar pr-0.5">
        {passages.map((p, idx) => (
          <div
            key={p.key || p.id}
            role="button"
            tabIndex={0}
            onClick={() => {
              if (onOpenPassage) {
                onOpenPassage(p.listId, p.realId);
              } else if (onSelectReadingList) {
                onSelectReadingList(p.listId);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (onOpenPassage) {
                  onOpenPassage(p.listId, p.realId);
                } else if (onSelectReadingList) {
                  onSelectReadingList(p.listId);
                }
              }
            }}
            title={`Mở bài đọc "${p.title}" trong ${p.listTitle}`}
            className="relative overflow-hidden isolate px-3 py-2.5 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-200/75 hover:border-slate-300 hover:shadow-2xs transition-all flex flex-col gap-1 cursor-pointer group/item shrink-0"
          >
            {/* Ảnh xem trước mờ nhẹ ở mép phải cho bài đọc dạng hình ảnh */}
            {p.imageOnly && (typeof p.images?.[0] === 'string' ? p.images[0] : p.images?.[0]?.url) && (
              <img
                src={typeof p.images[0] === 'string' ? p.images[0] : p.images[0].url}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                loading="lazy"
                className="pointer-events-none select-none absolute inset-y-0 right-0 w-[40%] h-full object-cover opacity-35 group-hover/item:opacity-50 transition-opacity duration-300 -z-10 [mask-image:linear-gradient(to_left,black_18%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_left,black_18%,transparent_96%)]"
              />
            )}

            <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="w-5 h-5 rounded-md bg-slate-900 group-hover/item:bg-crimson-primary text-white font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums transition-colors">
                  {groupBy === 'list' ? p.index + 1 : idx + 1}
                </span>
                <span className="text-[13px] font-bold text-slate-900 group-hover/item:text-crimson-primary transition-colors truncate">
                  {p.title}
                </span>
              </div>

              {groupBy !== 'exam' && p.examCategory && (
                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold tracking-wide shrink-0">
                  {p.examCategory}
                </span>
              )}
            </div>

            {groupBy !== 'list' ? (
              <p className="relative z-10 text-[11px] text-slate-500 truncate leading-snug">
                {p.listTitle}
                {p.folderName ? ` · ${p.folderName}` : ''}
              </p>
            ) : p.imageOnly ? (
              <p className="relative z-10 text-[11.5px] text-slate-500 flex items-center gap-1 leading-snug">
                <span className="material-symbols-outlined text-[13px] text-slate-400">image</span>
                <span>Bài đọc hình ảnh ({p.images.length} ảnh)</span>
              </p>
            ) : p.plainText ? (
              <p className="relative z-10 text-[11.5px] text-slate-500 line-clamp-1 leading-snug">
                {p.plainText}
              </p>
            ) : (
              <p className="relative z-10 text-[11px] text-slate-400 italic leading-snug">
                Chưa có nội dung bài đọc
              </p>
            )}
          </div>
        ))}
      </div>
    </article>
  );
}
