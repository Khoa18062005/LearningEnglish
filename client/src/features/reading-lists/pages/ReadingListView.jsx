import React from 'react';
import { createPortal } from 'react-dom';
import { getVocabNoteListIds, vocabInList } from '../../../utils/vocabLists';
import VocabCard from '../../vocabulary/components/VocabCard';
import SortDropdown, { sortVocabularies } from '../../../components/SortDropdown';
import PosFilterDropdown from '../../../components/PosFilterDropdown'; // [MOBILE]
import SearchableSelect from '../../../components/SearchableSelect';
import DeleteOptionsModal from '../../../components/DeleteOptionsModal';
import TipTapEditor from '../../../components/TipTapEditor';
import ReadingPassageReader from '../components/ReadingPassageReader';
import PassageImageEditor from '../components/PassageImageEditor';
import PassageImageViewer from '../components/PassageImageViewer';
import PassageDrawingOverlay from '../components/PassageDrawingOverlay';
import PassageTaxonomyFields from '../components/PassageTaxonomyFields';
import {
  buildImagePassageHtml,
  extractPassageImages,
  isEmptyPassageContent,
  isImageOnlyPassage,
} from '../utils/passageImages';
import {
  collectUserExamCategories,
  collectUserTopics,
  isStandaloneReadingVault,
  normalizeExamCategory,
  normalizeTopics,
} from '../utils/passageTaxonomy';
import {
  loadPassageDraft,
  savePassageDraft,
  clearPassageDraft,
  formatDraftTime,
} from '../utils/passageDraftStorage';
import QuestionPanel from '../components/questions/QuestionPanel'; // [READING]
import { loadQuestionDraft } from '../components/questions/questionDraft'; // [READING]
import ShareCodeModal from '../components/ShareCodeModal'; // [READING]
import { useMediaQuery } from '../../../hooks/useMediaQuery'; // [READING]
import { computeNumbering, countLabelledParagraphs, countQuestions, numberLabel } from '../utils/readingGrader'; // [READING]
import { noteListApi } from '../../../api/noteListApi';

// [READING] id bài đọc đã lưu trên server (ObjectId) — chỉ bài đã lưu mới có câu hỏi / mã chia sẻ
const isSavedPassageId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
const QUESTIONS_PANEL_KEY = 'reading_questions_panel_open';
const EVIDENCE_STORAGE_PREFIX = 'reading_evidence_';
const IMAGE_NOTES_STORAGE_PREFIX = 'reading_img_notes_';
const IMAGE_DRAW_COLORS = [
  { label: 'Đỏ', value: '#dc2626' },
  { label: 'Xanh dương', value: '#2563eb' },
  { label: 'Xanh lá', value: '#16a34a' },
  { label: 'Vàng dạ quang', value: '#eab308' },
  { label: 'Cam', value: '#ea580c' },
  { label: 'Tím', value: '#9333ea' },
  { label: 'Đen', value: '#0f172a' },
];
const IMAGE_DRAW_WIDTHS = [
  { label: 'Mảnh', value: 1.5, dot: 4 },
  { label: 'Vừa', value: 3, dot: 7 },
  { label: 'Đậm', value: 5, dot: 10 },
  { label: 'Dạ quang', value: 11, dot: 13 },
];
const PINNED_HIGHLIGHT_COLORS = [
  { label: 'Vàng', value: '#fef08a' },
  { label: 'Xanh lá', value: '#bbf7d0' },
  { label: 'Xanh lam', value: '#bae6fd' },
  { label: 'Cam', value: '#fed7aa' },
  { label: 'Hồng', value: '#fecdd3' },
  { label: 'Tím', value: '#e9d5ff' },
];
const loadImageFreeAnnotations = (passageKey) => {
  if (!passageKey) return [];
  try {
    const raw = localStorage.getItem(IMAGE_NOTES_STORAGE_PREFIX + passageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const saveImageFreeAnnotations = (passageKey, list) => {
  if (!passageKey) return;
  try {
    if (!Array.isArray(list) || list.length === 0) {
      localStorage.removeItem(IMAGE_NOTES_STORAGE_PREFIX + passageKey);
    } else {
      localStorage.setItem(IMAGE_NOTES_STORAGE_PREFIX + passageKey, JSON.stringify(list));
    }
  } catch {
    // localStorage có thể bị chặn; bỏ qua
  }
};
const loadEvidence = (passageId) => {
  if (!passageId) return {};
  try {
    const raw = sessionStorage.getItem(EVIDENCE_STORAGE_PREFIX + passageId);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};
const saveEvidence = (passageId, map) => {
  if (!passageId) return;
  try {
    const cleaned = Object.fromEntries(
      Object.entries(map || {}).filter(([, spans]) => Array.isArray(spans) && spans.length > 0)
    );
    if (!Object.keys(cleaned).length) sessionStorage.removeItem(EVIDENCE_STORAGE_PREFIX + passageId);
    else sessionStorage.setItem(EVIDENCE_STORAGE_PREFIX + passageId, JSON.stringify(cleaned));
  } catch {
    // sessionStorage có thể bị chặn; bỏ qua
  }
};
const getFullscreenStorageKey = (listId) => (listId ? `reading_passage_fullscreen_${listId}` : null);
const readSavedFullscreen = (listId) => {
  try {
    const key = getFullscreenStorageKey(listId);
    return key ? sessionStorage.getItem(key) === '1' : false;
  } catch {
    return false;
  }
};
const resolvePassageIndex = (passages, targetPassageId) => {
  if (!Array.isArray(passages) || passages.length === 0 || !targetPassageId) return 0;
  const target = String(targetPassageId);
  const byId = passages.findIndex((p) => p?.id != null && String(p.id) === target);
  if (byId >= 0) return byId;
  if (/^\d+$/.test(target)) {
    const num = Number(target);
    if (num >= 0 && num < passages.length) return num;
  }
  return 0;
};

export default function ReadingListView({
  readingList,
  vocabList,
  existingLists = [],
  noteFolders = [],
  onOpenAddModal,
  onOpenRedeemShareCode, // [READING] mở modal nhập mã bài đọc được chia sẻ
  onPronounce,
  onEditVocab,
  onDeleteVocab,
  onDeleteReadingList,
  onUpdateReadingList,
  onPatchReadingListLocal,
  onEditReadingList,
  showNotification,
  searchTerm = '',
  setSearchTerm,
  selectedPos = 'all',
  setSelectedPos,
  onSelectRelatedWord,
  onOpenRelatedGroup,
  onMergeCollocation,
  sortBy = 'newest',
  setSortBy,
  onStartFlashcard,
  onStartQuiz,
  onPassageQuestionsSaved, // [READING]
  initialPassageId, // [READING] mở đúng tab bài đọc (ví dụ sau khi nhận bài bằng mã hoặc F5)
  onActivePassageChange, // [READING] đồng bộ bài đọc đang chọn lên URL/sessionStorage
  onBackToReadingLists, // [READING] quay lại trang Kho bài đọc khi đang xem bài đọc riêng lẻ
  onMovePassageToList, // [READING] gắn bài đọc riêng lẻ vào một danh sách từ vựng cụ thể
  onDetachPassageToStandalone, // [READING] gỡ bài đọc khỏi danh sách từ vựng và chuyển về Bài đọc riêng lẻ
}) {
  const isStandaloneVaultView = isStandaloneReadingVault(readingList);

  // Modal di chuyển bài đọc sang danh sách từ vựng (chọn có sẵn hoặc tạo danh sách mới ngay tại chỗ)
  const [assignModalOpen, setAssignModalOpen] = React.useState(false);
  const [assignFolderKey, setAssignFolderKey] = React.useState('');
  const [assignListMode, setAssignListMode] = React.useState('existing'); // 'existing' | 'new'
  const [assignTargetListId, setAssignTargetListId] = React.useState('');
  const [assignNewListTitle, setAssignNewListTitle] = React.useState('');
  const assignNewTitleRef = React.useRef(null);
  const [isAssigningPassage, setIsAssigningPassage] = React.useState(false);
  const [assignError, setAssignError] = React.useState('');

  // Modal chọn kiểu xóa bài đọc khi đang ở trong một danh sách từ vựng cụ thể
  const [deletePassageModal, setDeletePassageModal] = React.useState({
    isOpen: false,
    key: 0,
    index: -1,
    passage: null,
    isLoading: false,
  });

  const assignableVocabLists = React.useMemo(
    () =>
      (existingLists || []).filter(
        (l) =>
          l?.id &&
          !isStandaloneReadingVault(l) &&
          String(l.id) !== String(readingList?.id) &&
          (Array.isArray(l.passages) ? l.passages.length : 0) < 50
      ),
    [existingLists, readingList?.id]
  );

  const assignFolderOptions = React.useMemo(() => {
    const opts = [
      { code: '__NO_FOLDER__', name: 'Danh sách riêng lẻ (Không thuộc thư mục)' },
      ...noteFolders
        .filter((f) => f?.id)
        .map((f) => ({
          code: String(f.id),
          name: f.code ? `${f.code} · ${f.name}` : f.name,
        })),
    ];
    return opts;
  }, [noteFolders]);

  const assignFilteredLists = React.useMemo(() => {
    if (!assignFolderKey) return [];
    if (assignFolderKey === '__NO_FOLDER__') {
      return assignableVocabLists.filter((l) => !l.folderId);
    }
    return assignableVocabLists.filter((l) => String(l.folderId) === String(assignFolderKey));
  }, [assignableVocabLists, assignFolderKey]);

  const assignListOptions = React.useMemo(
    () =>
      assignFilteredLists.map((l) => ({
        code: String(l.id),
        name: l.code ? `${l.code} · ${l.title}` : l.title,
      })),
    [assignFilteredLists]
  );

  const handleOpenAssignModal = () => {
    const currentPassage = passageList[activePassageIndex] || passageList[0];
    setAssignError('');
    setAssignFolderKey('__NO_FOLDER__');
    setAssignTargetListId('');
    setAssignNewListTitle(currentPassage?.title || '');
    const hasNoFolderLists = assignableVocabLists.some((l) => !l.folderId);
    setAssignListMode(hasNoFolderLists ? 'existing' : 'new');
    setAssignModalOpen(true);
  };

  const canConfirmAssign =
    assignListMode === 'new' ? Boolean(assignNewListTitle.trim()) : Boolean(assignTargetListId);

  const handleConfirmAssignToList = async () => {
    if (!onMovePassageToList || !canConfirmAssign || isAssigningPassage) return;
    const currentPassage = passageList[activePassageIndex] || passageList[0];
    if (!currentPassage) return;
    setIsAssigningPassage(true);
    setAssignError('');
    try {
      if (assignListMode === 'new') {
        const resolvedFolderId =
          assignFolderKey && assignFolderKey !== '__NO_FOLDER__' ? assignFolderKey : null;
        await onMovePassageToList(readingList.id, currentPassage, null, {
          title: assignNewListTitle.trim(),
          folderId: resolvedFolderId,
        });
      } else {
        await onMovePassageToList(readingList.id, currentPassage, assignTargetListId, null);
      }
      setAssignModalOpen(false);
    } catch (err) {
      setAssignError(
        err?.response?.data?.message || err?.message || 'Không thể di chuyển bài đọc.'
      );
    } finally {
      setIsAssigningPassage(false);
    }
  };

  const [localSortBy, setLocalSortBy] = React.useState('newest');
  const activeSortBy = setSortBy ? sortBy : localSortBy;
  const handleSortChange = setSortBy || setLocalSortBy;

  // Menu dropdown khi bấm nút (+) bên cạnh nút Toàn màn hình: Tạo bài đọc mới / Nhập mã bài đọc
  const [isAddPassageMenuOpen, setIsAddPassageMenuOpen] = React.useState(false);
  const [addPassageMenuPos, setAddPassageMenuPos] = React.useState({ top: 0, left: 0 });
  const addPassageBtnRef = React.useRef(null);
  const addPassageMenuRef = React.useRef(null);

  const updateAddPassageMenuPosition = React.useCallback(() => {
    const btn = addPassageBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 208;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setAddPassageMenuPos({
      top: rect.bottom + 6,
      left,
    });
  }, []);

  React.useEffect(() => {
    if (!isAddPassageMenuOpen) return;
    updateAddPassageMenuPosition();
    const handlePointerDown = (e) => {
      if (
        addPassageBtnRef.current?.contains(e.target) ||
        addPassageMenuRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsAddPassageMenuOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsAddPassageMenuOpen(false);
    };
    const handleReposition = () => updateAddPassageMenuPosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isAddPassageMenuOpen, updateAddPassageMenuPosition]);

  const parentFolder = React.useMemo(() => {
    if (readingList?.folderId) {
      return noteFolders.find((f) => String(f.id) === String(readingList.folderId));
    }
    if (readingList?.folderCode || readingList?.folderName) {
      return { code: readingList.folderCode, name: readingList.folderName };
    }
    return null;
  }, [readingList, noteFolders]);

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

  // Danh sách bài đọc (hỗ trợ nhiều bài đọc hoặc bài đọc cũ)
  const passageList = React.useMemo(() => {
    if (Array.isArray(readingList?.passages) && readingList.passages.length > 0) {
      return readingList.passages;
    }
    if (readingList?.passage) {
      const clean = readingList.passage.replace(/<[^>]*>/g, ' ').trim();
      const words = clean ? clean.split(/\s+/).filter(Boolean).length : 0;
      return [
        {
          id: 'legacy',
          title: 'Bài đọc chính',
          content: readingList.passage,
          wordCount: words,
        },
      ];
    }
    return [];
  }, [readingList?.passages, readingList?.passage]);

  const [activePassageIndex, setActivePassageIndex] = React.useState(() =>
    resolvePassageIndex(passageList, initialPassageId)
  );
  const [showPassage, setShowPassage] = React.useState(true);
  const [isPassageFullscreen, setIsPassageFullscreen] = React.useState(() =>
    readSavedFullscreen(readingList?.id)
  );
  const [isCopied, setIsCopied] = React.useState(false);

  const totalWords = React.useMemo(() => {
    return passageList.reduce((acc, cur) => acc + (cur.wordCount || 0), 0);
  }, [passageList]);

  const handleCopyPassage = (content) => {
    if (!content) return;
    const textToCopy = content.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
    navigator.clipboard.writeText(textToCopy);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const executePermanentDeletePassage = React.useCallback(
    async (indexToDelete) => {
      const targetPassage = passageList[indexToDelete];
      const remainingPassages = passageList.filter((_, idx) => idx !== indexToDelete);

      if (isSavedPassageId(readingList?.id) && isSavedPassageId(targetPassage?.id)) {
        await noteListApi.deletePassage(readingList.id, targetPassage.id);
        if (onPatchReadingListLocal) {
          onPatchReadingListLocal(readingList.id, (prev) => ({
            ...prev,
            passages: (prev.passages || []).filter((p) => p.id !== targetPassage.id),
          }));
        }
      } else if (onUpdateReadingList && readingList?.id) {
        const payload = {
          title: readingList.title,
          code: readingList.code,
          sourceReference: readingList.sourceReference,
          note: readingList.note,
          folderId: readingList.folderId,
          passages: remainingPassages.map((p, idx) => ({
            id: p.id && p.id !== -1 && p.id !== '-1' ? String(p.id) : null,
            title: p.title,
            content: p.content,
            wordCount: p.wordCount,
            examCategory: p.examCategory || '',
            topics: Array.isArray(p.topics) ? p.topics : [],
            sortOrder: idx,
          })),
          passage: remainingPassages[0]?.content || null,
        };
        await onUpdateReadingList(readingList.id, payload);
      }

      setActivePassageIndex((prev) => Math.max(0, Math.min(prev, remainingPassages.length - 1)));
      if (remainingPassages.length === 0) {
        setIsPassageFullscreen(false);
      }
    },
    [passageList, readingList, onUpdateReadingList, onPatchReadingListLocal]
  );

  const handleDeletePassage = React.useCallback(
    async (indexToDelete) => {
      const targetPassage = passageList[indexToDelete];
      if (!targetPassage) return;

      // Khi đang ở trong một danh sách từ vựng cụ thể: hiện bảng 2 lựa chọn (chỉ gỡ về Bài đọc riêng lẻ / xóa vĩnh viễn)
      if (!isStandaloneVaultView && onDetachPassageToStandalone) {
        setDeletePassageModal((prev) => ({
          isOpen: true,
          key: prev.key + 1,
          index: indexToDelete,
          passage: targetPassage,
          isLoading: false,
        }));
        return;
      }

      const doDelete = () => executePermanentDeletePassage(indexToDelete);

      if (showNotification) {
        const passageTitle = targetPassage.title || `Bài đọc ${indexToDelete + 1}`;
        showNotification({
          title: 'Xóa bài đọc',
          message: (
            <div className="text-center space-y-1">
              <p className="text-slate-600">Bạn có chắc muốn xóa bài đọc này không?</p>
              <p className="text-sm font-bold text-crimson-primary break-words">
                {passageTitle}
              </p>
              {/* [READING] Bộ câu hỏi nằm trong bài đọc nên bị xóa theo */}
              {countQuestions(targetPassage) > 0 && (
                <p className="text-xs font-semibold text-slate-700">Kèm {countQuestions(targetPassage)} câu hỏi của bài đọc.</p>
              )}
              <p className="text-xs text-slate-500">Hành động này không thể hoàn tác.</p>
            </div>
          ),
          type: 'danger',
          confirmText: 'Xóa bài đọc',
          cancelText: 'Hủy',
          onConfirm: doDelete,
        });
      } else if (window.confirm(`Bạn có chắc muốn xóa bài đọc "${targetPassage.title || 'này'}" không?`)) {
        await doDelete();
      }
    },
    [passageList, readingList, onUpdateReadingList, showNotification]
  );

  // Trạng thái kéo thả để sắp xếp thứ tự các bài đọc
  const [draggedPassageIndex, setDraggedPassageIndex] = React.useState(null);
  const [dragOverPassageIndex, setDragOverPassageIndex] = React.useState(null);
  const dragOccurredRef = React.useRef(false);
  const tabsScrollRef = React.useRef(null);
  const draggedPassageIndexRef = React.useRef(null);
  const dragOverPassageIndexRef = React.useRef(null);
  const passageScrollVelocityRef = React.useRef(0);
  const passageAutoScrollAnimRef = React.useRef(null);
  const lastPassageDragPosRef = React.useRef(null);

  const stopPassageAutoScroll = React.useCallback(() => {
    passageScrollVelocityRef.current = 0;
    if (passageAutoScrollAnimRef.current) {
      cancelAnimationFrame(passageAutoScrollAnimRef.current);
      passageAutoScrollAnimRef.current = null;
    }
  }, []);

  const startPassageAutoScroll = React.useCallback(() => {
    if (passageAutoScrollAnimRef.current) return;

    const step = () => {
      const vx = passageScrollVelocityRef.current;
      const el = tabsScrollRef.current;
      if (!el || draggedPassageIndexRef.current === null || vx === 0) {
        passageAutoScrollAnimRef.current = null;
        return;
      }

      const prevLeft = el.scrollLeft;
      el.scrollLeft += vx;

      // Khi dải tab cuộn ngang dưới con trỏ chuột, cập nhật lại tab đích đang trỏ tới
      if (el.scrollLeft !== prevLeft && lastPassageDragPosRef.current) {
        const { x, y } = lastPassageDragPosRef.current;
        const hoveredEl = document.elementFromPoint(x, y);
        const tabEl = hoveredEl?.closest?.('[data-passage-tab-index]');
        if (tabEl) {
          const idx = Number(tabEl.getAttribute('data-passage-tab-index'));
          if (!Number.isNaN(idx) && idx !== draggedPassageIndexRef.current) {
            dragOverPassageIndexRef.current = idx;
            setDragOverPassageIndex(idx);
          }
        }
      }

      passageAutoScrollAnimRef.current = requestAnimationFrame(step);
    };

    passageAutoScrollAnimRef.current = requestAnimationFrame(step);
  }, []);

  const updatePassageAutoScroll = React.useCallback(
    (clientX, clientY) => {
      if (draggedPassageIndexRef.current === null) {
        stopPassageAutoScroll();
        return;
      }
      if (clientX === 0 && clientY === 0) return;

      lastPassageDragPosRef.current = { x: clientX, y: clientY };
      const el = tabsScrollRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 2) {
        stopPassageAutoScroll();
        return;
      }

      const rect = el.getBoundingClientRect();
      const isNearBarY = clientY >= rect.top - 56 && clientY <= rect.bottom + 56;
      if (!isNearBarY) {
        stopPassageAutoScroll();
        return;
      }

      const threshold = Math.min(90, rect.width * 0.25);
      const maxSpeed = 14;
      let vx = 0;

      if (clientX < rect.left + threshold && clientX >= rect.left - 120 && el.scrollLeft > 0) {
        const ratio = Math.min(2, Math.max(0.25, (rect.left + threshold - clientX) / threshold));
        vx = -Math.round(ratio * maxSpeed);
      } else if (
        clientX > rect.right - threshold &&
        clientX <= rect.right + 160 &&
        el.scrollLeft < el.scrollWidth - el.clientWidth - 1
      ) {
        const ratio = Math.min(2, Math.max(0.25, (clientX - (rect.right - threshold)) / threshold));
        vx = Math.round(ratio * maxSpeed);
      }

      passageScrollVelocityRef.current = vx;
      if (vx !== 0) {
        startPassageAutoScroll();
      } else {
        stopPassageAutoScroll();
      }
    },
    [startPassageAutoScroll, stopPassageAutoScroll]
  );

  // Tự động cuộn ngang khi kéo tab bài đọc sát mép trái hoặc mép phải
  React.useEffect(() => {
    if (draggedPassageIndex === null) {
      stopPassageAutoScroll();
      lastPassageDragPosRef.current = null;
      return;
    }

    const handleWindowDragOver = (e) => {
      if (e.clientX === 0 && e.clientY === 0) return;
      updatePassageAutoScroll(e.clientX, e.clientY);
    };

    const handleWindowDragEnd = () => {
      stopPassageAutoScroll();
    };

    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragend', handleWindowDragEnd);
    window.addEventListener('drop', handleWindowDragEnd);

    return () => {
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragend', handleWindowDragEnd);
      window.removeEventListener('drop', handleWindowDragEnd);
      stopPassageAutoScroll();
    };
  }, [draggedPassageIndex, updatePassageAutoScroll, stopPassageAutoScroll]);

  const handlePassageDragStart = (e, index) => {
    if (isInEditPassageMode) {
      e.preventDefault();
      return;
    }
    handleTabMouseLeave();
    dragOccurredRef.current = false;
    draggedPassageIndexRef.current = index;
    dragOverPassageIndexRef.current = null;
    setDraggedPassageIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handlePassageDragOver = (e, index) => {
    e.preventDefault();
    updatePassageAutoScroll(e.clientX, e.clientY);
    const activeDragged = draggedPassageIndexRef.current;
    if (activeDragged === null || activeDragged === index) return;
    e.dataTransfer.dropEffect = 'move';
    if (dragOverPassageIndexRef.current !== index) {
      dragOverPassageIndexRef.current = index;
      setDragOverPassageIndex(index);
    }
  };

  const handlePassageDragLeave = (e, index) => {
    if (dragOverPassageIndexRef.current === index) {
      dragOverPassageIndexRef.current = null;
      setDragOverPassageIndex(null);
    }
  };

  const handlePassageDrop = async (e, targetIndex) => {
    e.preventDefault();
    stopPassageAutoScroll();
    const sourceIndex = draggedPassageIndexRef.current;
    const resolvedTarget =
      typeof targetIndex === 'number' ? targetIndex : dragOverPassageIndexRef.current;

    dragOverPassageIndexRef.current = null;
    draggedPassageIndexRef.current = null;
    setDragOverPassageIndex(null);
    setDraggedPassageIndex(null);

    if (sourceIndex === null || resolvedTarget === null || sourceIndex === resolvedTarget) {
      return;
    }

    dragOccurredRef.current = true;
    const currentActivePassage = passageList[activePassageIndex];

    const updatedPassages = [...passageList];
    const [moved] = updatedPassages.splice(sourceIndex, 1);
    updatedPassages.splice(resolvedTarget, 0, moved);

    // Giữ nguyên bài đọc đang xem active sau khi hoán đổi vị trí
    const newActiveIdx = updatedPassages.findIndex(
      (p) => p === currentActivePassage || (p.id && p.id === currentActivePassage?.id)
    );
    if (newActiveIdx !== -1) {
      setActivePassageIndex(newActiveIdx);
    }

    const allSaved = updatedPassages.every((p) => isSavedPassageId(p?.id));
    if (allSaved && readingList?.id && isSavedPassageId(readingList.id)) {
      const orderedIds = updatedPassages.map((p) => p.id);
      if (onPatchReadingListLocal) {
        onPatchReadingListLocal(readingList.id, (prev) => ({
          ...prev,
          passages: updatedPassages.map((p, idx) => ({ ...p, sortOrder: idx })),
        }));
      }
      try {
        await noteListApi.reorderPassages(readingList.id, orderedIds);
      } catch (err) {
        console.warn('Lỗi khi đổi thứ tự bài đọc:', err?.message || err);
      }
    } else if (onUpdateReadingList && readingList?.id) {
      const payload = {
        title: readingList.title,
        code: readingList.code,
        sourceReference: readingList.sourceReference,
        note: readingList.note,
        folderId: readingList.folderId,
        passages: updatedPassages.map((p, idx) => ({
          id: typeof p.id === 'string' && /^[a-f0-9]{24}$/i.test(p.id) ? p.id : null,
          title: p.title,
          content: p.content,
          wordCount: p.wordCount,
          sortOrder: idx,
          examCategory: p.examCategory || '',
          topics: Array.isArray(p.topics) ? p.topics : [],
        })),
        passage: updatedPassages[0]?.content || null,
      };
      await onUpdateReadingList(readingList.id, payload, { silent: true });
    }
  };

  const handlePassageDragEnd = () => {
    stopPassageAutoScroll();
    draggedPassageIndexRef.current = null;
    dragOverPassageIndexRef.current = null;
    setDraggedPassageIndex(null);
    setDragOverPassageIndex(null);
    setTimeout(() => {
      dragOccurredRef.current = false;
    }, 150);
  };

  // Trạng thái soạn thảo TipTap inline ngay tại bài đọc
  const [isEditingPassage, setIsEditingPassage] = React.useState(false);
  const [isCreatingPassage, setIsCreatingPassage] = React.useState(false);
  const [editingPassageTitle, setEditingPassageTitle] = React.useState('');
  const [editingPassageContent, setEditingPassageContent] = React.useState('');
  const [editingPassageWordCount, setEditingPassageWordCount] = React.useState(0);
  const [editingPassageMode, setEditingPassageMode] = React.useState('text'); // 'text' | 'image'
  const [editingPassageImages, setEditingPassageImages] = React.useState([]);
  const [editingPassageExamCategory, setEditingPassageExamCategory] = React.useState('');
  const [editingPassageTopics, setEditingPassageTopics] = React.useState([]);
  const [isUploadingPassageImage, setIsUploadingPassageImage] = React.useState(false);

  const allListsForTaxonomy = React.useMemo(() => {
    const lists = Array.isArray(existingLists) ? existingLists : [];
    if (readingList?.id && !lists.some((l) => String(l.id) === String(readingList.id))) {
      return [...lists, readingList];
    }
    return lists;
  }, [existingLists, readingList]);

  const userExamOptions = React.useMemo(
    () => collectUserExamCategories(allListsForTaxonomy),
    [allListsForTaxonomy]
  );
  const userTopicSuggestions = React.useMemo(
    () => collectUserTopics(allListsForTaxonomy),
    [allListsForTaxonomy]
  );
  const [imageInlineZoom, setImageInlineZoom] = React.useState(1);
  const [imageDrawTool, setImageDrawTool] = React.useState('rect'); // 'rect' | 'freehand' | 'eraser'
  const [isImageNormalDrawActive, setIsImageNormalDrawActive] = React.useState(false);
  const [isQuickHighlightActive, setIsQuickHighlightActive] = React.useState(false);
  const [quickHighlightColor, setQuickHighlightColor] = React.useState('#fef08a');
  const [imageDrawColor, setImageDrawColor] = React.useState('#dc2626');
  const [imageDrawStrokeWidth, setImageDrawStrokeWidth] = React.useState(3);
  const [openImageDrawPopover, setOpenImageDrawPopover] = React.useState(null); // 'color' | 'width' | null
  const imageDrawPopoverRef = React.useRef(null);
  const [freeImageAnnotations, setFreeImageAnnotations] = React.useState([]);
  const freeAnnotationHistoryRef = React.useRef({ past: [], future: [] });
  const [, setFreeHistoryTick] = React.useState(0);
  const [imageLightboxRequest, setImageLightboxRequest] = React.useState(null); // { index, key }
  const [isSavingPassage, setIsSavingPassage] = React.useState(false);
  const [restoredDraftAt, setRestoredDraftAt] = React.useState(null);
  const [draftSavedAt, setDraftSavedAt] = React.useState(null);
  const isInEditPassageMode = isEditingPassage || isCreatingPassage;
  const passageEditorRef = React.useRef(null);
  const restoredListIdRef = React.useRef(null);

  const normalizePassageHtml = (html) => (isEmptyPassageContent(html) ? '' : String(html || '').trim());

  const hasUnsavedPassageChanges = () => {
    if (!isInEditPassageMode) return false;
    const normExam = normalizeExamCategory(editingPassageExamCategory);
    const normTopics = normalizeTopics(editingPassageTopics);
    if (isCreatingPassage) {
      return (
        editingPassageTitle.trim().length > 0 ||
        !isEmptyPassageContent(editingPassageContent) ||
        editingPassageImages.length > 0 ||
        normExam.length > 0 ||
        normTopics.length > 0
      );
    }
    const current = passageList[activePassageIndex] || passageList[0];
    if (!current) {
      return (
        editingPassageTitle.trim().length > 0 ||
        !isEmptyPassageContent(editingPassageContent) ||
        editingPassageImages.length > 0 ||
        normExam.length > 0 ||
        normTopics.length > 0
      );
    }
    const origTitle = (current.title || `Bài đọc ${activePassageIndex + 1}`).trim();
    const origImgOnly = isImageOnlyPassage(current.content || '');
    const origMode = origImgOnly ? 'image' : 'text';
    const origText = origImgOnly ? '' : normalizePassageHtml(current.content || '');
    const origImages = extractPassageImages(current.content || '');
    const origExam = normalizeExamCategory(current.examCategory || '');
    const origTopics = normalizeTopics(current.topics);

    if (editingPassageTitle.trim() !== origTitle) return true;
    if (editingPassageMode !== origMode) return true;
    if (normExam !== origExam) return true;
    if (JSON.stringify(normTopics) !== JSON.stringify(origTopics)) return true;
    if (editingPassageMode === 'text') {
      return normalizePassageHtml(editingPassageContent) !== origText;
    }
    return JSON.stringify(editingPassageImages) !== JSON.stringify(origImages);
  };

  const buildCurrentPassageDraftPayload = () => {
    const current = !isCreatingPassage ? (passageList[activePassageIndex] || passageList[0]) : null;
    return {
      isCreating: isCreatingPassage,
      passageId: current?.id || null,
      passageIndex: activePassageIndex,
      title: editingPassageTitle,
      content: editingPassageContent,
      wordCount: editingPassageWordCount,
      mode: editingPassageMode,
      images: editingPassageImages,
      examCategory: editingPassageExamCategory,
      topics: editingPassageTopics,
    };
  };

  // Tự động khôi phục bản nháp bài đọc từ localStorage khi tải lại trang (F5) hoặc mất mạng
  React.useEffect(() => {
    const listId = readingList?.id;
    if (!listId || restoredListIdRef.current === listId) return;
    restoredListIdRef.current = listId;

    const draft = loadPassageDraft(listId);
    if (!draft) return;

    const hasDraftBody =
      (draft.title && draft.title.trim().length > 0) ||
      !isEmptyPassageContent(draft.content) ||
      (Array.isArray(draft.images) && draft.images.length > 0) ||
      (draft.examCategory && draft.examCategory.trim().length > 0) ||
      (Array.isArray(draft.topics) && draft.topics.length > 0);
    if (!hasDraftBody) {
      clearPassageDraft(listId);
      return;
    }

    if (draft.isCreating) {
      setIsCreatingPassage(true);
      setActivePassageIndex(passageList.length);
    } else {
      let targetIdx = Number.isInteger(draft.passageIndex) ? draft.passageIndex : 0;
      if (draft.passageId) {
        const foundIdx = passageList.findIndex((p) => p?.id === draft.passageId);
        if (foundIdx >= 0) targetIdx = foundIdx;
      }
      targetIdx = Math.min(Math.max(0, targetIdx), Math.max(0, passageList.length - 1));
      setIsCreatingPassage(false);
      setActivePassageIndex(targetIdx);
    }

    setShowPassage(true);
    setEditingPassageTitle(draft.title || '');
    setEditingPassageContent(draft.content || '');
    setEditingPassageWordCount(draft.wordCount || 0);
    setEditingPassageMode(draft.mode === 'image' ? 'image' : 'text');
    setEditingPassageImages(Array.isArray(draft.images) ? draft.images : []);
    setEditingPassageExamCategory(draft.examCategory || '');
    setEditingPassageTopics(Array.isArray(draft.topics) ? draft.topics : []);
    setIsUploadingPassageImage(false);
    setIsEditingPassage(true);
    setRestoredDraftAt(draft.savedAt || Date.now());
    setDraftSavedAt(draft.savedAt || Date.now());
  }, [readingList?.id, passageList]);

  // Tự động lưu bản nháp vào localStorage khi đang soạn/chỉnh sửa bài đọc (debounce + flush khi F5/rời trang)
  React.useEffect(() => {
    const listId = readingList?.id;
    if (!isInEditPassageMode || !listId) return;

    const flushDraft = () => {
      if (hasUnsavedPassageChanges()) {
        if (savePassageDraft(listId, buildCurrentPassageDraftPayload())) {
          setDraftSavedAt(Date.now());
        }
      } else {
        clearPassageDraft(listId);
        setDraftSavedAt(null);
      }
    };

    const timer = setTimeout(flushDraft, 300);
    const handleBeforeUnload = () => flushDraft();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    isInEditPassageMode,
    isCreatingPassage,
    activePassageIndex,
    editingPassageTitle,
    editingPassageContent,
    editingPassageWordCount,
    editingPassageMode,
    editingPassageImages,
    editingPassageExamCategory,
    editingPassageTopics,
    readingList?.id,
    passageList,
  ]);

  const currentPassageKey = React.useMemo(() => {
    const p = passageList[activePassageIndex] || passageList[0];
    if (!readingList?.id || !p) return null;
    return p.id ? String(p.id) : `${readingList.id}_${activePassageIndex}`;
  }, [readingList?.id, passageList, activePassageIndex]);

  React.useEffect(() => {
    setFreeImageAnnotations(loadImageFreeAnnotations(currentPassageKey));
    freeAnnotationHistoryRef.current = { past: [], future: [] };
    setFreeHistoryTick((t) => t + 1);
    setOpenImageDrawPopover(null);
  }, [currentPassageKey]);

  React.useEffect(() => {
    if (!openImageDrawPopover) return undefined;
    const handleOutside = (e) => {
      if (imageDrawPopoverRef.current && !imageDrawPopoverRef.current.contains(e.target)) {
        setOpenImageDrawPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openImageDrawPopover]);

  const pushFreeAnnotationHistory = React.useCallback((snapshot) => {
    const hist = freeAnnotationHistoryRef.current;
    hist.past.push(JSON.parse(JSON.stringify(snapshot || [])));
    if (hist.past.length > 50) hist.past.shift();
    hist.future = [];
    setFreeHistoryTick((t) => t + 1);
  }, []);

  const handleAddFreeAnnotation = React.useCallback(
    (shape) => {
      if (!currentPassageKey || !shape) return;
      setFreeImageAnnotations((prev) => {
        pushFreeAnnotationHistory(prev);
        const next = [
          ...prev,
          {
            ...shape,
            id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          },
        ];
        saveImageFreeAnnotations(currentPassageKey, next);
        return next;
      });
    },
    [currentPassageKey, pushFreeAnnotationHistory]
  );

  const handleRemoveFreeAnnotation = React.useCallback(
    (shapeId) => {
      if (!currentPassageKey || !shapeId) return;
      setFreeImageAnnotations((prev) => {
        if (!prev.some((item) => item.id === shapeId)) return prev;
        pushFreeAnnotationHistory(prev);
        const next = prev.filter((item) => item.id !== shapeId);
        saveImageFreeAnnotations(currentPassageKey, next);
        return next;
      });
    },
    [currentPassageKey, pushFreeAnnotationHistory]
  );

  const handleReplaceFreeAnnotations = React.useCallback(
    (nextList, { skipHistory = false } = {}) => {
      if (!currentPassageKey) return;
      setFreeImageAnnotations((prev) => {
        if (!skipHistory) pushFreeAnnotationHistory(prev);
        const safeNext = Array.isArray(nextList) ? nextList : [];
        saveImageFreeAnnotations(currentPassageKey, safeNext);
        return safeNext;
      });
    },
    [currentPassageKey, pushFreeAnnotationHistory]
  );

  const handleUndoFreeAnnotation = React.useCallback(() => {
    if (!currentPassageKey) return;
    const hist = freeAnnotationHistoryRef.current;
    if (!hist.past.length) return;
    setFreeImageAnnotations((prev) => {
      hist.future.push(JSON.parse(JSON.stringify(prev)));
      const restored = hist.past.pop() || [];
      saveImageFreeAnnotations(currentPassageKey, restored);
      setFreeHistoryTick((t) => t + 1);
      return restored;
    });
  }, [currentPassageKey]);

  const handleRedoFreeAnnotation = React.useCallback(() => {
    if (!currentPassageKey) return;
    const hist = freeAnnotationHistoryRef.current;
    if (!hist.future.length) return;
    setFreeImageAnnotations((prev) => {
      hist.past.push(JSON.parse(JSON.stringify(prev)));
      const restored = hist.future.pop() || [];
      saveImageFreeAnnotations(currentPassageKey, restored);
      setFreeHistoryTick((t) => t + 1);
      return restored;
    });
  }, [currentPassageKey]);

  const handleAddNewPassageInline = () => {
    setShowPassage(true);
    setIsCreatingPassage(true);
    setIsEditingPassage(true);
    setEditingPassageTitle('');
    setEditingPassageContent('');
    setEditingPassageWordCount(0);
    setEditingPassageMode('text');
    setEditingPassageImages([]);
    setEditingPassageExamCategory('');
    setEditingPassageTopics([]);
    setIsUploadingPassageImage(false);
    setActivePassageIndex(passageList.length);
  };

  const handleStartEditPassageWithMode = (mode = 'text') => {
    const current = passageList[activePassageIndex] || passageList[0];
    if (current) {
      const imgs = extractPassageImages(current.content || '');
      const imgOnly = isImageOnlyPassage(current.content || '');
      setEditingPassageTitle(current.title || `Bài đọc ${activePassageIndex + 1}`);
      setEditingPassageContent(imgOnly ? '' : (current.content || ''));
      setEditingPassageWordCount(imgOnly ? 0 : (current.wordCount || 0));
      setEditingPassageImages(imgs);
      setEditingPassageExamCategory(current.examCategory || '');
      setEditingPassageTopics(Array.isArray(current.topics) ? current.topics : []);
    }
    setEditingPassageMode(mode);
    setIsUploadingPassageImage(false);
    setIsCreatingPassage(false);
    setIsEditingPassage(true);
  };

  const handleSwitchPassageMode = (nextMode) => {
    if (nextMode === editingPassageMode || isUploadingPassageImage) return;
    const hasCurrentText = !isEmptyPassageContent(editingPassageContent);
    const hasCurrentImages = editingPassageImages.length > 0;
    const hasExistingDataInCurrentMode =
      (editingPassageMode === 'text' && hasCurrentText) ||
      (editingPassageMode === 'image' && hasCurrentImages);

    if (hasExistingDataInCurrentMode) return;
    setEditingPassageMode(nextMode);
  };

  const handleToggleEditPassage = () => {
    if (isInEditPassageMode) {
      handleSaveInlinePassage();
    } else {
      const current = passageList[activePassageIndex] || passageList[0];
      if (current) {
        const imgs = extractPassageImages(current.content || '');
        const imgOnly = isImageOnlyPassage(current.content || '');
        setEditingPassageTitle(current.title || `Bài đọc ${activePassageIndex + 1}`);
        setEditingPassageContent(imgOnly ? '' : (current.content || ''));
        setEditingPassageWordCount(imgOnly ? 0 : (current.wordCount || 0));
        setEditingPassageMode(imgOnly ? 'image' : 'text');
        setEditingPassageImages(imgs);
        setEditingPassageExamCategory(current.examCategory || '');
        setEditingPassageTopics(Array.isArray(current.topics) ? current.topics : []);
        setIsUploadingPassageImage(false);
      }
      setIsCreatingPassage(false);
      setIsEditingPassage(true);
    }
  };

  const performCancelEditPassage = () => {
    clearPassageDraft(readingList?.id);
    setRestoredDraftAt(null);
    setDraftSavedAt(null);
    setIsEditingPassage(false);
    setIsCreatingPassage(false);
    setEditingPassageMode('text');
    setEditingPassageImages([]);
    setEditingPassageExamCategory('');
    setEditingPassageTopics([]);
    setIsUploadingPassageImage(false);
    setActivePassageIndex((prev) => Math.min(prev, Math.max(0, passageList.length - 1)));
  };

  const handleCancelEditPassage = () => {
    if (!hasUnsavedPassageChanges()) {
      performCancelEditPassage();
      return;
    }

    const msg =
      'Nội dung bài đọc bạn đang soạn thảo chưa được lưu. Nếu hủy bỏ, các thay đổi chưa lưu sẽ bị mất.';
    if (showNotification) {
      showNotification({
        title: 'Các thay đổi chưa được lưu',
        message: msg,
        type: 'warning',
        confirmText: 'Hủy thay đổi',
        cancelText: 'Tiếp tục soạn',
        onConfirm: performCancelEditPassage,
      });
    } else if (window.confirm(msg)) {
      performCancelEditPassage();
    }
  };

  const handleSaveInlinePassage = async () => {
    if (isSavingPassage || isUploadingPassageImage) return;
    const hasMeaningfulContent =
      editingPassageMode === 'image'
        ? editingPassageImages.length > 0
        : !isEmptyPassageContent(editingPassageContent);
    if (!hasMeaningfulContent) {
      if (showNotification) {
        showNotification({
          title: 'Chưa có nội dung bài đọc',
          message:
            editingPassageMode === 'image'
              ? 'Vui lòng tải lên hoặc dán ít nhất 1 hình ảnh trước khi lưu bài đọc.'
              : 'Vui lòng nhập nội dung bài đọc trước khi lưu.',
          type: 'warning',
          isAlertOnly: true,
          confirmText: 'Đã hiểu',
        });
      }
      return;
    }
    setIsSavingPassage(true);
    try {
      const finalContent =
        editingPassageMode === 'image'
          ? buildImagePassageHtml(editingPassageImages)
          : editingPassageContent;
      const finalWordCount = editingPassageMode === 'image' ? 0 : editingPassageWordCount;

      const finalExamCategory = normalizeExamCategory(editingPassageExamCategory);
      const finalTopics = normalizeTopics(editingPassageTopics);

      let updatedPassages;
      if (isCreatingPassage) {
        const newPassage = {
          id: null,
          title: editingPassageTitle.trim() || `Bài đọc ${passageList.length + 1}`,
          content: finalContent,
          wordCount: finalWordCount,
          examCategory: finalExamCategory,
          topics: finalTopics,
        };
        updatedPassages = [...passageList, newPassage];
      } else {
        updatedPassages = passageList.map((p, idx) => {
          if (idx === activePassageIndex) {
            return {
              ...p,
              title: editingPassageTitle.trim() || `Bài đọc ${idx + 1}`,
              content: finalContent,
              wordCount: finalWordCount,
              examCategory: finalExamCategory,
              topics: finalTopics,
            };
          }
          return p;
        });
      }

      const activeTarget = !isCreatingPassage ? passageList[activePassageIndex] : null;
      const canUsePerPassageApi =
        readingList?.id &&
        isSavedPassageId(readingList.id) &&
        (isCreatingPassage || isSavedPassageId(activeTarget?.id));

      if (canUsePerPassageApi) {
        const singlePayload = {
          title: editingPassageTitle.trim() || `Bài đọc ${isCreatingPassage ? passageList.length + 1 : activePassageIndex + 1}`,
          content: finalContent,
          wordCount: finalWordCount,
          examCategory: finalExamCategory,
          topics: finalTopics,
        };
        if (isCreatingPassage) {
          const createdPassage = await noteListApi.addPassage(readingList.id, singlePayload);
          if (onPatchReadingListLocal && createdPassage) {
            onPatchReadingListLocal(readingList.id, (prev) => ({
              ...prev,
              _detailLoaded: true,
              passages: [...(prev.passages || []), createdPassage],
            }));
          }
        } else {
          const updatedPassage = await noteListApi.updatePassage(readingList.id, activeTarget.id, singlePayload);
          if (onPatchReadingListLocal && updatedPassage) {
            onPatchReadingListLocal(readingList.id, (prev) => ({
              ...prev,
              _detailLoaded: true,
              passages: (prev.passages || []).map((p) =>
                p.id === activeTarget.id ? { ...p, ...updatedPassage } : p
              ),
            }));
          }
        }
      } else if (onUpdateReadingList && readingList?.id) {
        const payload = {
          title: readingList.title,
          code: readingList.code,
          sourceReference: readingList.sourceReference,
          note: readingList.note,
          folderId: readingList.folderId,
          passages: updatedPassages.map((p, idx) => ({
            // ID bài đọc là ObjectId (chuỗi 24 ký tự hex); ID tạm phía client không gửi lên
            id: typeof p.id === 'string' && /^[a-f0-9]{24}$/i.test(p.id) ? p.id : null,
            title: p.title,
            content: p.content,
            wordCount: p.wordCount,
            sortOrder: idx,
            examCategory: p.examCategory || '',
            topics: Array.isArray(p.topics) ? p.topics : [],
          })),
          passage: updatedPassages[0]?.content || null,
        };
        await onUpdateReadingList(readingList.id, payload, { throwOnError: true });
      }
      clearPassageDraft(readingList?.id);
      setRestoredDraftAt(null);
      setDraftSavedAt(null);
      const newIndex = isCreatingPassage ? passageList.length : activePassageIndex;
      setIsEditingPassage(false);
      setIsCreatingPassage(false);
      setActivePassageIndex(newIndex);
    } catch (err) {
      console.error('Lỗi khi lưu bài đọc:', err);
      if (readingList?.id) {
        savePassageDraft(readingList.id, buildCurrentPassageDraftPayload());
        setDraftSavedAt(Date.now());
      }
      if (showNotification) {
        showNotification({
          title: 'Không thể lưu lên máy chủ',
          message:
            'Có thể kết nối mạng đang bị gián đoạn. Bản nháp bài đọc của bạn đã được lưu tự động trên trình duyệt nên sẽ không bị mất khi tải lại trang.',
          type: 'danger',
          isAlertOnly: true,
          confirmText: 'Đã hiểu',
        });
      }
    } finally {
      setIsSavingPassage(false);
    }
  };

  // Lắng nghe phím tắt Ctrl + Enter (hoặc Cmd + Enter) để lưu bài đọc nhanh, Esc để hủy
  React.useEffect(() => {
    if (!isInEditPassageMode) return;

    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSaveInlinePassage();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCancelEditPassage();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isInEditPassageMode,
    isCreatingPassage,
    editingPassageTitle,
    editingPassageContent,
    editingPassageWordCount,
    editingPassageMode,
    editingPassageImages,
    editingPassageExamCategory,
    editingPassageTopics,
    isSavingPassage,
    isUploadingPassageImage,
    passageList,
    activePassageIndex,
    readingList,
  ]);

  const [isEditing, setIsEditing] = React.useState(false);
  const [editCode, setEditCode] = React.useState(readingList?.code || readingList?.shortTitle || '');
  const [editTitle, setEditTitle] = React.useState(readingList?.title || '');
  const [editSource, setEditSource] = React.useState(readingList?.sourceReference || '');
  const [editNote, setEditNote] = React.useState(readingList?.note || '');

  // Reset and sync state when readingList changes (không reset ở lần mount đầu để giữ tab/fullscreen khi F5)
  const prevReadingListIdRef = React.useRef(readingList?.id);
  React.useEffect(() => {
    if (prevReadingListIdRef.current === readingList?.id) return;
    prevReadingListIdRef.current = readingList?.id;
    setIsEditing(false);
    setIsEditingPassage(false);
    setIsCreatingPassage(false);
    setIsPassageFullscreen(readSavedFullscreen(readingList?.id));
    setActivePassageIndex(resolvePassageIndex(passageList, initialPassageId));
    setShowPassage(true);
    setEditCode(readingList?.code || readingList?.shortTitle || '');
    setEditTitle(readingList?.title || '');
    setEditSource(readingList?.sourceReference || '');
    setEditNote(readingList?.note || '');
  }, [readingList?.id]);

  // Đồng bộ bài đọc đang chọn lên URL (giữ nguyên tab khi F5)
  React.useEffect(() => {
    if (isCreatingPassage || !onActivePassageChange) return;
    const currentPassage = passageList[activePassageIndex];
    if (!currentPassage) return;
    const currentKey = currentPassage.id ? String(currentPassage.id) : String(activePassageIndex);
    onActivePassageChange(currentKey);
  }, [activePassageIndex, passageList, isCreatingPassage, onActivePassageChange]);

  // Lưu trạng thái toàn màn hình theo danh sách để giữ lại khi F5
  React.useEffect(() => {
    try {
      const key = getFullscreenStorageKey(readingList?.id);
      if (!key) return;
      if (isPassageFullscreen) {
        sessionStorage.setItem(key, '1');
      } else {
        sessionStorage.removeItem(key);
      }
    } catch {
      // sessionStorage có thể bị chặn; bỏ qua
    }
  }, [isPassageFullscreen, readingList?.id]);

  React.useEffect(() => {
    if (!isCreatingPassage) {
      setIsEditingPassage(false);
    }
  }, [activePassageIndex, isCreatingPassage]);

  // Tooltip hiển thị đầy đủ tên bài đọc khi hover tab (giảm thời gian chờ xuống ~1s mượt mà)
  const [hoveredTabTooltip, setHoveredTabTooltip] = React.useState(null);
  const tabTooltipTimeoutRef = React.useRef(null);

  const handleTabMouseEnter = (e, title) => {
    if (tabTooltipTimeoutRef.current) {
      clearTimeout(tabTooltipTimeoutRef.current);
    }
    const rect = e.currentTarget.getBoundingClientRect();
    tabTooltipTimeoutRef.current = setTimeout(() => {
      setHoveredTabTooltip({
        x: rect.left + rect.width / 2,
        y: rect.bottom + 8,
        title,
      });
    }, 1000);
  };

  const handleTabMouseLeave = () => {
    if (tabTooltipTimeoutRef.current) {
      clearTimeout(tabTooltipTimeoutRef.current);
    }
    setHoveredTabTooltip(null);
  };

  React.useEffect(() => {
    return () => {
      if (tabTooltipTimeoutRef.current) {
        clearTimeout(tabTooltipTimeoutRef.current);
      }
    };
  }, []);


  // Debounce lưu highlight (~800ms) và chỉ gửi riêng bài đọc đang xem thay vì cả danh sách
  // [FIX update_v1] Mỗi bài đọc có hẹn giờ riêng (khóa listId:passageId) để highlight bài A không bị hủy khi
  // chuyển sang bài B; khi rời trang (unmount) thì gửi ngay các bản lưu đang chờ thay vì bỏ mất.
  const pendingHighlightSavesRef = React.useRef(new Map());
  const flushHighlightSave = React.useCallback((key) => {
    const pending = pendingHighlightSavesRef.current.get(key);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingHighlightSavesRef.current.delete(key);
    noteListApi
      .updatePassage(pending.listId, pending.passageId, pending.payload)
      .catch((err) => console.warn('Lỗi khi lưu highlight bài đọc:', err?.message || err));
  }, []);
  React.useEffect(() => {
    const pendingMap = pendingHighlightSavesRef.current;
    return () => {
      Array.from(pendingMap.keys()).forEach((key) => flushHighlightSave(key));
    };
  }, [flushHighlightSave]);

  const handleSaveHighlight = async (newHtml, newWordCount) => {
    const targetPassage = passageList[activePassageIndex];
    const targetListId = readingList?.id;

    // Cập nhật tức thì trên state cục bộ (Optimistic Update)
    if (onPatchReadingListLocal && targetListId && targetPassage) {
      onPatchReadingListLocal(targetListId, (prev) => ({
        ...prev,
        passages: (prev.passages || []).map((p, idx) =>
          (targetPassage.id ? p.id === targetPassage.id : idx === activePassageIndex)
            ? { ...p, content: newHtml, wordCount: newWordCount }
            : p
        ),
      }));
    }

    if (targetListId && isSavedPassageId(targetListId) && isSavedPassageId(targetPassage?.id)) {
      const passageId = targetPassage.id;
      const key = `${targetListId}:${passageId}`;
      const existing = pendingHighlightSavesRef.current.get(key);
      if (existing) clearTimeout(existing.timer);
      const timer = setTimeout(() => flushHighlightSave(key), 800);
      pendingHighlightSavesRef.current.set(key, {
        timer,
        listId: targetListId,
        passageId,
        payload: { title: targetPassage.title, content: newHtml, wordCount: newWordCount },
      });
      return;
    }

    const updatedPassages = passageList.map((p, idx) => {
      if (idx === activePassageIndex) {
        return {
          ...p,
          content: newHtml,
          wordCount: newWordCount,
        };
      }
      return p;
    });

    const payload = {
      title: readingList.title,
      code: readingList.code,
      sourceReference: readingList.sourceReference,
      note: readingList.note,
      folderId: readingList.folderId,
      passages: updatedPassages.map((p, idx) => ({
        id: p.id && p.id !== -1 && p.id !== '-1' ? String(p.id) : null,
        title: p.title,
        content: p.content,
        wordCount: p.wordCount,
        sortOrder: idx,
      })),
      passage: updatedPassages[0]?.content || null,
    };

    if (onUpdateReadingList && targetListId) {
      await onUpdateReadingList(targetListId, payload, { silent: true });
    }
  };

  // Lắng nghe sự kiện cập nhật star/bookmark để cập nhật danh sách ngay lập tức
  const [prefVersion, setPrefVersion] = React.useState(0);
  React.useEffect(() => {
    const handlePrefChange = () => setPrefVersion((v) => v + 1);
    window.addEventListener('vocab_preference_changed', handlePrefChange);
    return () => window.removeEventListener('vocab_preference_changed', handlePrefChange);
  }, []);

  const handleStartEdit = () => {
    setEditCode(readingList?.code || readingList?.shortTitle || '');
    setEditTitle(readingList?.title || '');
    setEditSource(readingList?.sourceReference || '');
    setEditNote(readingList?.note || '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditCode(readingList?.code || readingList?.shortTitle || '');
    setEditTitle(readingList?.title || '');
    setEditSource(readingList?.sourceReference || '');
    setEditNote(readingList?.note || '');
    setIsEditing(false);
  };

  // Kiểm tra trùng mã danh sách khi sửa inline
  const isInlineCodeDuplicate = React.useMemo(() => {
    const trimmed = (editCode || '').trim().toUpperCase();
    if (!trimmed) return false;
    return existingLists.some(
      (l) =>
        String(l.id) !== String(readingList?.id) &&
        (l.code || l.shortTitle || '').trim().toUpperCase() === trimmed
    );
  }, [editCode, existingLists, readingList?.id]);

  const handleSaveEdit = React.useCallback(async () => {
    const trimmedTitle = (editTitle || '').trim();
    if (!trimmedTitle) {
      alert('Vui lòng nhập tiêu đề danh mục từ vựng!');
      return;
    }

    const trimmedCode = (editCode || '').trim().toUpperCase();
    if (
      trimmedCode &&
      existingLists.some(
        (l) =>
          String(l.id) !== String(readingList?.id) &&
          (l.code || l.shortTitle || '').trim().toUpperCase() === trimmedCode
      )
    ) {
      alert(`Mã danh sách "${editCode.trim()}" đã được sử dụng bởi danh sách khác. Vui lòng chọn một mã khác!`);
      return;
    }

    const payload = {
      code: (editCode || '').trim(),
      title: trimmedTitle,
      sourceReference: (editSource || '').trim(),
      note: (editNote || '').trim(),
      passage: readingList?.passage || '',
    };

    if (onUpdateReadingList && readingList?.id) {
      await onUpdateReadingList(readingList.id, payload);
    }
    setIsEditing(false);
  }, [editCode, editTitle, editSource, editNote, readingList, existingLists, onUpdateReadingList]);

  const handleToggleEdit = () => {
    if (isEditing) {
      handleSaveEdit();
    } else {
      handleStartEdit();
    }
  };

  // Keyboard shortcut: Ctrl + S / Cmd + S to save, Escape to cancel
  React.useEffect(() => {
    if (!isEditing) return;

    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCancelEdit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditing, handleSaveEdit]);

  // 1. Toàn bộ từ vựng thuộc về danh sách bài đọc này (so khớp chặt chẽ theo ID duy nhất)
  const allReadingListWords = React.useMemo(() => {
    if (!readingList) return [];
    const targetId = String(readingList.id);
    const seenAllKeys = new Set();
    return vocabList.filter((item) => {
      if (!item) return false;
      const key = item.id ? `id-${item.id}` : `word-${item.word?.toLowerCase()}`;
      if (seenAllKeys.has(key)) return false;

      // So khớp theo ID duy nhất để đảm bảo các list trùng tiêu đề không bị đồng bộ nhầm từ vựng
      let isMatch = vocabInList(item, targetId);
      if (!isMatch && getVocabNoteListIds(item).length === 0 && item.readingListName && readingList.code) {
        // Chỉ fallback so khớp theo Mã code khi item hoàn toàn không có ID danh sách
        isMatch = item.readingListName === readingList.code;
      }

      if (isMatch) {
        seenAllKeys.add(key);
        return true;
      }
      return false;
    });
  }, [readingList, vocabList]);

  // 2. Danh sách từ vựng sau khi áp dụng bộ lọc loại từ (POS), tìm kiếm và sắp xếp
  const listWords = React.useMemo(() => {
    const filtered = allReadingListWords.filter((item) => {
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
  }, [allReadingListWords, selectedPos, searchTerm, activeSortBy, prefVersion]);

  // 3. Danh sách từ vựng tinh gọn để tự động highlight màu đỏ trong bài đọc
  const readingListVocabs = React.useMemo(() => {
    return allReadingListWords
      .map((v) => ({
        id: v.id,
        word: (v.word || '').trim(),
        meaning: v.vietnameseDefinition || v.meaning || v.definition || '',
        pos: v.pos || v.partOfSpeech || '',
      }))
      .filter((v) => v.word.length > 0);
  }, [allReadingListWords]);

  // Từ vựng đang được rê chuột hoặc focus ở danh sách bên dưới
  const [hoveredVocabWord, setHoveredVocabWord] = React.useState('');

  // Mở ngay thẻ chi tiết từ vựng (VocabDetailModal) khi click vào từ highlight đỏ trong bài đọc
  const handleScrollToVocab = React.useCallback((word) => {
    if (!word) return;
    const cleanWord = word.trim().toLowerCase();
    const variants = [
      cleanWord,
      cleanWord.replace(/ed$/, ''),
      cleanWord.replace(/ing$/, ''),
      cleanWord.replace(/es$/, ''),
      cleanWord.replace(/s$/, ''),
      cleanWord + 'ed',
      cleanWord + 'ing',
      cleanWord + 's',
    ].filter(Boolean);

    if (onSelectRelatedWord) {
      const matchedVocab =
        allReadingListWords.find((v) => (v.word || '').trim().toLowerCase() === cleanWord) ||
        allReadingListWords.find((v) => variants.includes((v.word || '').trim().toLowerCase()));
      if (matchedVocab?.word) {
        onSelectRelatedWord(matchedVocab.word);
        return;
      }
      onSelectRelatedWord(word.trim());
      return;
    }

    const scrollToTarget = () => {
      let targetCard = null;
      for (const v of variants) {
        targetCard = document.querySelector(`[data-vocab-word="${v}"]`);
        if (targetCard) break;
      }
      if (targetCard) {
        targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetCard.classList.add('ring-4', 'ring-crimson-primary/40');
        setTimeout(() => {
          targetCard.classList.remove('ring-4', 'ring-crimson-primary/40');
        }, 2000);
      }
    };

    if (isPassageFullscreen) {
      setIsPassageFullscreen(false);
      setTimeout(scrollToTarget, 60);
    } else {
      scrollToTarget();
    }
  }, [isPassageFullscreen, onSelectRelatedWord, allReadingListWords]);

  // ==================== [READING] Câu hỏi đọc hiểu (zdocument/reading.md mục 7) ====================
  const isWideLayout = useMediaQuery('(min-width: 1280px)');
  const [questionsPanelOpen, setQuestionsPanelOpen] = React.useState(() => {
    try {
      return localStorage.getItem(QUESTIONS_PANEL_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const setPanelOpen = React.useCallback((open) => {
    setQuestionsPanelOpen(open);
    try {
      localStorage.setItem(QUESTIONS_PANEL_KEY, open ? 'true' : 'false');
    } catch {
      /* bỏ qua */
    }
  }, []);
  // Bài chưa có câu hỏi: bấm "Thêm câu hỏi" thì mở cột ở chế độ soạn cho đúng bài đó
  const [addingQuestionsFor, setAddingQuestionsFor] = React.useState(null);
  // Màn hình < 1280px: tab con "Bài đọc | Câu hỏi"
  const [passageSubTab, setPassageSubTab] = React.useState('passage');
  const [isEditingQuestions, setIsEditingQuestions] = React.useState(false);
  const [sharePassage, setSharePassage] = React.useState(null);
  const [armedEvidence, setArmedEvidence] = React.useState(null); // { questionId, label }
  const [focusedEvidence, setFocusedEvidence] = React.useState(null); // { questionId, label, pulseKey }

  // Phím tắt Ctrl+Z / Shift+Ctrl+Z cho chế độ vẽ bình thường trên bài đọc ảnh
  React.useEffect(() => {
    if (!isImageNormalDrawActive || isInEditPassageMode || armedEvidence?.questionId || focusedEvidence?.questionId) {
      return undefined;
    }
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndoFreeAnnotation();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedoFreeAnnotation();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isImageNormalDrawActive,
    isInEditPassageMode,
    armedEvidence?.questionId,
    focusedEvidence?.questionId,
    handleUndoFreeAnnotation,
    handleRedoFreeAnnotation,
  ]);

  // Khóa cuộn nền và hỗ trợ nhấn ESC để thoát chế độ toàn màn hình bài đọc
  React.useEffect(() => {
    if (!isPassageFullscreen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (e) => {
      if (e.key !== 'Escape') return;
      if (isInEditPassageMode || isEditingQuestions || armedEvidence || focusedEvidence) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      setIsPassageFullscreen(false);
    };

    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isPassageFullscreen, isInEditPassageMode, isEditingQuestions, armedEvidence, focusedEvidence]);

  // Mở đúng tab bài đọc khi được yêu cầu (nhận bài bằng mã / điều hướng URL)
  // (điều chỉnh state ngay khi render thay vì trong effect — tránh render nối tiếp)
  const [appliedInitialPassageId, setAppliedInitialPassageId] = React.useState(initialPassageId || null);
  if (initialPassageId && appliedInitialPassageId !== initialPassageId) {
    const idx = resolvePassageIndex(passageList, initialPassageId);
    const matched = passageList[idx];
    const matchesTarget =
      matched &&
      (String(matched.id) === String(initialPassageId) || String(idx) === String(initialPassageId));
    if (matchesTarget) {
      setAppliedInitialPassageId(initialPassageId);
      if (idx !== activePassageIndex) {
        setActivePassageIndex(idx);
      }
    }
  }

  // Đổi tab bài đọc: về tab con "Bài đọc", bỏ trạng thái thêm câu hỏi của bài cũ
  const [questionsForIndex, setQuestionsForIndex] = React.useState(activePassageIndex);
  if (questionsForIndex !== activePassageIndex) {
    setQuestionsForIndex(activePassageIndex);
    setPassageSubTab('passage');
    setAddingQuestionsFor(null);
    setIsEditingQuestions(false);
  }

  // [READING] Highlight dẫn chứng câu hỏi (nền đỏ #E31E24 - chữ trắng) theo từng bài đọc
  const activeSavedPassage = isCreatingPassage ? null : (passageList[activePassageIndex] || passageList[0] || null);
  const activeSavedPassageId = activeSavedPassage?.id || null;
  const [evidenceByQuestion, setEvidenceByQuestion] = React.useState(() => loadEvidence(activeSavedPassageId));

  const prevEvidencePassageRef = React.useRef(activeSavedPassageId);
  // Lịch sử Undo / Redo cho dẫn chứng theo từng câu hỏi (tối đa 40 bước / câu)
  const evidenceHistoryRef = React.useRef({}); // { [qid]: { past: Array<Span[]>, future: Array<Span[]> } }
  const [, setEvidenceHistoryVersion] = React.useState(0);

  const pushEvidencePast = React.useCallback((questionId, snapshotSpans) => {
    if (!questionId) return;
    const entry = evidenceHistoryRef.current[questionId] || { past: [], future: [] };
    const cloned = JSON.parse(JSON.stringify(snapshotSpans || []));
    const nextPast = [...entry.past, cloned].slice(-40);
    evidenceHistoryRef.current[questionId] = { past: nextPast, future: [] };
    setEvidenceHistoryVersion((v) => v + 1);
  }, []);

  React.useEffect(() => {
    if (prevEvidencePassageRef.current === activeSavedPassageId) return;
    prevEvidencePassageRef.current = activeSavedPassageId;
    setEvidenceByQuestion(loadEvidence(activeSavedPassageId));
    evidenceHistoryRef.current = {};
    setEvidenceHistoryVersion((v) => v + 1);
    setArmedEvidence(null);
    setFocusedEvidence(null);
  }, [activeSavedPassageId]);

  React.useEffect(() => {
    saveEvidence(activeSavedPassageId, evidenceByQuestion);
  }, [activeSavedPassageId, evidenceByQuestion]);

  React.useEffect(() => {
    if (isInEditPassageMode || isEditingQuestions) {
      setArmedEvidence(null);
      setFocusedEvidence(null);
    }
  }, [isInEditPassageMode, isEditingQuestions]);

  React.useEffect(() => {
    if (!armedEvidence && !focusedEvidence) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setArmedEvidence(null);
        setFocusedEvidence(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armedEvidence, focusedEvidence]);

  const activeQuestionLabels = React.useMemo(() => {
    if (!activeSavedPassage) return {};
    const { byQuestion } = computeNumbering(activeSavedPassage);
    const map = {};
    for (const [qid, range] of Object.entries(byQuestion)) {
      map[qid] = numberLabel(range);
    }
    return map;
  }, [activeSavedPassage]);

  const handleAddEvidenceHighlight = React.useCallback((questionId, span) => {
    if (!questionId || !span) return;
    setEvidenceByQuestion((prev) => {
      const existing = prev[questionId] || [];
      const dup =
        typeof span.from === 'number' &&
        typeof span.to === 'number' &&
        existing.some((s) => s.from === span.from && s.to === span.to);
      if (dup) return prev;
      pushEvidencePast(questionId, existing);
      const nextSpan = {
        id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        ...span,
      };
      return { ...prev, [questionId]: [...existing, nextSpan] };
    });
  }, [pushEvidencePast]);

  React.useEffect(() => {
    if (focusedEvidence?.questionId && !(evidenceByQuestion[focusedEvidence.questionId]?.length > 0)) {
      // Nếu người dùng dùng gôm hoặc nhấn đúp xóa hết dẫn chứng cuối cùng -> giữ nguyên chế độ chọn để tiếp tục vẽ/tô lại ngay
      setArmedEvidence({ questionId: focusedEvidence.questionId, label: focusedEvidence.label });
      setFocusedEvidence(null);
    }
  }, [evidenceByQuestion, focusedEvidence]);

  const handleRemoveEvidenceHighlight = React.useCallback((questionId, spanId) => {
    if (!questionId) return;
    setEvidenceByQuestion((prev) => {
      const currentSpans = prev[questionId] || [];
      if (currentSpans.length === 0) return prev;
      pushEvidencePast(questionId, currentSpans);
      const nextSpans = spanId ? currentSpans.filter((s) => s.id !== spanId) : [];
      if (nextSpans.length === 0) {
        const { [questionId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [questionId]: nextSpans };
    });
  }, [pushEvidencePast]);

  // Cập nhật trực tiếp danh sách dẫn chứng của 1 câu hỏi (dùng cho cục gôm tẩy một phần nét vẽ trên ảnh)
  const handleReplaceEvidenceHighlights = React.useCallback((questionId, nextSpans, options = {}) => {
    if (!questionId) return;
    setEvidenceByQuestion((prev) => {
      if (!options?.skipHistory) {
        pushEvidencePast(questionId, prev[questionId] || []);
      }
      if (!Array.isArray(nextSpans) || nextSpans.length === 0) {
        const { [questionId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [questionId]: nextSpans };
    });
  }, [pushEvidencePast]);

  const handleUndoEvidence = React.useCallback((questionId) => {
    if (!questionId) return;
    const entry = evidenceHistoryRef.current[questionId];
    if (!entry || entry.past.length === 0) return;
    const previousSpans = entry.past[entry.past.length - 1];
    const remainingPast = entry.past.slice(0, -1);
    setEvidenceByQuestion((prev) => {
      const currentSpans = JSON.parse(JSON.stringify(prev[questionId] || []));
      evidenceHistoryRef.current[questionId] = {
        past: remainingPast,
        future: [currentSpans, ...entry.future].slice(0, 40),
      };
      setEvidenceHistoryVersion((v) => v + 1);
      if (!previousSpans || previousSpans.length === 0) {
        const { [questionId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [questionId]: previousSpans };
    });
  }, []);

  const handleRedoEvidence = React.useCallback((questionId) => {
    if (!questionId) return;
    const entry = evidenceHistoryRef.current[questionId];
    if (!entry || entry.future.length === 0) return;
    const nextSpans = entry.future[0];
    const remainingFuture = entry.future.slice(1);
    setEvidenceByQuestion((prev) => {
      const currentSpans = JSON.parse(JSON.stringify(prev[questionId] || []));
      evidenceHistoryRef.current[questionId] = {
        past: [...entry.past, currentSpans].slice(-40),
        future: remainingFuture,
      };
      setEvidenceHistoryVersion((v) => v + 1);
      if (!nextSpans || nextSpans.length === 0) {
        const { [questionId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [questionId]: nextSpans };
    });
  }, []);

  // Phím tắt Ctrl+Z / ⌘Z (Hoàn tác) và Shift+Ctrl+Z / ⇧⌘Z / Ctrl+Y (Làm lại) khi đang ở chế độ dẫn chứng
  React.useEffect(() => {
    const activeQid = armedEvidence?.questionId || focusedEvidence?.questionId || null;
    if (!activeQid || isInEditPassageMode || isEditingQuestions) return undefined;

    const onKeyDown = (e) => {
      const target = e.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = (e.key || '').toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        const entry = evidenceHistoryRef.current[activeQid];
        if (entry?.past?.length > 0) {
          e.preventDefault();
          handleUndoEvidence(activeQid);
        }
      } else if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
        const entry = evidenceHistoryRef.current[activeQid];
        if (entry?.future?.length > 0) {
          e.preventDefault();
          handleRedoEvidence(activeQid);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [armedEvidence, focusedEvidence, isInEditPassageMode, isEditingQuestions, handleUndoEvidence, handleRedoEvidence]);

  const handleToggleEvidenceMode = React.useCallback(
    (questionId, label) => {
      setFocusedEvidence(null);
      setArmedEvidence((prev) => {
        if (prev?.questionId === questionId) return null;
        return { questionId, label };
      });
      if (!isWideLayout) {
        setPassageSubTab('passage');
      }
    },
    [isWideLayout]
  );

  const handleReviewEvidence = React.useCallback(
    (questionId, label) => {
      setArmedEvidence(null);
      setFocusedEvidence((prev) => {
        if (prev?.questionId === questionId) {
          return null;
        }
        return { questionId, label, pulseKey: Date.now() };
      });
      if (!isWideLayout) {
        setPassageSubTab((prevTab) =>
          focusedEvidence?.questionId === questionId ? prevTab : 'passage'
        );
      }
    },
    [isWideLayout, focusedEvidence?.questionId]
  );

  const handleClearEvidence = React.useCallback(
    (questionId) => {
      if (!questionId) return;
      const doClear = () => {
        handleRemoveEvidenceHighlight(questionId, null);
        setArmedEvidence((prev) => (prev?.questionId === questionId ? null : prev));
        setFocusedEvidence((prev) => (prev?.questionId === questionId ? null : prev));
      };
      const label = activeQuestionLabels[questionId];
      if (showNotification) {
        showNotification({
          title: 'Xóa dẫn chứng',
          message: label
            ? `Bạn có chắc muốn xóa toàn bộ đoạn dẫn chứng của Câu ${label} không?`
            : 'Bạn có chắc muốn xóa toàn bộ đoạn dẫn chứng của câu hỏi này không?',
          type: 'danger',
          confirmText: 'Xóa dẫn chứng',
          cancelText: 'Hủy',
          onConfirm: doClear,
        });
      } else if (window.confirm(label ? `Xóa dẫn chứng của Câu ${label}?` : 'Xóa dẫn chứng của câu hỏi này?')) {
        doClear();
      }
    },
    [handleRemoveEvidenceHighlight, activeQuestionLabels, showNotification]
  );

  const handleOpenQuestions = (passage) => {
    const has = (passage?.questionGroups || []).length > 0;
    if (!has) setAddingQuestionsFor(passage.id);
    setPanelOpen(true);
    if (!isWideLayout) setPassageSubTab('questions');
  };

  const handleQuestionsSaved = (passageId, res) => {
    setAddingQuestionsFor(null);
    onPassageQuestionsSaved?.(readingList?.id, passageId, res);
  };

  /** Bố cục bài đọc + cột câu hỏi: >= 1280px chia 2 cột cuộn riêng; nhỏ hơn dùng tab con */
  const renderPassageWithQuestions = (current, passageHeader, passageBody, passageFooter = null) => {
    const plainPassage = isPassageFullscreen ? (
      <div className="flex-1 min-h-0 flex flex-col bg-white">
        {passageHeader}
        <div className="flex-1 min-h-0 overflow-y-auto">{passageBody}</div>
        {passageFooter}
      </div>
    ) : (
      <div className="flex flex-col bg-white">
        {passageHeader}
        {passageBody}
        {passageFooter}
      </div>
    );

    if (!current || isCreatingPassage || !isSavedPassageId(current.id) || !readingList?.id) {
      return plainPassage;
    }
    const hasQuestions = (current.questionGroups || []).length > 0;
    // Còn bản nháp soạn câu hỏi (vừa F5 khi đang soạn) thì mở lại cột câu hỏi
    const adding = addingQuestionsFor === current.id || Boolean(loadQuestionDraft(current.id));
    if (!hasQuestions && !adding) return plainPassage;

    const panel = (
      <QuestionPanel
        key={`questions-${current.id}`}
        listId={readingList.id}
        passage={current}
        initialEditing={!hasQuestions}
        onSaved={handleQuestionsSaved}
        onHidePanel={() => {
          if (!hasQuestions) setAddingQuestionsFor(null);
          if (isWideLayout) setPanelOpen(false);
          else setPassageSubTab('passage');
        }}
        onEditingChange={setIsEditingQuestions}
        showNotification={showNotification}
        scrollable={isWideLayout || isPassageFullscreen}
        evidenceByQuestion={evidenceByQuestion}
        armedEvidence={armedEvidence}
        focusedEvidence={focusedEvidence}
        onToggleEvidenceMode={handleToggleEvidenceMode}
        onStopEvidenceMode={() => setArmedEvidence(null)}
        onReviewEvidence={handleReviewEvidence}
        onClearEvidence={handleClearEvidence}
      />
    );

    if (isWideLayout) {
      if (!questionsPanelOpen && !adding) return plainPassage;
      return (
        <div className={isPassageFullscreen ? 'flex flex-1 min-h-0' : 'flex h-[calc(100dvh-11rem)] min-h-[480px]'}>
          <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-white">
            {passageHeader}
            {/* Không dùng overscroll-contain: cuộn hết cột thì lăn chuột chuyển sang cuộn cả trang */}
            <div className="flex-1 min-h-0 overflow-y-auto">{passageBody}</div>
            {passageFooter}
          </div>
          <aside className="w-[440px] shrink-0 border-l border-slate-200 min-h-0">{panel}</aside>
        </div>
      );
    }

    const total = countQuestions(current);
    return (
      <div className={isPassageFullscreen ? 'flex flex-col flex-1 min-h-0' : 'flex flex-col'}>
        <div className="px-5 max-sm:px-3.5 pt-3 bg-white border-b border-slate-200/70 flex items-center gap-1 shrink-0 max-lg:sticky max-lg:top-0 max-lg:z-20">
          {[
            { id: 'passage', label: 'Bài đọc' },
            { id: 'questions', label: hasQuestions ? `Câu hỏi (${total})` : 'Câu hỏi' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPassageSubTab(t.id)}
              className={`px-3.5 h-9 max-sm:h-11 text-xs font-bold border-b-2 -mb-px cursor-pointer transition-colors ${
                passageSubTab === t.id
                  ? 'border-crimson-primary text-crimson-primary'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Giữ cả hai để không mất trạng thái khi chuyển tab con */}
        <div
          className={
            passageSubTab === 'passage'
              ? isPassageFullscreen
                ? 'flex-1 min-h-0 flex flex-col bg-white'
                : 'flex flex-col bg-white'
              : 'hidden'
          }
        >
          {passageHeader}
          {isPassageFullscreen ? (
            <div className="flex-1 min-h-0 overflow-y-auto">{passageBody}</div>
          ) : (
            passageBody
          )}
          {passageFooter}
        </div>
        <div className={passageSubTab === 'questions' ? (isPassageFullscreen ? 'flex-1 min-h-0' : '') : 'hidden'}>
          {panel}
        </div>
      </div>
    );
  };
  // ==================== [/READING] ====================

  if (!readingList) return null;

  const totalCollocationsCount = listWords.reduce(
    (acc, w) => acc + w.forms.filter((f) => f.type === 'collocation' || (f.collocation && !f.pattern)).length,
    0
  );

  const displayTitle = readingList.title || readingList.fullTitle || 'Danh sách bài đọc';
  const displayCode = readingList.code || readingList.shortTitle || 'LIST';

  return (
    <div className="flex flex-col w-full pb-16">
      <div /* [MOBILE] max-sm:px-4 max-sm:gap-3: lề ngang 16px & nhịp dọc gọn trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pt-5 max-sm:pt-4 pb-1 max-w-[1600px] mx-auto w-full flex flex-col gap-4 max-sm:gap-3">
        {/* TOP BANNER: Ẩn hoàn toàn khi đang xem Kho bài đọc riêng lẻ */}
        {!isStandaloneVaultView && (
        <section /* [MOBILE] banner gọn đồng bộ trang Tất cả từ vựng */ className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#c41b26] via-[#d3212c] to-[#c61e27] shadow-lg border border-red-500/25 p-6 lg:p-7 max-sm:p-4 transition-all text-white">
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
                  {isEditing ? (
                    <input
                      type="text"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        }
                      }}
                      placeholder="MÃ"
                      className={`w-24 px-2 py-1 rounded-md text-xs font-black uppercase tracking-wider backdrop-blur-xs text-center focus:outline-none transition-all ${
                        isInlineCodeDuplicate
                          ? 'bg-red-500/90 text-white border-2 border-white shadow-[0_0_14px_rgba(239,68,68,0.6)] animate-pulse'
                          : 'bg-yellow-400/35 text-yellow-100 placeholder-yellow-200/50 border border-yellow-300/80 focus:ring-1 focus:ring-yellow-200 focus:bg-yellow-400/45 shadow-[0_0_14px_rgba(250,204,21,0.35)]'
                      }`}
                      title={isInlineCodeDuplicate ? 'Cảnh báo: Mã này đã bị trùng!' : 'Mã danh mục (nhấn Enter hoặc cây bút để lưu)'}
                    />
                  ) : (
                    /* [MOBILE] max-sm:hidden: không hiện mã danh sách trên điện thoại */
                    <span className="max-sm:hidden px-2.5 py-1 rounded-md bg-yellow-400/35 text-yellow-100 text-xs font-black uppercase tracking-wider border border-yellow-300/70 backdrop-blur-xs shrink-0 select-none shadow-[0_0_14px_rgba(250,204,21,0.35)]">
                      {displayCode}
                    </span>
                  )}

                  {isEditing ? (
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        }
                      }}
                      placeholder="Nhập tiêu đề danh mục..."
                      className="font-headline text-xl lg:text-2xl font-black text-white tracking-tight leading-none bg-transparent border-b-2 border-white/50 focus:border-white focus:outline-none px-1 py-0.5 transition-all flex-1 min-w-[200px] max-w-lg drop-shadow-xs"
                      autoFocus
                    />
                  ) : (
                    <h1 className="font-headline text-xl lg:text-2xl max-sm:text-lg font-black text-white tracking-tight leading-none max-sm:leading-snug drop-shadow-xs max-sm:flex-1 max-sm:min-w-0 max-sm:break-words">
                      {displayTitle}
                    </h1>
                  )}

                  <div className="ml-auto flex items-center gap-2 flex-wrap max-sm:ml-0 max-sm:flex-nowrap max-sm:gap-1 max-sm:shrink-0">
                    {parentFolder && (
                      /* [MOBILE] max-sm:hidden: tên thư mục đã hiển thị ở Header phía trên */
                      <span className="max-sm:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold backdrop-blur-xs border border-white/30 shadow-xs">
                        <span className="material-symbols-outlined text-[14px]">folder_open</span>
                        <span>{parentFolder.name}</span>
                      </span>
                    )}

                    {isEditing ? (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-semibold backdrop-blur-xs border border-white/35 focus-within:border-white focus-within:bg-white/30 shadow-xs transition-all">
                        <span className="material-symbols-outlined text-[14px]">menu_book</span>
                        <input
                          type="text"
                          value={editSource}
                          onChange={(e) => setEditSource(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEdit();
                            }
                          }}
                          placeholder="Nguồn..."
                          className="bg-transparent text-white placeholder-white/50 text-xs font-semibold focus:outline-none w-28 sm:w-36 transition-all"
                        />
                      </div>
                    ) : (
                      readingList.sourceReference && (
                        <span className="max-sm:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-semibold backdrop-blur-xs border border-white/30 shadow-xs">
                          <span className="material-symbols-outlined text-[14px]">menu_book</span>
                          <span>{readingList.sourceReference}</span>
                        </span>
                      )
                    )}

                    {isEditing ? (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        title="Hủy chỉnh sửa (Esc)"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-all cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    ) : (
                      onDeleteReadingList && (
                        <button
                          type="button"
                          onClick={() => onDeleteReadingList(readingList.id)}
                          title="Xóa danh sách bài đọc này"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (onEditReadingList) {
                          onEditReadingList(readingList);
                        } else {
                          handleToggleEdit();
                        }
                      }}
                      title="Thiết lập danh mục từ vựng & Quản lý bài đọc"
                      className={
                        'w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 cursor-pointer ' +
                        (isEditing
                          ? 'bg-emerald-500 text-white shadow-md ring-2 ring-emerald-300 hover:bg-emerald-600 scale-105'
                          : 'text-white/80 hover:text-white hover:bg-white/20')
                      }
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-3 w-full max-w-2xl mt-0.5">
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit();
                        }
                      }}
                      placeholder="Ghi chú / mô tả danh mục bài đọc..."
                      className="text-xs text-white/95 placeholder-white/40 font-normal bg-transparent border-b border-white/30 focus:border-white focus:outline-none px-1 py-0.5 flex-1 transition-all"
                    />
                    <span className="text-[11px] text-white/60 shrink-0 font-medium select-none">
                      (Nhấn <b>Enter</b> hoặc <b>Ctrl+S</b> để lưu)
                    </span>
                  </div>
                ) : (
                  <>
                    {/* [MOBILE] Hiển thị nguồn tài liệu gọn dưới tiêu đề nếu có */}
                    {readingList.sourceReference && (
                      <div className="hidden max-sm:flex items-center gap-1.5 text-[11px] text-rose-100/90 font-medium truncate">
                        <span className="material-symbols-outlined text-[14px] shrink-0">menu_book</span>
                        <span className="truncate">{readingList.sourceReference}</span>
                      </div>
                    )}
                    {readingList.note && readingList.note.trim() ? (
                      <p className="text-xs text-white/90 leading-relaxed font-normal max-sm:hidden">
                        {readingList.note}
                      </p>
                    ) : null}
                  </>
                )}
              </div>

              {/* Lưới 4 Thẻ thống kê trong suốt kiểu kính mờ (PC/tablet; mobile thay bằng dải số liệu gọn phía dưới) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 max-sm:hidden">
                {/* Thẻ 1: Total Words */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">format_list_bulleted</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">Total Words</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {allReadingListWords.length}
                    </span>
                  </div>
                </div>

                {/* Thẻ 2: High Band Words */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">High Band Words</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {readingList.highBandWords || 0}
                    </span>
                  </div>
                </div>

                {/* Thẻ 3: Collocations */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center gap-3 border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center text-white shrink-0 border border-white/20">
                    <span className="material-symbols-outlined text-[20px]">hub</span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">Collocations</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {totalCollocationsCount || readingList.collocations || 0}
                    </span>
                  </div>
                </div>

                {/* Thẻ 4: Mastery Level */}
                <div className="bg-white/15 hover:bg-white/20 transition-colors rounded-xl p-3 flex items-center justify-between border border-white/25 backdrop-blur-xs shadow-xs">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 truncate">Mastery Level</span>
                    <span className="font-headline text-lg font-black text-white leading-none mt-0.5">
                      {readingList.masteryLevel || 0}%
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
                        strokeDasharray={`${readingList.masteryLevel || 0}, 100`}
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
                    onStartFlashcard(listWords, displayTitle);
                  }
                }}
                disabled={listWords.length === 0}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 max-sm:order-2 max-sm:h-10 max-sm:px-2 max-sm:py-0 max-sm:gap-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold border border-white/60 hover:border-white shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                {/* Vệt ánh sáng xám quét qua nút */}
                <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-slate-300/40 to-transparent transition-transform duration-700 ease-in-out pointer-events-none max-sm:hidden" />

                <span className="material-symbols-outlined text-[18px] max-sm:text-[15px] text-crimson-primary transition-transform duration-300 group-hover:scale-110 relative z-10 shrink-0">style</span>
                <span className="relative z-10 max-sm:hidden">Luyện Flashcard ({listWords.length} từ)</span>
                <span className="relative z-10 hidden max-sm:inline text-[11px] truncate">Flashcard</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  if (onStartQuiz) {
                    const quizWords = listWords.length > 0 ? listWords : allReadingListWords;
                    onStartQuiz(quizWords, displayTitle, e);
                  }
                }}
                disabled={allReadingListWords.length === 0}
                className="group relative overflow-hidden inline-flex items-center justify-center gap-2 max-sm:order-3 max-sm:h-10 max-sm:px-2 max-sm:py-0 max-sm:gap-1 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold border border-white/60 hover:border-white shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                {/* Vệt ánh sáng xám quét qua nút */}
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
                {/* Vệt ánh sáng xám quét qua nút */}
                <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-slate-300/40 to-transparent transition-transform duration-700 ease-in-out pointer-events-none max-sm:hidden" />

                <span className="material-symbols-outlined text-[19px] max-sm:text-[16px] text-crimson-primary max-sm:text-[#b91c1c] transition-transform duration-300 group-hover:scale-110 relative z-10 shrink-0">add_circle</span>
                <span className="relative z-10 max-sm:hidden">Thêm từ vào List này</span>
                <span className="relative z-10 hidden max-sm:inline text-[11px] truncate">Thêm từ</span>
              </button>
            </div>

            {/* [MOBILE] Dải 4 chỉ số tinh gọn 1 hàng có đường kẻ mảnh phân tách, đồng bộ cover Tất cả từ vựng */}
            <dl className="hidden max-sm:grid max-sm:grid-cols-4 max-sm:w-full max-sm:items-stretch max-sm:gap-x-1 max-sm:pt-3 max-sm:border-t max-sm:border-white/20">
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Từ vựng
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {allReadingListWords.length}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  High Band
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {readingList.highBandWords || 0}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Collocation
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {totalCollocationsCount || readingList.collocations || 0}
                </dd>
              </div>
              <div className="flex flex-col-reverse items-center text-center justify-end min-w-0">
                <dt className="text-[10px] leading-tight font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                  Thành thạo
                </dt>
                <dd className="font-headline text-lg font-extrabold text-white leading-none tabular-nums">
                  {readingList.masteryLevel || 0}%
                </dd>
              </div>
            </dl>
          </div>
        </section>
        )}
        {/* READING PASSAGE COLLAPSIBLE SECTION (Hỗ trợ nhiều bài đọc TipTap) */}
        {passageList.length > 0 || isCreatingPassage ? (() => {
          const passageSection = (
            <section
              className={
                isPassageFullscreen
                  ? 'fixed inset-0 z-[55] bg-white flex flex-col overflow-hidden'
                  : 'bg-card-white rounded-2xl border border-slate-line/80 shadow-xs overflow-hidden transition-all'
              }
            >
              {!isPassageFullscreen && (
                <div className="w-full px-5 py-3.5 max-sm:px-3.5 max-sm:py-2.5 bg-slate-50/80 border-b border-slate-line/60 flex items-center justify-between gap-3 text-left shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[20px] text-crimson-primary shrink-0">
                      menu_book
                    </span>
                    <span className="font-headline font-bold text-sm text-text-high-contrast truncate">
                      Tài liệu liên quan
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPassageFullscreen(true);
                        setShowPassage(true);
                      }}
                      className="h-7 px-2 max-sm:w-7 max-sm:px-0 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer border text-slate-500 hover:text-crimson-primary hover:bg-slate-100 border-slate-200/80 hover:border-crimson-primary/40"
                      title="Mở rộng toàn màn hình"
                      aria-label="Mở rộng toàn màn hình"
                    >
                      <span className="material-symbols-outlined text-[16px]">fullscreen</span>
                      <span className="max-sm:hidden">Toàn màn hình</span>
                    </button>

                    <button
                      ref={addPassageBtnRef}
                      type="button"
                      onClick={() => {
                        if (onOpenRedeemShareCode) {
                          if (!isAddPassageMenuOpen) updateAddPassageMenuPosition();
                          setIsAddPassageMenuOpen((prev) => !prev);
                        } else {
                          handleAddNewPassageInline();
                        }
                      }}
                      disabled={isSavingPassage}
                      aria-haspopup={onOpenRedeemShareCode ? 'menu' : undefined}
                      aria-expanded={onOpenRedeemShareCode ? isAddPassageMenuOpen : undefined}
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
                        isAddPassageMenuOpen
                          ? 'text-crimson-primary bg-slate-100 border-crimson-primary/40'
                          : 'text-slate-500 hover:text-crimson-primary hover:bg-slate-100 border-slate-200/80 hover:border-crimson-primary/40'
                      }`}
                      title={onOpenRedeemShareCode ? 'Thêm bài đọc hoặc nhập mã' : 'Thêm bài đọc mới'}
                      aria-label={onOpenRedeemShareCode ? 'Thêm bài đọc hoặc nhập mã' : 'Thêm bài đọc mới'}
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                    </button>

                    {isAddPassageMenuOpen &&
                      onOpenRedeemShareCode &&
                      createPortal(
                        <div
                          ref={addPassageMenuRef}
                          role="menu"
                          style={{
                            position: 'fixed',
                            top: `${addPassageMenuPos.top}px`,
                            left: `${addPassageMenuPos.left}px`,
                          }}
                          className="z-[65] w-52 p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-xl flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsAddPassageMenuOpen(false);
                              handleAddNewPassageInline();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer group"
                          >
                            <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 group-hover:text-crimson-primary group-hover:border-crimson-primary/30 flex items-center justify-center shrink-0 transition-colors">
                              <span className="material-symbols-outlined text-[15px]">note_add</span>
                            </span>
                            <span className="leading-tight">Tạo bài đọc mới</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsAddPassageMenuOpen(false);
                              onOpenRedeemShareCode(readingList?.id);
                            }}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 transition-colors cursor-pointer group"
                          >
                            <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 group-hover:text-crimson-primary group-hover:border-crimson-primary/30 flex items-center justify-center shrink-0 transition-colors">
                              <span className="material-symbols-outlined text-[15px]">key</span>
                            </span>
                            <span className="leading-tight">Nhập mã bài đọc</span>
                          </button>
                        </div>,
                        document.body
                      )}

                    <button
                      type="button"
                      onClick={() => setShowPassage(!showPassage)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-text-high-contrast hover:bg-slate-200/60 transition-colors cursor-pointer border border-slate-200/80"
                      title={showPassage ? 'Thu gọn' : 'Xem nội dung'}
                      aria-label={showPassage ? 'Thu gọn' : 'Xem nội dung'}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassage ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {showPassage && (
                <div className={`flex flex-col bg-white ${isPassageFullscreen ? 'flex-1 min-h-0' : ''}`}>
                  {/* Tabs bài đọc (luôn hiện khi ở toàn màn hình để chứa nút Thu gọn sát mép phải, hoặc khi có từ 2 bài trở lên) */}
                  {(isPassageFullscreen || passageList.length > 1 || (isCreatingPassage && passageList.length > 0)) && (
                    <div
                      onDragOver={(e) => {
                        if (draggedPassageIndexRef.current !== null) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          updatePassageAutoScroll(e.clientX, e.clientY);
                        }
                      }}
                      onDrop={(e) => {
                        if (draggedPassageIndexRef.current !== null) {
                          handlePassageDrop(e);
                        }
                      }}
                      className="pl-[17px] pr-5 pt-2.5 pb-0 bg-slate-50/50 border-b border-slate-200/70 flex items-center shrink-0 max-sm:pl-[11px] max-sm:pr-3.5"
                    >
                    <div
                      ref={tabsScrollRef}
                      onWheel={(e) => {
                        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                          e.currentTarget.scrollLeft += e.deltaY;
                        }
                      }}
                      className="flex items-center gap-1.5 pl-[3px] overflow-x-auto overflow-y-hidden thin-scrollbar-x flex-1 min-w-0 -mb-px"
                    >
                      {passageList.map((p, idx) => {
                        const isActive = !isCreatingPassage && activePassageIndex === idx;
                        const isBeingDragged = draggedPassageIndex === idx;
                        const isDragOver = dragOverPassageIndex === idx;
                        const passageTitle = p.title || `Bài đọc ${idx + 1}`;
                        const canDrag = !isInEditPassageMode && passageList.length > 1;

                        return (
                          <button
                            key={p.id || idx}
                            type="button"
                            title=""
                            data-passage-tab-index={idx}
                            draggable={canDrag}
                            onMouseDown={() => handleTabMouseLeave()}
                            onDragStart={(e) => handlePassageDragStart(e, idx)}
                            onDragOver={(e) => handlePassageDragOver(e, idx)}
                            onDragLeave={(e) => handlePassageDragLeave(e, idx)}
                            onDrop={(e) => {
                              e.stopPropagation();
                              handlePassageDrop(e, idx);
                            }}
                            onDragEnd={handlePassageDragEnd}
                            onClick={() => {
                              if (dragOccurredRef.current) return;
                              if (isCreatingPassage) {
                                setIsCreatingPassage(false);
                                setIsEditingPassage(false);
                              }
                              setActivePassageIndex(idx);
                              handleTabMouseLeave();
                            }}
                            onMouseEnter={(e) => {
                              if (draggedPassageIndex === null) {
                                handleTabMouseEnter(e, passageTitle);
                              }
                            }}
                            onMouseLeave={handleTabMouseLeave}
                            className={`w-40 sm:w-44 px-3.5 py-2 rounded-t-xl text-xs font-bold transition-colors flex items-center gap-2 shrink-0 border-t-2 border-x-2 border-b select-none ${
                              canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            } ${
                              isBeingDragged
                                ? 'opacity-40 cursor-grabbing !border-b-slate-200/70'
                                : isDragOver
                                ? (isActive
                                    ? 'bg-surface-crimson-subtle/50 text-crimson-primary border-crimson-primary !border-b-white z-10'
                                    : 'bg-slate-200/80 text-slate-900 border-crimson-primary/70 !border-b-slate-200/70')
                                : isActive
                                ? 'bg-white text-crimson-primary border-border-crimson-tint !border-b-white z-10 shadow-xs'
                                : 'bg-slate-100/60 text-slate-600 border-slate-200/80 !border-b-slate-200/70 hover:text-slate-900 hover:bg-slate-100 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`material-symbols-outlined text-[17px] shrink-0 ${
                                isActive ? 'text-crimson-primary' : 'text-slate-400 group-hover:text-slate-600'
                              }`}
                            >
                              {isImageOnlyPassage(p?.content) ? 'image' : 'article'}
                            </span>
                            <span title="" className="line-clamp-1 flex-1 text-left">
                              {passageTitle}
                            </span>
                          </button>
                        );
                      })}

                      {/* Tab bài đọc mới đang thêm */}
                      {isCreatingPassage && (
                        <div className="w-40 sm:w-44 px-3.5 py-2 rounded-t-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 border-t-2 border-x-2 border-b bg-white text-crimson-primary border-border-crimson-tint !border-b-white z-10 shadow-xs select-none">
                          <span className="material-symbols-outlined text-[17px] text-crimson-primary shrink-0">
                            note_add
                          </span>
                          <span className="line-clamp-1 flex-1 text-left">
                            {editingPassageTitle.trim() || `Bài đọc ${passageList.length + 1}`}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Nút Thu gọn ghim sát mép phải ngoài cùng thanh tab khi ở chế độ toàn màn hình */}
                    {isPassageFullscreen && (
                      <div className="pl-3 pb-2 shrink-0 flex items-center">
                        <button
                          type="button"
                          onClick={() => setIsPassageFullscreen(false)}
                          className="h-7 px-2.5 max-sm:w-7 max-sm:px-0 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer bg-crimson-primary hover:bg-crimson-dark text-white border border-crimson-primary shadow-2xs"
                          title="Thoát toàn màn hình (ESC)"
                          aria-label="Thoát toàn màn hình"
                        >
                          <span className="material-symbols-outlined text-[16px]">fullscreen_exit</span>
                          <span className="max-sm:hidden">Thu gọn</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Nội dung bài đọc hiện tại */}
                {(() => {
                  const current = isCreatingPassage
                    ? {
                        title: editingPassageTitle,
                        content:
                          editingPassageMode === 'image'
                            ? buildImagePassageHtml(editingPassageImages)
                            : editingPassageContent,
                        wordCount: editingPassageMode === 'image' ? 0 : editingPassageWordCount,
                      }
                    : (passageList[activePassageIndex] || passageList[0]);
                  if (!current && !isCreatingPassage) return null;
                  const currentPassageImages = extractPassageImages(current?.content || '');
                  const isCurrentImagePassage = isImageOnlyPassage(current?.content || '');
                  const isCurrentPassageEmpty = isEmptyPassageContent(current?.content || '');

                  const hasEditingPassageContent =
                    editingPassageMode === 'image'
                      ? editingPassageImages.length > 0 || isUploadingPassageImage
                      : !isEmptyPassageContent(editingPassageContent);

                  const passageHeader = (
                    <div className="px-5 sm:px-6 py-3.5 sm:py-4 max-sm:px-3.5 max-sm:py-3 border-b border-slate-200/80 bg-white shrink-0">
                      {/* Sub-header trong bài đọc */}
                      <div className="flex items-center justify-between min-h-[34px] flex-wrap gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2 flex-wrap sm:flex-nowrap">
                          <span className="w-6 h-6 rounded-lg bg-crimson-primary text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {isCreatingPassage ? passageList.length + 1 : activePassageIndex + 1}
                          </span>
                          {isInEditPassageMode ? (
                            <>
                              <input
                                type="text"
                                value={editingPassageTitle}
                                onChange={(e) => setEditingPassageTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Tab') {
                                    if (editingPassageMode === 'text') {
                                      e.preventDefault();
                                      if (passageEditorRef.current) {
                                        passageEditorRef.current.commands?.focus?.('end');
                                      } else {
                                        const proseMirrorEl = document.querySelector('.tiptap-content .ProseMirror');
                                        proseMirrorEl?.focus();
                                      }
                                    }
                                  }
                                }}
                                placeholder={isCreatingPassage ? `Nhập tiêu đề bài đọc ${passageList.length + 1}...` : "Nhập tiêu đề bài đọc..."}
                                autoFocus={isCreatingPassage}
                                className="font-bold text-xs sm:text-sm text-crimson-primary bg-white border border-slate-200 rounded-lg px-2.5 py-1 focus:border-slate-300 focus:outline-none flex-1 min-w-[160px] max-w-md shadow-2xs"
                              />

                              {/* Nút chuyển đổi dạng Văn bản / Hình ảnh — chỉ hiện khi bài đọc chưa có nội dung */}
                              {!hasEditingPassageContent && (
                                <div
                                  className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200/80 shrink-0"
                                  role="tablist"
                                  aria-label="Chế độ nhập bài đọc"
                                >
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={editingPassageMode === 'text'}
                                    onClick={() => handleSwitchPassageMode('text')}
                                    className={`h-7 px-2.5 rounded-lg text-[11.5px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                      editingPassageMode === 'text'
                                        ? 'bg-white text-crimson-primary shadow-2xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                    title="Soạn bài đọc dạng văn bản"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">article</span>
                                    <span>Văn bản</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={editingPassageMode === 'image'}
                                    onClick={() => handleSwitchPassageMode('image')}
                                    className={`h-7 px-2.5 rounded-lg text-[11.5px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                      editingPassageMode === 'image'
                                        ? 'bg-white text-crimson-primary shadow-2xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                    title="Tải lên hoặc dán ảnh chụp đề bài (TOEIC vé, hóa đơn, báo...)"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">image</span>
                                    <span>Hình ảnh</span>
                                  </button>
                                </div>
                              )}
                            </>
                          ) : (
                            <h3 className="font-headline font-bold text-sm sm:text-base text-crimson-primary truncate">
                              {current?.title || `Bài đọc ${activePassageIndex + 1}`}
                            </h3>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                          {/* [READING] Nút di chuyển bài đọc sang danh sách từ vựng */}
                          {!isInEditPassageMode &&
                            isSavedPassageId(current?.id) &&
                            onMovePassageToList && (
                              <button
                                type="button"
                                onClick={handleOpenAssignModal}
                                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                                title="Di chuyển bài đọc đến danh sách từ vựng"
                                aria-label="Di chuyển bài đọc đến danh sách từ vựng"
                              >
                                <span className="material-symbols-outlined text-[17px]">swap_horiz</span>
                              </button>
                            )}

                          {/* [READING] Nút chia sẻ bài đọc bằng mã */}
                          {!isInEditPassageMode && isSavedPassageId(current?.id) && (
                            <button
                              type="button"
                              onClick={() => setSharePassage(current)}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                              title="Chia sẻ bài đọc bằng mã"
                              aria-label="Chia sẻ bài đọc bằng mã"
                            >
                              <span className="material-symbols-outlined text-[17px]">share</span>
                            </button>
                          )}

                          {/* Nút Sao chép (Icon only - màu xám) - ẩn khi đang soạn thảo, bài ảnh hoặc bài trống */}
                          {!isInEditPassageMode && !isCurrentImagePassage && !isCurrentPassageEmpty && (
                            <button
                              type="button"
                              onClick={() => handleCopyPassage(current?.content)}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                              title={isCopied ? 'Đã sao chép nội dung!' : 'Sao chép nội dung bài đọc'}
                            >
                              <span className="material-symbols-outlined text-[17px]">
                                {isCopied ? 'check' : 'content_copy'}
                              </span>
                            </button>
                          )}

                          {/* Nút Cây bút (Khi ấn vào lập tức chuyển sang màu đỏ) */}
                          <button
                            type="button"
                            onClick={handleToggleEditPassage}
                            disabled={
                              isSavingPassage ||
                              isUploadingPassageImage ||
                              isEditingQuestions ||
                              (isInEditPassageMode && !hasEditingPassageContent)
                            }
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              isInEditPassageMode
                                ? 'bg-crimson-primary text-white border border-crimson-primary shadow-xs ring-2 ring-crimson-primary/20'
                                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200'
                            }`}
                            title={
                              isSavingPassage
                                ? 'Đang lưu...'
                                : isInEditPassageMode
                                ? !hasEditingPassageContent
                                  ? 'Vui lòng nhập nội dung bài đọc trước khi lưu'
                                  : isCreatingPassage
                                  ? 'Lưu bài đọc mới'
                                  : 'Lưu thay đổi bài đọc'
                                : 'Chỉnh sửa bài đọc này ngay tại đây'
                            }
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              {isSavingPassage ? 'sync' : isInEditPassageMode ? 'check' : 'edit'}
                            </span>
                          </button>

                          {/* Nút Hủy (khi đang edit) hoặc Nút Thùng rác (khi đang xem) */}
                          {isInEditPassageMode ? (
                            <button
                              type="button"
                              onClick={handleCancelEditPassage}
                              disabled={isSavingPassage}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
                              title="Hủy bỏ"
                            >
                              <span className="material-symbols-outlined text-[17px]">close</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeletePassage(activePassageIndex)}
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-crimson-primary hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200 hover:border-crimson-primary/40"
                              title="Xóa bài đọc này"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          )}

                          {/* [READING] Nút câu hỏi: đặt ngoài cùng bên phải để mở cột câu hỏi / thêm câu hỏi */}
                          {!isInEditPassageMode && isSavedPassageId(current?.id) && (() => {
                            const qCount = countQuestions(current);
                            const isAddingHere =
                              addingQuestionsFor === current.id || Boolean(loadQuestionDraft(current.id));
                            const panelVisible =
                              (qCount > 0 || isAddingHere) &&
                              (isWideLayout ? questionsPanelOpen || isAddingHere : passageSubTab === 'questions');
                            if (isEditingQuestions) return null;
                            if (qCount > 0 && isWideLayout && panelVisible) return null;
                            if (qCount === 0 && isAddingHere) return null;
                            if (qCount > 0 && !isWideLayout) return null; // đã có tab con "Câu hỏi"
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenQuestions(current)}
                                className="h-8 px-2.5 max-sm:w-8 max-sm:px-0 rounded-xl inline-flex items-center justify-center gap-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200 text-xs font-bold"
                                title={qCount > 0 ? 'Hiện cột câu hỏi' : 'Thêm câu hỏi đọc hiểu cho bài này'}
                              >
                                <span className="material-symbols-outlined text-[17px]">{qCount > 0 ? 'right_panel_open' : 'add'}</span>
                                <span className="max-sm:hidden">{qCount > 0 ? 'Câu hỏi' : 'Thêm câu hỏi'}</span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  );

                  const currentExamCategory = normalizeExamCategory(current?.examCategory || '');
                  const currentTopics = normalizeTopics(current?.topics);
                  const hasCurrentTaxonomy = Boolean(currentExamCategory || currentTopics.length > 0);

                  const passageBody = (
                    <div className="px-5 sm:px-6 pt-3 pb-5 sm:pb-6 max-sm:px-3.5 max-sm:pt-3 max-sm:pb-3.5 flex flex-col gap-3">
                      {/* Dải nhãn Phạm trù & Chủ đề ở chế độ xem (nằm trong thân bài để không làm lệch đường kẻ header) */}
                      {!isInEditPassageMode && hasCurrentTaxonomy && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {currentExamCategory && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold tracking-wide">
                              <span className="material-symbols-outlined text-[12px]">school</span>
                              <span>{currentExamCategory}</span>
                            </span>
                          )}
                          {currentTopics.map((topic) => (
                            <span
                              key={topic}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold"
                            >
                              <span>{topic}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Vùng hiển thị hoặc Soạn thảo TipTap / Hình ảnh ngay tại bài đọc */}
                      {isInEditPassageMode ? (
                        <div className="flex flex-col gap-3 animate-in fade-in duration-150">
                          {restoredDraftAt && (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="material-symbols-outlined text-[16px] text-amber-600 shrink-0">history</span>
                                <span className="leading-snug">
                                  Đã khôi phục bản nháp chưa lưu lúc{' '}
                                  <strong className="font-bold">{formatDraftTime(restoredDraftAt)}</strong>. Nhấn{' '}
                                  <strong className="font-bold">{isCreatingPassage ? 'Thêm bài đọc' : 'Lưu thay đổi'}</strong> để đồng bộ lên máy chủ.
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setRestoredDraftAt(null)}
                                className="p-0.5 rounded-md text-amber-600 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
                                title="Ẩn thông báo"
                              >
                                <span className="material-symbols-outlined text-[15px]">close</span>
                              </button>
                            </div>
                          )}

                          {/* Phạm trù & Chủ đề bài đọc */}
                          <PassageTaxonomyFields
                            examCategory={editingPassageExamCategory}
                            onChangeExamCategory={setEditingPassageExamCategory}
                            topics={editingPassageTopics}
                            onChangeTopics={setEditingPassageTopics}
                            examOptions={userExamOptions}
                            topicSuggestions={userTopicSuggestions}
                          />

                          {editingPassageMode === 'image' ? (
                            <PassageImageEditor
                              images={editingPassageImages}
                              onChange={setEditingPassageImages}
                              onUploadingChange={setIsUploadingPassageImage}
                            />
                          ) : (
                            <TipTapEditor
                              editorRef={passageEditorRef}
                              content={editingPassageContent}
                              onSaveShortcut={handleSaveInlinePassage}
                              onChange={(html, wc) => {
                                setEditingPassageContent(html);
                                setEditingPassageWordCount(wc);
                              }}
                              placeholder="Dán hoặc soạn thảo bài đọc, transcript nghe... Hỗ trợ in đậm, in nghiêng, highlight từ vựng quan trọng."
                              minHeight="220px"
                            />
                          )}

                          <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] text-text-muted select-none">
                          {editingPassageMode === 'image' ? (
                                <span>
                                  Mẹo: Chụp màn hình rồi nhấn{' '}
                                  <kbd className="inline-flex items-center px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200 text-[10px] font-mono font-bold shadow-2xs">
                                    Ctrl + V
                                  </kbd>{' '}
                                  để dán trực tiếp
                                </span>
                              ) : (
                                <>
                                  <span>Mẹo: Nhấn</span>
                                  <kbd className="inline-flex items-center px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200 text-[10px] font-mono font-bold shadow-2xs">
                                    Ctrl + Enter
                                  </kbd>
                                  <span>để lưu nhanh</span>
                                </>
                              )}
                              {draftSavedAt && (
                                <span
                                  className="inline-flex items-center gap-1 ml-1.5 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10.5px] font-medium"
                                  title="Bản nháp được tự động lưu cục bộ trong trình duyệt để không mất nội dung khi F5 hoặc mất mạng"
                                >
                                  <span className="material-symbols-outlined text-[12px]">cloud_done</span>
                                  <span>Đã lưu nháp {formatDraftTime(draftSavedAt)}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 ml-auto">
                              <button
                                type="button"
                                onClick={handleCancelEditPassage}
                                disabled={isSavingPassage}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                Hủy bỏ
                              </button>

                              <button
                                type="button"
                                onClick={handleSaveInlinePassage}
                                disabled={isSavingPassage || isUploadingPassageImage || !hasEditingPassageContent}
                                title={!hasEditingPassageContent ? 'Vui lòng nhập nội dung bài đọc trước khi lưu' : undefined}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                {isSavingPassage || isUploadingPassageImage ? (
                                  <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>{isUploadingPassageImage ? 'Đang tải ảnh...' : 'Đang lưu...'}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="material-symbols-outlined text-[15px]">check</span>
                                    <span>{isCreatingPassage ? 'Thêm bài đọc' : 'Lưu thay đổi'}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : isCurrentImagePassage ? (
                        <PassageImageViewer
                          images={currentPassageImages}
                          inlineZoom={imageInlineZoom}
                          drawTool={imageDrawTool}
                          normalDrawActive={isImageNormalDrawActive}
                          drawColor={imageDrawColor}
                          drawStrokeWidth={imageDrawStrokeWidth}
                          freeAnnotations={freeImageAnnotations}
                          onAddFreeAnnotation={handleAddFreeAnnotation}
                          onRemoveFreeAnnotation={handleRemoveFreeAnnotation}
                          onReplaceFreeAnnotations={handleReplaceFreeAnnotations}
                          onPushFreeHistory={pushFreeAnnotationHistory}
                          lightboxRequest={imageLightboxRequest}
                          evidenceByQuestion={evidenceByQuestion}
                          armedEvidence={armedEvidence}
                          focusedEvidence={focusedEvidence}
                          questionLabels={activeQuestionLabels}
                          onAddEvidenceHighlight={handleAddEvidenceHighlight}
                          onRemoveEvidenceHighlight={handleRemoveEvidenceHighlight}
                          onReplaceEvidenceHighlights={handleReplaceEvidenceHighlights}
                          onPushEvidenceHistory={pushEvidencePast}
                        />
                      ) : isCurrentPassageEmpty ? (
                        <div className="my-4 rounded-2xl border-2 border-dashed border-slate-200/90 bg-slate-50/70 p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-400">
                            <span className="material-symbols-outlined text-[26px]">post_add</span>
                          </div>
                          <div className="flex flex-col gap-1 max-w-md">
                            <h4 className="font-headline font-bold text-sm text-slate-800">
                              Bài đọc này chưa có nội dung
                            </h4>
                            <p className="text-xs text-slate-500">
                              Chọn định dạng phù hợp để thêm nội dung (văn bản IELTS hoặc ảnh chụp đề TOEIC).
                            </p>
                          </div>
                          <div className="flex items-center justify-center gap-2.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleStartEditPassageWithMode('text')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-crimson-primary/50 text-slate-800 hover:text-crimson-primary text-xs font-bold shadow-2xs transition-all cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px] text-crimson-primary">article</span>
                              <span>Nhập dạng văn bản</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartEditPassageWithMode('image')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[17px]">image</span>
                              <span>Tải lên dạng hình ảnh</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="relative">
                          <ReadingPassageReader
                            key={`passage-reader-${activePassageIndex}-${current?.id || 'p'}-${readingListVocabs.map((v) => v.id || v.word).join('_')}`}
                            content={current?.content}
                            vocabs={readingListVocabs}
                            activeVocabWord={hoveredVocabWord}
                            onSelectVocabWord={handleScrollToVocab}
                            onSaveHighlight={handleSaveHighlight}
                            isQuickHighlightActive={
                              isQuickHighlightActive &&
                              !isImageNormalDrawActive &&
                              !armedEvidence?.questionId &&
                              !focusedEvidence?.questionId
                            }
                            quickHighlightColor={quickHighlightColor}
                            evidenceByQuestion={evidenceByQuestion}
                            armedEvidence={armedEvidence}
                            focusedEvidence={focusedEvidence}
                            questionLabels={activeQuestionLabels}
                            onAddEvidenceHighlight={handleAddEvidenceHighlight}
                            onRemoveEvidenceHighlight={handleRemoveEvidenceHighlight}
                            paragraphLabels={Boolean(current?.paragraphLabels) && !countLabelledParagraphs(current?.content)} // [READING] bài đã có nhãn A., B. sẵn thì không vẽ thêm
                            disableHighlightUndo={isImageNormalDrawActive}
                            onAddVocabFromSelection={
                              onOpenAddModal
                                ? (selectedWord, selectionContext) => onOpenAddModal({ word: selectedWord, context: selectionContext })
                                : undefined
                            }
                          />
                          <PassageDrawingOverlay
                            drawActive={
                              isImageNormalDrawActive &&
                              !armedEvidence?.questionId &&
                              !focusedEvidence?.questionId
                            }
                            hidden={Boolean(armedEvidence?.questionId || focusedEvidence?.questionId)}
                            drawTool={imageDrawTool}
                            drawColor={imageDrawColor}
                            drawStrokeWidth={imageDrawStrokeWidth}
                            annotations={freeImageAnnotations}
                            onAddAnnotation={handleAddFreeAnnotation}
                            onRemoveAnnotation={handleRemoveFreeAnnotation}
                            onReplaceAnnotations={handleReplaceFreeAnnotations}
                            onPushHistory={pushFreeAnnotationHistory}
                          />
                        </div>
                      )}
                    </div>
                  );
                  const activeEvidenceQidForFooter = armedEvidence?.questionId || focusedEvidence?.questionId || null;
                  const isEvidenceActiveForFooter = Boolean(activeEvidenceQidForFooter);
                  const showPassageFooter = !isInEditPassageMode && !isCurrentPassageEmpty;

                  const passageFooter = showPassageFooter ? (() => {
                    const histEntry = activeEvidenceQidForFooter
                      ? evidenceHistoryRef.current[activeEvidenceQidForFooter]
                      : null;
                    const isImageEv = isCurrentImagePassage && isEvidenceActiveForFooter;
                    const canUndo = isImageEv
                      ? Boolean(histEntry?.past?.length > 0)
                      : freeAnnotationHistoryRef.current.past.length > 0;
                    const canRedo = isImageEv
                      ? Boolean(histEntry?.future?.length > 0)
                      : freeAnnotationHistoryRef.current.future.length > 0;
                    const showDrawTools = isImageEv || (!isEvidenceActiveForFooter && isImageNormalDrawActive);
                    const activeToolCls = isImageEv
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'bg-slate-900 text-white shadow-2xs';
                    const currentWidthMeta =
                      IMAGE_DRAW_WIDTHS.find((w) => w.value === imageDrawStrokeWidth) || IMAGE_DRAW_WIDTHS[1];
                    const stepZoom = (delta) =>
                      setImageInlineZoom((prev) =>
                        Math.min(2, Math.max(0.5, Math.round((prev + delta) * 100) / 100))
                      );

                    return (
                      <div className="shrink-0 px-5 sm:px-6 py-3 max-sm:px-3.5 max-sm:pb-4 border-t border-slate-200 bg-white flex items-center justify-between gap-2.5 flex-wrap min-h-[65px]">
                        {/* Mép trái: Mẹo thao tác nhanh */}
                        <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-500 select-none">
                          {!isCurrentImagePassage && (
                            <span className="inline-flex items-center gap-1">
                              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                                Double click
                              </kbd>
                              <span>xóa highlight</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                              Giữ Shift
                            </kbd>
                            <span>vẽ đường thẳng</span>
                          </span>
                        </div>

                        {/* Mép phải: Cụm công cụ Highlight, Vẽ & Zoom (công cụ mở rộng hiện bên trái để nút bấm không bị nhảy khỏi con trỏ) */}
                        <div className="ml-auto flex items-center gap-2 flex-wrap justify-end">
                        <div
                          ref={imageDrawPopoverRef}
                          className="relative inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 border border-slate-200/90 text-slate-600 flex-wrap"
                        >
                          {/* Các công cụ vẽ mở rộng đặt bên trái nút Vẽ để nút Vẽ luôn đứng yên dưới con trỏ */}
                          {showDrawTools && (
                            <>
                              <button
                                type="button"
                                onClick={() => setImageDrawTool('rect')}
                                title="Khoanh vùng chữ nhật"
                                className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  imageDrawTool === 'rect'
                                    ? activeToolCls
                                    : 'hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[16px]">crop_free</span>
                                <span className="hidden sm:inline">Khung</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setImageDrawTool('freehand')}
                                title="Bút vẽ tự do (giữ Shift để vẽ đường thẳng)"
                                className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  imageDrawTool === 'freehand'
                                    ? activeToolCls
                                    : 'hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[16px]">draw</span>
                                <span className="hidden sm:inline">Bút</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setImageDrawTool('eraser')}
                                title="Cục gôm — kéo qua để tẩy một phần nét vẽ hoặc xóa khung"
                                className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  imageDrawTool === 'eraser'
                                    ? 'bg-rose-600 text-white shadow-2xs'
                                    : 'hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[16px]">ink_eraser</span>
                                <span className="hidden sm:inline">Gôm</span>
                              </button>

                              {/* Màu vẽ & Độ dày nét (mở hướng lên trên để không bị khuất đáy màn hình) */}
                              {!isImageEv && (
                                <>
                                  <span className="w-px h-4 bg-slate-300/80 mx-0.5" />
                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenImageDrawPopover((prev) => (prev === 'color' ? null : 'color'))
                                      }
                                      title="Chọn màu vẽ"
                                      className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                                        openImageDrawPopover === 'color' ? 'bg-white shadow-2xs' : 'hover:bg-white'
                                      }`}
                                    >
                                      <span
                                        className="w-4 h-4 rounded-full border border-black/15 shadow-2xs"
                                        style={{ backgroundColor: imageDrawColor }}
                                      />
                                    </button>
                                    {openImageDrawPopover === 'color' && (
                                      <div className="absolute right-0 bottom-full mb-1.5 p-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-40 flex items-center gap-1">
                                        {IMAGE_DRAW_COLORS.map((c) => {
                                          const active = imageDrawColor === c.value;
                                          return (
                                            <button
                                              key={c.value}
                                              type="button"
                                              onClick={() => {
                                                setImageDrawColor(c.value);
                                                setOpenImageDrawPopover(null);
                                              }}
                                              title={c.label}
                                              className="w-6 h-6 rounded-md border border-black/15 hover:scale-110 transition-transform cursor-pointer flex items-center justify-center shrink-0"
                                              style={{ backgroundColor: c.value }}
                                            >
                                              {active && (
                                                <span className="material-symbols-outlined text-white text-[13px] font-bold">
                                                  check
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenImageDrawPopover((prev) => (prev === 'width' ? null : 'width'))
                                      }
                                      title={`Độ dày nét: ${currentWidthMeta.label}`}
                                      className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                                        openImageDrawPopover === 'width' ? 'bg-white shadow-2xs' : 'hover:bg-white'
                                      }`}
                                    >
                                      <span
                                        className="rounded-full bg-slate-800 inline-block"
                                        style={{
                                          width: `${currentWidthMeta.dot}px`,
                                          height: `${currentWidthMeta.dot}px`,
                                        }}
                                      />
                                      <span className="material-symbols-outlined text-[14px] text-slate-400">
                                        expand_less
                                      </span>
                                    </button>
                                    {openImageDrawPopover === 'width' && (
                                      <div className="absolute right-0 bottom-full mb-1.5 p-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-40 w-36 flex flex-col gap-0.5">
                                        {IMAGE_DRAW_WIDTHS.map((w) => {
                                          const active = imageDrawStrokeWidth === w.value;
                                          return (
                                            <button
                                              key={w.value}
                                              type="button"
                                              onClick={() => {
                                                setImageDrawStrokeWidth(w.value);
                                                setOpenImageDrawPopover(null);
                                              }}
                                              className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                                                active
                                                  ? 'bg-slate-900 text-white'
                                                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                                              }`}
                                            >
                                              <span className="inline-flex items-center gap-2">
                                                <span className="w-4 flex items-center justify-center">
                                                  <span
                                                    className={`rounded-full inline-block ${
                                                      active ? 'bg-white' : 'bg-slate-800'
                                                    }`}
                                                    style={{ width: `${w.dot}px`, height: `${w.dot}px` }}
                                                  />
                                                </span>
                                                <span>{w.label}</span>
                                              </span>
                                              {active && (
                                                <span className="material-symbols-outlined text-[14px]">check</span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </>
                              )}

                              <span className="w-px h-4 bg-slate-300/80 mx-0.5" />
                              <button
                                type="button"
                                onClick={() =>
                                  isImageEv
                                    ? handleUndoEvidence(activeEvidenceQidForFooter)
                                    : handleUndoFreeAnnotation()
                                }
                                disabled={!canUndo}
                                title="Hoàn tác (Ctrl+Z / ⌘Z)"
                                className="w-8 h-8 rounded-lg hover:bg-white hover:text-slate-900 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[16px]">undo</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  isImageEv
                                    ? handleRedoEvidence(activeEvidenceQidForFooter)
                                    : handleRedoFreeAnnotation()
                                }
                                disabled={!canRedo}
                                title="Làm lại (Shift+Ctrl+Z / ⇧⌘Z)"
                                className="w-8 h-8 rounded-lg hover:bg-white hover:text-slate-900 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[16px]">redo</span>
                              </button>
                              {!isImageEv && <span className="w-px h-4 bg-slate-300/80 mx-0.5" />}
                            </>
                          )}

                          {/* Bài đọc văn bản: 6 màu nhanh (bên trái) + Nút Ghim Highlight */}
                          {!isCurrentImagePassage && !isEvidenceActiveForFooter && (
                            <>
                              {isQuickHighlightActive && (
                                <div className="inline-flex items-center gap-1 px-1">
                                  {PINNED_HIGHLIGHT_COLORS.map((swatch) => {
                                    const active = quickHighlightColor === swatch.value;
                                    return (
                                      <button
                                        key={swatch.value}
                                        type="button"
                                        onClick={() => setQuickHighlightColor(swatch.value)}
                                        title={`Tô sáng màu ${swatch.label}`}
                                        className={`w-5 h-5 rounded-full border transition-transform cursor-pointer flex items-center justify-center shrink-0 ${
                                          active
                                            ? 'border-slate-900 scale-110 ring-1 ring-slate-900'
                                            : 'border-black/15 hover:scale-110'
                                        }`}
                                        style={{ backgroundColor: swatch.value }}
                                      >
                                        {active && (
                                          <span className="material-symbols-outlined text-slate-900 text-[12px] font-bold">
                                            check
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const next = !isQuickHighlightActive;
                                  setIsQuickHighlightActive(next);
                                  if (next) setIsImageNormalDrawActive(false);
                                  setOpenImageDrawPopover(null);
                                }}
                                title={
                                  isQuickHighlightActive
                                    ? 'Tắt ghim Highlight'
                                    : 'Ghim Highlight cố định — bôi đen đến đâu tô màu ngay đến đó'
                                }
                                className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none ${
                                  isQuickHighlightActive
                                    ? 'bg-crimson-primary text-white shadow-2xs'
                                    : 'hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[16px]">ink_highlighter</span>
                                <span className="hidden sm:inline">Highlight</span>
                                <span
                                  className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: quickHighlightColor }}
                                />
                              </button>

                              <span className="w-px h-4 bg-slate-300/80 mx-0.5" />
                            </>
                          )}

                          {/* Nút bật/tắt chế độ Vẽ (cố định sát phải) */}
                          {!isEvidenceActiveForFooter && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = !isImageNormalDrawActive;
                                setIsImageNormalDrawActive(next);
                                if (next) setIsQuickHighlightActive(false);
                                setOpenImageDrawPopover(null);
                              }}
                              title={isImageNormalDrawActive ? 'Tắt chế độ vẽ ghi chú' : 'Bật chế độ vẽ ghi chú'}
                              className={`h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer focus:outline-none ${
                                isImageNormalDrawActive
                                  ? 'bg-crimson-primary text-white shadow-2xs'
                                  : 'hover:bg-white hover:text-slate-900'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[16px]">draw</span>
                              <span className="hidden sm:inline">Vẽ</span>
                            </button>
                          )}

                          {/* Trạng thái đang chọn dẫn chứng trên bài văn bản */}
                          {!isCurrentImagePassage && isEvidenceActiveForFooter && (
                            <span className="px-2.5 h-8 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <span className="material-symbols-outlined text-[15px]">edit_note</span>
                              <span>Bôi đen đoạn văn để đánh dấu dẫn chứng</span>
                            </span>
                          )}
                        </div>

                        {/* Cụm Zoom & Xem ảnh toàn màn hình (chỉ hiện với bài đọc dạng ảnh) */}
                        {isCurrentImagePassage && (
                          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 border border-slate-200/90 text-slate-600">
                            <button
                              type="button"
                              onClick={() => stepZoom(-0.15)}
                              disabled={imageInlineZoom <= 0.5}
                              title="Thu nhỏ bài đọc"
                              className="w-8 h-8 rounded-lg hover:bg-white hover:text-slate-900 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]">zoom_out</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setImageInlineZoom(1)}
                              title="Đặt lại kích thước 100%"
                              className="px-1.5 h-8 rounded-lg hover:bg-white hover:text-slate-900 text-xs font-bold tabular-nums min-w-[44px] text-center cursor-pointer transition-colors"
                            >
                              {Math.round(imageInlineZoom * 100)}%
                            </button>
                            <button
                              type="button"
                              onClick={() => stepZoom(0.15)}
                              disabled={imageInlineZoom >= 2}
                              title="Phóng to bài đọc"
                              className="w-8 h-8 rounded-lg hover:bg-white hover:text-slate-900 disabled:opacity-35 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]">zoom_in</span>
                            </button>
                            <span className="w-px h-4 bg-slate-300/80 mx-0.5" />
                            <button
                              type="button"
                              onClick={() => setImageLightboxRequest({ index: 0, key: Date.now() })}
                              title="Xem ảnh toàn màn hình"
                              className="w-8 h-8 rounded-lg hover:bg-white hover:text-slate-900 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <span className="material-symbols-outlined text-[16px]">open_in_full</span>
                            </button>
                          </div>
                        )}
                        </div>
                      </div>
                    );
                  })() : null;

                  return renderPassageWithQuestions(current, passageHeader, passageBody, passageFooter); // [READING]
                })()}
              </div>
            )}
            </section>
          );
          return isPassageFullscreen && typeof document !== 'undefined'
            ? createPortal(passageSection, document.body)
            : passageSection;
        })() : (
          /* Empty State khi chưa có bài đọc */
          (
            <section className="p-4 max-sm:px-3.5 max-sm:py-2.5 rounded-2xl border border-dashed border-slate-200/90 bg-white/80 hover:bg-white transition-all flex items-center justify-between gap-3 max-sm:gap-2.5 flex-wrap max-sm:flex-nowrap">
              <div className="flex items-center gap-3 max-sm:gap-2.5 min-w-0">
                <span className="w-9 h-9 max-sm:w-8 max-sm:h-8 rounded-xl max-sm:rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                  <span className="material-symbols-outlined text-[20px] max-sm:text-[18px]">menu_book</span>
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline font-bold text-xs sm:text-sm text-slate-700 truncate">
                    <span className="max-sm:hidden">Danh mục chưa có tài liệu</span>
                    <span className="hidden max-sm:inline">Chưa có bài đọc</span>
                  </span>
                  <span className="text-[11px] text-text-muted max-sm:hidden">
                    Thêm bài đọc hoặc transcript để tiện theo dõi ngữ cảnh từ vựng.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                {onOpenRedeemShareCode && (
                  <button
                    type="button"
                    onClick={() => onOpenRedeemShareCode(readingList?.id)}
                    className="group inline-flex items-center gap-1.5 px-3 py-2 max-sm:px-2.5 max-sm:py-1.5 rounded-xl max-sm:rounded-lg bg-white hover:bg-slate-900 border border-slate-200/90 hover:border-slate-900 text-slate-700 hover:text-white text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-500 group-hover:text-white transition-colors">key</span>
                    <span>Nhập mã bài đọc</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleAddNewPassageInline}
                  className="group inline-flex items-center gap-1.5 px-3.5 py-2 max-sm:px-3 max-sm:py-1.5 rounded-xl max-sm:rounded-lg bg-white hover:bg-crimson-primary border border-slate-200/90 hover:border-crimson-primary text-slate-800 hover:text-white text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px] text-crimson-primary group-hover:text-white transition-colors">add_circle</span>
                  <span className="max-sm:hidden">Thêm nội dung bài đọc</span>
                  <span className="hidden max-sm:inline">Thêm bài đọc</span>
                </button>
              </div>
            </section>
          )
        )}

        {/* SEARCH & POS FILTERS TOOLBAR + VOCAB LIST (ẩn hoàn toàn khi đang xem Kho bài đọc riêng lẻ) */}
        {!isStandaloneVaultView && (
        <>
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

        {/* VOCABULARY CARDS LIST */}
        <div className="flex flex-col gap-4">
          {listWords.map((item) => (
            <div
              key={item.id}
              data-vocab-word={(item.word || '').trim().toLowerCase()}
              onMouseEnter={() => setHoveredVocabWord(item.word || '')}
              onMouseLeave={() => setHoveredVocabWord('')}
              className="rounded-2xl transition-all"
            >
              <VocabCard
                vocab={item}
                vocabList={vocabList}
                onPronounce={onPronounce}
                onEdit={onEditVocab}
                onDelete={onDeleteVocab}
                onSelectRelatedWord={onSelectRelatedWord}
                onOpenRelatedGroup={onOpenRelatedGroup}
                onMergeCollocation={onMergeCollocation}
                showReadingList={false}
              />
            </div>
          ))}

          {listWords.length === 0 && (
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
                    : allReadingListWords.length > 0
                    ? 'filter_alt_off'
                    : 'article'}
                </span>
              </div>
              <div>
                <p className="font-bold text-sm text-text-high-contrast">
                  {activeSortBy === 'starred'
                    ? 'Chưa có từ vựng nào được đánh dấu sao trong bài này'
                    : activeSortBy === 'bookmarked'
                    ? 'Chưa có từ vựng nào được lưu (Bookmark) trong bài này'
                    : allReadingListWords.length > 0
                    ? 'Không có từ vựng nào phù hợp với bộ lọc'
                    : 'Chưa có từ vựng nào trong danh sách này'}
                </p>
                <p className="text-xs text-text-muted mt-1 leading-relaxed">
                  {activeSortBy === 'starred'
                    ? 'Nhấn vào biểu tượng ngôi sao (☆) ở góc phải của thẻ từ để đánh dấu các từ vựng trọng tâm trong bài này.'
                    : activeSortBy === 'bookmarked'
                    ? 'Nhấn vào biểu tượng bookmark (🔖) ở góc phải của thẻ từ để lưu từ cần ôn lại trong bài này.'
                    : allReadingListWords.length > 0
                    ? 'Bạn đang chọn bộ lọc loại từ hoặc tìm kiếm khiến từ vựng không khớp. Bấm nút bên dưới để xem lại tất cả.'
                    : 'Bấm nút "Thêm từ vào List này" phía trên để lưu từ vựng kèm ngữ cảnh câu đọc.'}
                </p>
              </div>
              {activeSortBy === 'starred' || activeSortBy === 'bookmarked' ? (
                <button
                  type="button"
                  onClick={() => handleSortChange('newest')}
                  className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-text-body text-xs font-bold transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Xem lại toàn bộ từ trong bài ({allReadingListWords.length} từ)</span>
                </button>
              ) : allReadingListWords.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (setSelectedPos) setSelectedPos('all');
                    if (setSearchTerm) setSearchTerm('');
                  }}
                  className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-text-body text-xs font-bold transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">clear_all</span>
                  <span>Xem tất cả ({allReadingListWords.length} từ)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAddModal}
                  className="mt-1 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Thêm từ vào List này</span>
                </button>
              )}
            </div>
          )}
        </div>
        </>
        )}
      </div>

      {/* Modal gắn bài đọc riêng lẻ vào một danh sách từ vựng */}
      {assignModalOpen && typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-passage-list-title"
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !isAssigningPassage) setAssignModalOpen(false);
            }}
          >
            <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl">
              <div className="px-5 py-3.5 border-b border-slate-100 rounded-t-2xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
                  </span>
                  <h3
                    id="assign-passage-list-title"
                    className="font-headline font-bold text-base text-slate-900 truncate"
                  >
                    Di chuyển bài đọc
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  disabled={isAssigningPassage}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Đóng"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="p-5 flex flex-col gap-3.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Chuyển bài đọc{' '}
                  <strong className="text-slate-900">
                    {(passageList[activePassageIndex] || passageList[0])?.title || 'hiện tại'}
                  </strong>{' '}
                  (kèm bộ câu hỏi nếu có) sang một danh sách từ vựng trong <strong>List Vocabulary</strong>.
                </p>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-700">1. Chọn thư mục</label>
                  <SearchableSelect
                    value={assignFolderKey}
                    onChange={(item) => {
                      const nextKey = item?.code || '__NO_FOLDER__';
                      setAssignFolderKey(nextKey);
                      setAssignTargetListId('');
                      const nextHasLists =
                        nextKey === '__NO_FOLDER__'
                          ? assignableVocabLists.some((l) => !l.folderId)
                          : assignableVocabLists.some((l) => String(l.folderId) === String(nextKey));
                      setAssignListMode(nextHasLists ? 'existing' : 'new');
                    }}
                    options={assignFolderOptions}
                    placeholder="Gõ để tìm hoặc chọn thư mục..."
                    icon="folder"
                    emptyText="Không tìm thấy thư mục phù hợp"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">2. Chọn danh sách từ vựng</label>
                    {assignListMode === 'new' ? (
                      assignListOptions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAssignListMode('existing')}
                          className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                          <span>Chọn có sẵn</span>
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAssignListMode('new')}
                        className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">playlist_add</span>
                        <span>Tạo danh sách mới</span>
                      </button>
                    )}
                  </div>

                  {assignListMode === 'existing' ? (
                    <SearchableSelect
                      value={assignTargetListId}
                      onChange={(item) => setAssignTargetListId(item?.code || '')}
                      options={assignListOptions}
                      disabled={assignListOptions.length === 0}
                      placeholder={
                        assignListOptions.length === 0
                          ? 'Thư mục này chưa có danh sách từ vựng'
                          : 'Gõ để tìm hoặc chọn danh sách từ vựng...'
                      }
                      icon="list_alt"
                      emptyText="Không tìm thấy danh sách từ vựng phù hợp"
                    />
                  ) : (
                    <div className="relative">
                      <input
                        ref={assignNewTitleRef}
                        type="text"
                        value={assignNewListTitle}
                        onChange={(e) => setAssignNewListTitle(e.target.value)}
                        placeholder="Nhập tên danh sách từ vựng mới..."
                        maxLength={200}
                        autoComplete="off"
                        className={`w-full h-11 pl-3 ${
                          assignNewListTitle ? 'pr-9' : 'pr-3'
                        } rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-crimson-primary`}
                      />
                      {assignNewListTitle && (
                        <button
                          type="button"
                          onClick={() => {
                            setAssignNewListTitle('');
                            assignNewTitleRef.current?.focus();
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                          aria-label="Xóa tên danh sách"
                          title="Xóa nhanh"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {assignError && (
                  <p className="text-xs font-semibold text-red-700">{assignError}</p>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  disabled={isAssigningPassage}
                  className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAssignToList}
                  disabled={!canConfirmAssign || isAssigningPassage}
                  className="h-9 px-4 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-2xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isAssigningPassage && (
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  )}
                  <span>Di chuyển</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Tooltip hiển thị đầy đủ tên bài đọc khi hover tab */}
      {hoveredTabTooltip && typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{ left: `${hoveredTabTooltip.x}px`, top: `${hoveredTabTooltip.y}px` }}
            className="fixed -translate-x-1/2 z-[9999] pointer-events-none animate-in fade-in zoom-in-95 duration-150 flex flex-col items-center"
          >
            <div className="w-2 h-1 border-x-4 border-x-transparent border-b-4 border-b-slate-900" />
            <div className="bg-slate-900 text-white text-[11px] font-medium px-2.5 py-1.5 rounded-lg shadow-2xl whitespace-nowrap max-w-[340px] truncate border border-slate-700 max-sm:max-w-[80vw]">
              {hoveredTabTooltip.title}
            </div>
          </div>,
          document.body
        )}

      {/* [READING] Hộp thoại 2 lựa chọn khi xóa bài đọc trong một danh sách từ vựng cụ thể */}
      <DeleteOptionsModal
        key={deletePassageModal.key}
        isOpen={deletePassageModal.isOpen}
        title="Xóa bài đọc"
        summary={
          <div className="space-y-1">
            <p className="text-slate-600">Chọn cách xóa đối với bài đọc</p>
            <p className="text-sm font-bold text-crimson-primary break-words">
              {deletePassageModal.passage?.title || `Bài đọc ${deletePassageModal.index + 1}`}
            </p>
          </div>
        }
        defaultValue="DETACH_TO_STANDALONE"
        isLoading={deletePassageModal.isLoading}
        options={[
          {
            value: 'DETACH_TO_STANDALONE',
            label: 'Chỉ xóa khỏi danh sách từ vựng này',
            description:
              'Bài đọc (kèm bộ câu hỏi) vẫn được giữ lại và chuyển về mục Bài đọc riêng lẻ trong Reading Lists.',
            confirmText: 'Gỡ khỏi danh sách',
          },
          {
            value: 'DELETE_PERMANENTLY',
            label: 'Xóa vĩnh viễn bài đọc',
            description:
              'Xóa hoàn toàn bài đọc này và bộ câu hỏi bên trong khỏi hệ thống. Hành động này không thể hoàn tác.',
            confirmText: 'Xóa vĩnh viễn',
            danger: true,
          },
        ]}
        onClose={() =>
          setDeletePassageModal((prev) => ({ ...prev, isOpen: false, isLoading: false }))
        }
        onConfirm={async (mode) => {
          if (deletePassageModal.isLoading || !deletePassageModal.passage) return;
          setDeletePassageModal((prev) => ({ ...prev, isLoading: true }));
          try {
            if (mode === 'DETACH_TO_STANDALONE') {
              await onDetachPassageToStandalone(readingList.id, deletePassageModal.passage);
              const remainingCount = Math.max(0, passageList.length - 1);
              setActivePassageIndex((prev) => Math.max(0, Math.min(prev, remainingCount - 1)));
              if (remainingCount === 0) setIsPassageFullscreen(false);
            } else {
              await executePermanentDeletePassage(deletePassageModal.index);
            }
            setDeletePassageModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
          } catch {
            setDeletePassageModal((prev) => ({ ...prev, isLoading: false }));
          }
        }}
      />

      {/* [READING] Modal mã chia sẻ bài đọc */}
      {sharePassage && readingList?.id && typeof document !== 'undefined' &&
        createPortal(
          <ShareCodeModal
            listId={readingList.id}
            passage={sharePassage}
            onClose={() => setSharePassage(null)}
            showNotification={showNotification}
          />,
          document.body
        )}
    </div>
  );
}
