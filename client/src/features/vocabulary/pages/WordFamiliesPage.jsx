import React, { useMemo, useState, useEffect } from 'react';
import { scanUnassignedWordFamilyClusters } from '../../../utils/wordFamilyMatcher';
import { toDisplayImageUrl } from '../../../utils/imageUrl';

// Local storage key for persisting custom representative root word and member ordering
const STORAGE_KEY = 'lexiconvocab_family_config';
const LEGACY_STORAGE_KEY = 'linearvocab_family_config';

const SORT_OPTIONS = [
  { id: 'newest', label: 'Ngày tạo gần nhất', shortLabel: 'Gần nhất', icon: 'schedule' },
  { id: 'oldest', label: 'Ngày tạo xa nhất', shortLabel: 'Xa nhất', icon: 'history' },
  { id: 'az', label: 'A–Z', shortLabel: 'A–Z', icon: null, title: 'Sắp xếp theo thứ tự A → Z' },
  { id: 'za', label: 'Z–A', shortLabel: 'Z–A', icon: null, title: 'Sắp xếp theo thứ tự Z → A' },
];

const SORT_STORAGE_KEY = 'lexiconvocab_word_families_sort_v1';

const readSavedSort = () => {
  try {
    const saved = localStorage.getItem(SORT_STORAGE_KEY);
    return SORT_OPTIONS.some((o) => o.id === saved) ? saved : 'newest';
  } catch {
    return 'newest';
  }
};

const loadSavedConfig = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
};

const saveConfigToStorage = (config) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Cannot save family config to localStorage', e);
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

const getPosSolidClass = (pos) => {
  const normalized = (pos || '').toLowerCase();
  if (normalized === 'n' || normalized === 'noun') return 'bg-blue-600 text-white';
  if (normalized === 'v' || normalized === 'verb') return 'bg-crimson-primary text-white';
  if (normalized === 'adj' || normalized === 'adjective') return 'bg-emerald-600 text-white';
  if (normalized === 'adv' || normalized === 'adverb') return 'bg-violet-600 text-white';
  if (normalized === 'phrasal_verb' || normalized === 'phrasal verb') return 'bg-teal-600 text-white';
  if (normalized === 'idiom' || normalized === 'idioms') return 'bg-amber-600 text-white';
  if (normalized === 'collocation' || normalized === 'collocations') return 'bg-indigo-600 text-white';
  return 'bg-slate-700 text-white';
};

export default function WordFamiliesPage({
  vocabList = [],
  wordFamilies = [],
  onPronounce,
  onOpenAddModal,
  onSelectVocab,
  onEditVocab,
  onGroupWordFamily,
  onUpdateWordFamily,
  onDeleteWordFamily,
  onStartFlashcard,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState(readSavedSort);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sortBy);
    } catch {
      // ignore
    }
  }, [sortBy]);
  const [savedConfig, setSavedConfig] = useState(loadSavedConfig);
  const [toastMessage, setToastMessage] = useState('');
  const [dismissedSuggestions, setDismissedSuggestions] = useState({});
  const [customRootInputs, setCustomRootInputs] = useState({});
  const [groupingKey, setGroupingKey] = useState(null);

  // Tự động quét kho từ vựng tìm các cụm từ cùng họ chưa được gom vào Word Family
  const autoSuggestions = useMemo(
    () => scanUnassignedWordFamilyClusters(vocabList, wordFamilies),
    [vocabList, wordFamilies]
  );

  const visibleSuggestions = useMemo(
    () => autoSuggestions.filter((s) => !dismissedSuggestions[s.key]),
    [autoSuggestions, dismissedSuggestions]
  );

  const handleConfirmSuggestion = async (suggestion) => {
    if (!onGroupWordFamily || !suggestion) return;
    const chosenRoot =
      suggestion.type === 'attach'
        ? suggestion.suggestedRootWord
        : (customRootInputs[suggestion.key] ?? suggestion.suggestedRootWord).trim();
    if (!chosenRoot) return;

    setGroupingKey(suggestion.key);
    try {
      await onGroupWordFamily({
        rootWord: chosenRoot,
        vocabIds: suggestion.vocabs.map((v) => v.id).filter(Boolean),
      });
    } finally {
      setGroupingKey(null);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleDeleteFamily = (family) => {
    if (!family) return;
    if (onDeleteWordFamily) {
      onDeleteWordFamily(family);
    }
  };

  // Gom dữ liệu tất cả các cụm Word Family (chưa lọc tìm kiếm)
  const allFamilies = useMemo(() => {
    const familyMap = new Map();

    // 1. Seed từ danh sách wordFamilies trả về từ backend
    if (Array.isArray(wordFamilies)) {
      wordFamilies.forEach((wf, idx) => {
        if (!wf || !wf.rootWord) return;
        const key = wf.id ? `id_${wf.id}` : wf.rootWord.toLowerCase();
        familyMap.set(key, {
          id: wf.id,
          rootWord: wf.rootWord,
          description: wf.description || '',
          createdAt: wf.createdAt || null,
          seedIndex: idx,
          members: [],
          rawWords: wf.words || [],
          memberVocabs: wf.memberVocabs || [],
          memberOrder: wf.memberOrder || '',
        });
      });
    }

    // 2. Ghép từ vựng từ vocabList vào đúng cụm
    if (Array.isArray(vocabList)) {
      vocabList.forEach((v) => {
        if (!v) return;
        let mapKey = null;
        let rootWordToUse = null;

        if (v.wordFamilyId) {
          const keyById = `id_${v.wordFamilyId}`;
          if (familyMap.has(keyById)) {
            mapKey = keyById;
            rootWordToUse = familyMap.get(keyById).rootWord;
          }
        }

        if (!mapKey) {
          if (v.rootWord && v.rootWord.trim()) {
            const keyByName = v.rootWord.trim().toLowerCase();
            mapKey = keyByName;
            rootWordToUse = v.rootWord.trim();
          } else if (Array.isArray(v.wordFamily) && v.wordFamily.length > 0 && v.wordFamily[0].trim()) {
            const first = v.wordFamily[0].split(' ')[0].trim();
            if (first) {
              mapKey = first.toLowerCase();
              rootWordToUse = first;
            }
          }
        }

        if (mapKey) {
          if (!familyMap.has(mapKey)) {
            familyMap.set(mapKey, {
              id: v.wordFamilyId || null,
              rootWord: rootWordToUse || mapKey,
              description: '',
              createdAt: v.createdAt || null,
              seedIndex: familyMap.size,
              members: [],
              rawWords: [],
              memberVocabs: [],
              memberOrder: '',
            });
          }
          const family = familyMap.get(mapKey);
          if (!family.members.some((m) => (m.id && m.id === v.id) || m.word?.toLowerCase() === v.word.toLowerCase())) {
            family.members.push(v);
          }
        }
      });
    }

    return Array.from(familyMap.values())
      .map((fam) => {
        const configKey = fam.id ? String(fam.id) : fam.rootWord.toLowerCase();
        const custom = savedConfig[configKey] || savedConfig[fam.rootWord.toLowerCase()] || {};
        const currentRootWord = custom.rootWord || fam.rootWord;

        const allWords = new Set();
        fam.members.forEach((m) => allWords.add(m.word.toLowerCase()));

        const extraWords = [];
        if (fam.rawWords) {
          fam.rawWords.forEach((rw) => {
            if (rw && !allWords.has(rw.toLowerCase())) {
              allWords.add(rw.toLowerCase());
              extraWords.push({ word: rw, isPlaceholder: true });
            }
          });
        }

        const allItems = [...fam.members, ...extraWords];

        // Sắp xếp thứ tự thành viên theo cấu hình đã lưu
        const orderList = custom.memberOrder || (fam.memberOrder ? fam.memberOrder.split(',').filter(Boolean) : null);
        if (Array.isArray(orderList) && orderList.length > 0) {
          allItems.sort((a, b) => {
            const idA = a.id ? String(a.id) : '';
            const idB = b.id ? String(b.id) : '';
            const wordA = a.word?.toLowerCase();
            const wordB = b.word?.toLowerCase();
            const idxA = orderList.findIndex(
              (token) => (idA && String(token) === idA) || String(token).toLowerCase() === wordA
            );
            const idxB = orderList.findIndex(
              (token) => (idB && String(token) === idB) || String(token).toLowerCase() === wordB
            );
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          });
        }

        // Xác định thời điểm tạo cụm (ưu tiên createdAt -> MongoDB ObjectId -> member mới nhất)
        let createdTime = parseTimestamp(fam.createdAt, fam.id);
        if (!createdTime && fam.members.length > 0) {
          createdTime = fam.members.reduce(
            (maxTs, m) => Math.max(maxTs, parseTimestamp(m.createdAt, m.id)),
            0
          );
        }

        return {
          ...fam,
          rootWord: currentRootWord,
          items: allItems,
          totalCount: allItems.length,
          createdTime,
        };
      })
      .filter((fam) => fam.totalCount > 0);
  }, [wordFamilies, vocabList, savedConfig]);

  // Lọc theo từ khóa + sắp xếp theo tiêu chí đã chọn
  const familiesToDisplay = useMemo(() => {
    let list = allFamilies;

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      list = list.filter(
        (f) =>
          f.rootWord.toLowerCase().includes(q) ||
          f.items.some(
            (item) =>
              item.word?.toLowerCase().includes(q) ||
              item.meaning?.toLowerCase().includes(q)
          )
      );
    }

    const sorted = [...list];
    switch (sortBy) {
      case 'az':
        sorted.sort((a, b) =>
          (a.rootWord || '').localeCompare(b.rootWord || '', undefined, { sensitivity: 'base' })
        );
        break;
      case 'za':
        sorted.sort((a, b) =>
          (b.rootWord || '').localeCompare(a.rootWord || '', undefined, { sensitivity: 'base' })
        );
        break;
      case 'oldest':
        sorted.sort((a, b) => {
          const diff = (a.createdTime || 0) - (b.createdTime || 0);
          if (diff !== 0) return diff;
          return (a.rootWord || '').localeCompare(b.rootWord || '', undefined, { sensitivity: 'base' });
        });
        break;
      case 'newest':
      default:
        sorted.sort((a, b) => {
          const diff = (b.createdTime || 0) - (a.createdTime || 0);
          if (diff !== 0) return diff;
          return (a.rootWord || '').localeCompare(b.rootWord || '', undefined, { sensitivity: 'base' });
        });
        break;
    }

    return sorted;
  }, [allFamilies, searchTerm, sortBy]);

  // Lưu thay đổi tên đại diện / thứ tự thành viên của một cụm
  const handleSaveFamilyChanges = ({ id, rootWord, oldRootWord, memberOrder }) => {
    const configKey = id ? String(id) : (oldRootWord || rootWord).toLowerCase();

    const newConfig = {
      ...savedConfig,
      [configKey]: {
        rootWord,
        memberOrder,
      },
      [rootWord.toLowerCase()]: {
        rootWord,
        memberOrder,
      },
    };

    setSavedConfig(newConfig);
    saveConfigToStorage(newConfig);

    if (onUpdateWordFamily) {
      onUpdateWordFamily({ id, rootWord, oldRootWord, memberOrder });
    }

    showToast(`Đã lưu thay đổi cho gia đình từ "${rootWord}"`);
  };

  return (
    <div className="flex flex-col w-full pb-16 relative">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-xl border border-slate-800 animate-in fade-in slide-in-from-top-2 duration-200">
          <span className="material-symbols-outlined text-[18px] text-emerald-400">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* BALANCED SEARCH & SORT TOOLBAR (Đồng bộ h-11, thẳng lưới) */}
      {/* ======================================================== */}
      <section
        /* Ghim cố định thanh tìm kiếm & bộ lọc khi cuộn danh sách dài trên cả PC lẫn điện thoại */
        className="sticky top-0 z-[35] bg-canvas-slate/95 backdrop-blur-md max-sm:px-4 px-6 lg:px-8 py-3.5 sm:py-4"
      >
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 max-sm:gap-2.5">
          {/* Thanh tìm kiếm cân đối chiếm không gian linh hoạt */}
          {/* [MOBILE] max-md:flex-none max-md:w-full: tránh flex-1 (flex-basis: 0%) trong flex-col làm xẹp chiều cao h-11 của ô tìm kiếm */}
          <div className="relative flex-1 max-md:flex-none max-md:w-full min-w-0 h-11 flex items-center">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo gốc từ, từ thành viên hoặc nghĩa tiếng Việt..."
              className={`w-full h-full pl-10 ${searchTerm ? 'pr-24' : 'pr-24 max-md:pr-4'} bg-white border border-slate-200/90 rounded-xl text-[13px] outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all text-slate-900 placeholder:text-slate-400 shadow-2xs`}
            />
            {searchTerm && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                  {familiesToDisplay.length} cụm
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

          {/* Bộ lọc sắp xếp: Ngày tạo gần nhất, Ngày tạo xa nhất, A–Z, Z–A */}
          {/* [MOBILE] max-md:w-full + max-md:flex-auto trên từng nút: chia đều 4 nút hết chiều ngang, không còn khoảng trống thừa bên phải */}
          <div
            role="group"
            aria-label="Sắp xếp gia đình từ"
            className="flex items-center gap-1 p-1 h-11 bg-slate-100/95 rounded-xl border border-slate-200/80 shadow-2xs shrink-0 overflow-x-auto no-scrollbar max-md:w-full"
          >
            {SORT_OPTIONS.map((opt) => {
              const isActive = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  title={opt.title || opt.label}
                  className={`h-full px-3 max-sm:px-2 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 max-sm:gap-1 whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 max-md:flex-auto ${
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
                  <span className="hidden xl:inline">{opt.label}</span>
                  <span className="xl:hidden">{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Smart Auto-Detected Word Family Suggestions */}
      {visibleSuggestions.length > 0 && (
        <section /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pb-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-headline font-extrabold text-slate-900">
                <span className="material-symbols-outlined text-[18px] text-crimson-primary">
                  auto_awesome
                </span>
                <span>Gợi ý gom từ cùng họ</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-200/75 text-slate-700 text-[11px] font-bold tabular-nums">
                {visibleSuggestions.length} cụm
              </span>
              <span className="hidden sm:inline text-xs text-slate-500">
                Phát hiện tự động từ kho từ vựng chưa xếp nhóm
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {visibleSuggestions.map((sug) => {
              const isAttach = sug.type === 'attach';
              const currentRoot = isAttach
                ? sug.suggestedRootWord
                : customRootInputs[sug.key] ?? sug.suggestedRootWord;
              const isBusy = groupingKey === sug.key;

              return (
                <div
                  key={sug.key}
                  className="rounded-2xl bg-white border border-slate-200/90 hover:border-slate-300 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_24px_-6px_rgba(15,23,42,0.08)] transition-all px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  {/* Trái: Nút gốc đại diện */}
                  <div className="flex items-center gap-3 shrink-0 lg:min-w-[230px]">
                    <div className="w-10 h-10 rounded-xl bg-crimson-primary text-white border border-crimson-primary flex items-center justify-center shrink-0 shadow-2xs">
                      <span className="material-symbols-outlined text-[20px]">home</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isAttach ? (
                          <span className="font-headline font-extrabold text-base text-slate-900 truncate">
                            {currentRoot}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1 group/root">
                            <input
                              type="text"
                              value={currentRoot}
                              onChange={(e) =>
                                setCustomRootInputs((prev) => ({
                                  ...prev,
                                  [sug.key]: e.target.value,
                                }))
                              }
                              aria-label="Từ gốc đại diện"
                              style={{ width: `${Math.max(8, (currentRoot || '').length + 1)}ch` }}
                              className="font-headline font-extrabold text-base text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-crimson-primary focus:text-crimson-primary outline-none transition-colors max-w-[160px]"
                              title="Bấm để sửa tên gốc đại diện"
                            />
                            <span className="material-symbols-outlined text-[14px] text-slate-400 group-hover/root:text-crimson-primary transition-colors pointer-events-none">
                              edit
                            </span>
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 mt-0.5 tabular-nums">
                        {isAttach
                          ? `Gắn thêm ${sug.vocabs.length} từ vào cụm có sẵn`
                          : `Gốc đại diện đề xuất · ${sug.vocabs.length} từ`}
                      </span>
                    </div>
                  </div>

                  {/* Giữa: Nhánh từ thành viên */}
                  <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0 lg:border-l lg:border-slate-100 lg:pl-4">
                    {sug.vocabs.map((v) => (
                      <div
                        key={v.id || v.word}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50/90 border border-slate-200/80 text-xs"
                      >
                        <span className="font-bold text-slate-900">{v.word}</span>
                        {v.pos && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${getPosSolidClass(
                              v.pos
                            )}`}
                          >
                            {v.pos}
                          </span>
                        )}
                        {v.meaning && (
                          <span className="text-[11px] text-slate-500 max-w-[140px] truncate hidden sm:inline">
                            {v.meaning}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Phải: Nút hành động */}
                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      disabled={isBusy || !currentRoot.trim()}
                      onClick={() => handleConfirmSuggestion(sug)}
                      className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-crimson-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-45"
                    >
                      <span
                        className={`material-symbols-outlined text-[16px] ${
                          isBusy ? 'animate-spin' : ''
                        }`}
                      >
                        {isBusy ? 'progress_activity' : 'group_add'}
                      </span>
                      <span>
                        {isBusy
                          ? 'Đang gom...'
                          : isAttach
                          ? 'Gắn vào cụm'
                          : 'Tạo & gom ngay'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDismissedSuggestions((prev) => ({ ...prev, [sug.key]: true }))
                      }
                      className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Bỏ qua gợi ý này"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* GRID OF WORD FAMILY CARDS                                */}
      {/* ======================================================== */}
      <section /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {familiesToDisplay.length === 0 ? (
          <div
            className={`col-span-full ${
              visibleSuggestions.length > 0 ? 'py-12' : 'py-20'
            } flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-slate-200/80 shadow-2xs px-6`}
          >
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
              <span className="material-symbols-outlined text-[26px]">
                {searchTerm.trim() ? 'search_off' : 'home'}
              </span>
            </div>
            <p className="font-headline font-bold text-base text-slate-900">
              {searchTerm.trim()
                ? `Không tìm thấy gia đình từ nào khớp "${searchTerm.trim()}"`
                : 'Chưa có cây gia đình từ nào'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mt-1 mb-5 leading-relaxed">
              {searchTerm.trim()
                ? 'Thử tìm bằng gốc từ khác hoặc xóa từ khóa để xem toàn bộ danh sách.'
                : 'Cây gia đình từ sẽ tự động xuất hiện khi bạn thêm từ vựng mới kèm chỉ định Word Family đại diện.'}
            </p>
            {searchTerm.trim() ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="h-9 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
                <span>Xóa từ khóa tìm kiếm</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="h-9 px-4 rounded-xl bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Thêm từ đầu tiên</span>
              </button>
            )}
          </div>
        ) : (
          familiesToDisplay.map((family) => (
            <WordFamilyCard
              key={family.id || family.rootWord}
              family={family}
              onSelectVocab={onSelectVocab}
              onEditVocab={onEditVocab}
              onSaveFamily={handleSaveFamilyChanges}
              onDeleteFamily={handleDeleteFamily}
              onStartFlashcard={onStartFlashcard}
            />
          ))
        )}
      </section>
    </div>
  );
}

/**
 * Individual Word Family Card Component
 */
function WordFamilyCard({
  family,
  onSelectVocab,
  onEditVocab,
  onSaveFamily,
  onDeleteFamily,
  onStartFlashcard,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [currentRootWord, setCurrentRootWord] = useState(family.rootWord);
  const [items, setItems] = useState(family.items);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [failedImageUrls, setFailedImageUrls] = useState({});

  const flashcardWords = useMemo(
    () => items.filter((item) => item && !item.isPlaceholder),
    [items]
  );

  useEffect(() => {
    if (!isEditing) {
      setCurrentRootWord(family.rootWord);
      setItems(family.items);
    }
  }, [family, isEditing]);

  const handleStartEdit = () => {
    setCurrentRootWord(family.rootWord);
    setItems([...family.items]);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setCurrentRootWord(family.rootWord);
    setItems([...family.items]);
    setIsEditing(false);
  };

  const handleSave = () => {
    setIsEditing(false);
    if (onSaveFamily) {
      onSaveFamily({
        id: family.id,
        rootWord: currentRootWord,
        oldRootWord: family.rootWord,
        memberOrder: items.map((it) => it.id || it.word),
      });
    }
  };

  const handleMove = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const updated = [...items];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setItems(updated);
  };

  const handleDragStart = (e, index) => {
    if (!isEditing) return;
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (!isEditing || draggedIndex === null || draggedIndex === index) return;
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (!isEditing || draggedIndex === null || draggedIndex === targetIndex) return;
    const updated = [...items];
    const [moved] = updated.splice(draggedIndex, 1);
    updated.splice(targetIndex, 0, moved);
    setItems(updated);
    setDraggedIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  return (
    <div
      className={`p-5 rounded-2xl bg-white border transition-all flex flex-col gap-3.5 group relative ${
        isEditing
          ? 'ring-2 ring-emerald-500/35 border-emerald-400 shadow-md bg-emerald-50/10'
          : 'border-slate-200/90 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_28px_-8px_rgba(15,23,42,0.1)] hover:border-slate-300/90'
      }`}
    >
      {/* Header: Root Word & Quiet Actions */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors shadow-2xs ${
              isEditing
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-crimson-primary text-white border-crimson-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">home</span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`font-headline font-extrabold text-[17px] tracking-tight truncate transition-colors ${
                isEditing
                  ? 'text-emerald-700'
                  : 'text-slate-900 group-hover:text-crimson-primary'
              }`}
              title={currentRootWord}
            >
              {currentRootWord}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                title="Hủy bỏ chỉnh sửa"
                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                title="Lưu thay đổi (Từ đại diện & Thứ tự)"
                className="h-8 flex items-center gap-1 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <span className="material-symbols-outlined text-[15px]">check</span>
                <span>Lưu</span>
              </button>
            </>
          ) : (
            <>
              {onStartFlashcard && flashcardWords.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartFlashcard(flashcardWords, `Word Family — ${currentRootWord}`);
                  }}
                  title={`Luyện Flashcard gia đình từ "${currentRootWord}" (${flashcardWords.length} thẻ)`}
                  aria-label={`Luyện Flashcard gia đình từ ${currentRootWord}`}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[17px]">style</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleStartEdit}
                title="Chỉnh sửa gia đình từ (Chọn từ đại diện, sắp xếp thứ tự)"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">edit</span>
              </button>

              {onDeleteFamily && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteFamily(family);
                  }}
                  title={`Xóa gia đình từ "${currentRootWord}"`}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">delete</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Editing Guide Hint */}
      {isEditing && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-medium">
          <span className="material-symbols-outlined text-[15px] text-emerald-600 shrink-0">touch_app</span>
          <span>Chọn từ đại diện và bấm ▲ ▼ hoặc kéo thả để đổi thứ tự</span>
        </div>
      )}

      {/* List of Member Words */}
      <div className="flex flex-col gap-2 flex-1">
        {items.map((item, index) => {
          const isSelectedAsRoot =
            item.word?.toLowerCase() === currentRootWord?.toLowerCase();
          const isBeingDragged = draggedIndex === index;
          const rawImageUrl = toDisplayImageUrl(item?.imageUrl);
          const itemImageUrl = rawImageUrl && !failedImageUrls[rawImageUrl] ? rawImageUrl : '';

          return (
            <div
              key={item.id || item.word || `idx-${index}`}
              draggable={isEditing}
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={handleDragEnd}
              onClick={() => {
                if (!isEditing && !item.isPlaceholder) {
                  if (onSelectVocab) {
                    onSelectVocab(item);
                  } else if (onEditVocab) {
                    onEditVocab(item);
                  }
                }
              }}
              className={`relative overflow-hidden isolate px-3 py-2.5 rounded-xl transition-all flex flex-col gap-1 ${
                isEditing
                  ? `border ${
                      isSelectedAsRoot
                        ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300/60'
                        : 'bg-white border-slate-200 hover:border-emerald-200'
                    } ${isBeingDragged ? 'opacity-40 scale-98 border-dashed border-emerald-400' : ''}`
                  : 'bg-slate-50/80 hover:bg-rose-50/40 border border-slate-200/75 hover:border-rose-200/80 cursor-pointer group/item'
              }`}
            >
              {/* Ảnh minh họa mờ dần ở mép phải từng từ (đồng bộ phong cách VocabCard) */}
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
                  className={`pointer-events-none select-none absolute inset-y-0 right-0 w-[48%] h-full object-cover transition-opacity duration-300 -z-10 [mask-image:linear-gradient(to_left,black_18%,transparent_96%)] [-webkit-mask-image:linear-gradient(to_left,black_18%,transparent_96%)] ${
                    isEditing ? 'opacity-25' : 'opacity-80 group-hover/item:opacity-95'
                  }`}
                />
              )}

              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-hidden flex-1 min-w-0">
                  {isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="material-symbols-outlined text-[16px] text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing select-none"
                        title="Kéo thả để sắp xếp"
                      >
                        drag_indicator
                      </span>

                      {isSelectedAsRoot ? (
                        <button
                          type="button"
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300 shadow-2xs select-none"
                          title="Từ này đang là từ đại diện cho Word Family"
                        >
                          <span className="material-symbols-outlined text-[13px] text-emerald-600">
                            radio_button_checked
                          </span>
                          <span>Đại diện</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentRootWord(item.word);
                          }}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 text-[10px] font-medium border border-slate-200 hover:border-emerald-300 transition-all cursor-pointer select-none"
                          title={`Chọn "${item.word}" làm từ đại diện`}
                        >
                          <span className="material-symbols-outlined text-[13px] text-slate-400">
                            radio_button_unchecked
                          </span>
                          <span>Đặt đại diện</span>
                        </button>
                      )}
                    </div>
                  )}

                  <span
                    className={`font-bold text-[13px] truncate transition-colors ${
                      isSelectedAsRoot && isEditing
                        ? 'text-emerald-900 font-extrabold'
                        : 'text-slate-900 group-hover/item:text-crimson-primary'
                    }`}
                  >
                    {item.word}
                  </span>

                  {item.pos && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold uppercase shrink-0 ${getPosSolidClass(
                        item.pos
                      )}`}
                    >
                      {item.posLabel || item.pos}
                    </span>
                  )}

                  {item.isPlaceholder && (
                    <span className="text-[10px] text-slate-400 italic shrink-0">
                      chưa tạo chi tiết
                    </span>
                  )}
                </div>

                {/* Right Controls (chỉ hiện nút sắp xếp khi đang chỉnh sửa) */}
                {isEditing && (
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="flex items-center gap-0.5 bg-white border border-slate-200 rounded-md p-0.5 shadow-2xs">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(index, -1);
                        }}
                        className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                          index === 0
                            ? 'text-slate-200 cursor-not-allowed'
                            : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer'
                        }`}
                        title="Di chuyển lên trên"
                      >
                        <span className="material-symbols-outlined text-[16px]">keyboard_arrow_up</span>
                      </button>

                      <button
                        type="button"
                        disabled={index === items.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMove(index, 1);
                        }}
                        className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
                          index === items.length - 1
                            ? 'text-slate-200 cursor-not-allowed'
                            : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer'
                        }`}
                        title="Di chuyển xuống dưới"
                      >
                        <span className="material-symbols-outlined text-[16px]">keyboard_arrow_down</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {item.meaning && (
                <p
                  className={`relative z-10 text-xs text-slate-500 line-clamp-1 ${
                    itemImageUrl ? 'pr-16' : ''
                  }`}
                >
                  {item.meaning}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
