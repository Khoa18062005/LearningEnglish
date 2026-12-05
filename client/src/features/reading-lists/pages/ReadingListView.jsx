import React from 'react';
import { getVocabNoteListIds, vocabInList } from '../../../utils/vocabLists';
import VocabCard from '../../vocabulary/components/VocabCard';
import SortDropdown, { sortVocabularies } from '../../../components/SortDropdown';
import PosFilterDropdown from '../../../components/PosFilterDropdown'; // [MOBILE]
import TipTapEditor from '../../../components/TipTapEditor';
import ReadingPassageReader from '../components/ReadingPassageReader';

export default function ReadingListView({
  readingList,
  vocabList,
  existingLists = [],
  noteFolders = [],
  onOpenAddModal,
  onPronounce,
  onEditVocab,
  onDeleteVocab,
  onDeleteReadingList,
  onUpdateReadingList,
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
}) {
  const [localSortBy, setLocalSortBy] = React.useState('newest');
  const activeSortBy = setSortBy ? sortBy : localSortBy;
  const handleSortChange = setSortBy || setLocalSortBy;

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

  const [activePassageIndex, setActivePassageIndex] = React.useState(0);
  const [showPassage, setShowPassage] = React.useState(true);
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

  const handleDeletePassage = React.useCallback(
    async (indexToDelete) => {
      const targetPassage = passageList[indexToDelete];
      if (!targetPassage) return;

      const doDelete = async () => {
        const remainingPassages = passageList.filter((_, idx) => idx !== indexToDelete);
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
            sortOrder: idx,
          })),
          passage: remainingPassages[0]?.content || null,
        };

        if (onUpdateReadingList && readingList?.id) {
          await onUpdateReadingList(readingList.id, payload);
        }
        setActivePassageIndex((prev) => Math.max(0, Math.min(prev, remainingPassages.length - 1)));
      };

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
      })),
      passage: updatedPassages[0]?.content || null,
    };

    if (onUpdateReadingList && readingList?.id) {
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
  const [isSavingPassage, setIsSavingPassage] = React.useState(false);
  const isInEditPassageMode = isEditingPassage || isCreatingPassage;
  const passageEditorRef = React.useRef(null);

  const handleAddNewPassageInline = () => {
    setShowPassage(true);
    setIsCreatingPassage(true);
    setIsEditingPassage(true);
    setEditingPassageTitle('');
    setEditingPassageContent('');
    setEditingPassageWordCount(0);
    setActivePassageIndex(passageList.length);
  };

  const handleToggleEditPassage = () => {
    if (isInEditPassageMode) {
      handleSaveInlinePassage();
    } else {
      const current = passageList[activePassageIndex] || passageList[0];
      if (current) {
        setEditingPassageTitle(current.title || `Bài đọc ${activePassageIndex + 1}`);
        setEditingPassageContent(current.content || '');
        setEditingPassageWordCount(current.wordCount || 0);
      }
      setIsCreatingPassage(false);
      setIsEditingPassage(true);
    }
  };

  const handleCancelEditPassage = () => {
    setIsEditingPassage(false);
    setIsCreatingPassage(false);
    setActivePassageIndex((prev) => Math.min(prev, Math.max(0, passageList.length - 1)));
  };

  const handleSaveInlinePassage = async () => {
    if (isSavingPassage) return;
    setIsSavingPassage(true);
    try {
      let updatedPassages;
      if (isCreatingPassage) {
        const newPassage = {
          id: null,
          title: editingPassageTitle.trim() || `Bài đọc ${passageList.length + 1}`,
          content: editingPassageContent,
          wordCount: editingPassageWordCount,
        };
        updatedPassages = [...passageList, newPassage];
      } else {
        updatedPassages = passageList.map((p, idx) => {
          if (idx === activePassageIndex) {
            return {
              ...p,
              title: editingPassageTitle.trim() || `Bài đọc ${idx + 1}`,
              content: editingPassageContent,
              wordCount: editingPassageWordCount,
            };
          }
          return p;
        });
      }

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
        })),
        passage: updatedPassages[0]?.content || null,
      };

      if (onUpdateReadingList && readingList?.id) {
        await onUpdateReadingList(readingList.id, payload);
      }
      const newIndex = isCreatingPassage ? passageList.length : activePassageIndex;
      setIsEditingPassage(false);
      setIsCreatingPassage(false);
      setActivePassageIndex(newIndex);
    } catch (err) {
      console.error('Lỗi khi lưu bài đọc:', err);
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
  }, [isInEditPassageMode, isCreatingPassage, editingPassageTitle, editingPassageContent, editingPassageWordCount, passageList, activePassageIndex, readingList]);

  const [isEditing, setIsEditing] = React.useState(false);
  const [editCode, setEditCode] = React.useState(readingList?.code || readingList?.shortTitle || '');
  const [editTitle, setEditTitle] = React.useState(readingList?.title || '');
  const [editSource, setEditSource] = React.useState(readingList?.sourceReference || '');
  const [editNote, setEditNote] = React.useState(readingList?.note || '');

  // Reset and sync state when readingList changes
  React.useEffect(() => {
    setIsEditing(false);
    setIsEditingPassage(false);
    setIsCreatingPassage(false);
    setActivePassageIndex(0);
    setShowPassage(true);
    setEditCode(readingList?.code || readingList?.shortTitle || '');
    setEditTitle(readingList?.title || '');
    setEditSource(readingList?.sourceReference || '');
    setEditNote(readingList?.note || '');
  }, [readingList?.id]);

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


  const handleSaveHighlight = async (newHtml, newWordCount) => {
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

    if (onUpdateReadingList && readingList?.id) {
      await onUpdateReadingList(readingList.id, payload, { silent: true });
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

  // Cuộn mượt đến thẻ từ vựng bên dưới khi click vào từ highlight trong bài đọc
  const handleScrollToVocab = React.useCallback((word) => {
    if (!word) return;
    const cleanWord = word.trim().toLowerCase();
    let targetCard = document.querySelector(`[data-vocab-word="${cleanWord}"]`);
    if (!targetCard) {
      // Thử tìm thẻ từ theo các biến thể hình thái học (bỏ đuôi ed, ing, s, es hoặc thêm)
      const variants = [
        cleanWord.replace(/ed$/, ''),
        cleanWord.replace(/ing$/, ''),
        cleanWord.replace(/es$/, ''),
        cleanWord.replace(/s$/, ''),
        cleanWord + 'ed',
        cleanWord + 'ing',
        cleanWord + 's',
      ];
      for (const v of variants) {
        if (!v || v === cleanWord) continue;
        targetCard = document.querySelector(`[data-vocab-word="${v}"]`);
        if (targetCard) break;
      }
    }
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetCard.classList.add('ring-4', 'ring-crimson-primary/40');
      setTimeout(() => {
        targetCard.classList.remove('ring-4', 'ring-crimson-primary/40');
      }, 2000);
    }
  }, []);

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
        {/* TOP BANNER / READING HEADER CARD (Gradient Đỏ Nhạt Chuẩn EdTech) */}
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
        {/* READING PASSAGE COLLAPSIBLE SECTION (Hỗ trợ nhiều bài đọc TipTap) */}
        {passageList.length > 0 || isCreatingPassage ? (
          <section className="bg-card-white rounded-2xl border border-slate-line/80 shadow-xs overflow-hidden transition-all">
            <div className="w-full px-5 py-3.5 max-sm:px-3.5 max-sm:py-2.5 bg-slate-50/80 border-b border-slate-line/60 flex items-center justify-between gap-3 text-left">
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
                  onClick={handleAddNewPassageInline}
                  disabled={isSavingPassage}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-crimson-primary hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200/80 hover:border-crimson-primary/40"
                  title="Thêm bài đọc mới"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </button>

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

            {showPassage && (
              <div className="flex flex-col bg-white">
                {/* Tabs bài đọc (nếu có từ 2 bài trở lên hoặc đang tạo bài mới) */}
                {(passageList.length > 1 || (isCreatingPassage && passageList.length > 0)) && (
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
                    className="pl-[17px] pr-5 pt-2.5 pb-0 bg-slate-50/50 border-b border-slate-200/70 flex items-center max-sm:pl-[11px] max-sm:pr-3.5"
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
                              article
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
                  </div>
                )}

                {/* Nội dung bài đọc hiện tại */}
                {(() => {
                  const current = isCreatingPassage
                    ? { title: editingPassageTitle, content: editingPassageContent, wordCount: editingPassageWordCount }
                    : (passageList[activePassageIndex] || passageList[0]);
                  if (!current && !isCreatingPassage) return null;
                  const isHtml = /<[a-z][\s\S]*>/i.test(current?.content || '');

                  return (
                    <div className="p-5 sm:p-6 max-sm:p-3.5 flex flex-col gap-3">
                      {/* Sub-header trong bài đọc */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                          <span className="w-6 h-6 rounded-lg bg-crimson-primary text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {isCreatingPassage ? passageList.length + 1 : activePassageIndex + 1}
                          </span>
                          {isInEditPassageMode ? (
                            <input
                              type="text"
                              value={editingPassageTitle}
                              onChange={(e) => setEditingPassageTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Tab') {
                                  e.preventDefault();
                                  if (passageEditorRef.current) {
                                    passageEditorRef.current.commands?.focus?.('end');
                                  } else {
                                    const proseMirrorEl = document.querySelector('.tiptap-content .ProseMirror');
                                    proseMirrorEl?.focus();
                                  }
                                }
                              }}
                              placeholder={isCreatingPassage ? `Nhập tiêu đề bài đọc ${passageList.length + 1}...` : "Nhập tiêu đề bài đọc..."}
                              autoFocus={isCreatingPassage}
                              className="font-bold text-xs sm:text-sm text-crimson-primary bg-white border border-slate-200 rounded-lg px-2.5 py-1 focus:border-slate-300 focus:outline-none flex-1 max-w-md shadow-2xs"
                            />
                          ) : (
                            <h3 className="font-headline font-bold text-sm sm:text-base text-crimson-primary truncate">
                              {current?.title || `Bài đọc ${activePassageIndex + 1}`}
                            </h3>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Nút Sao chép (Icon only - màu xám) - ẩn khi đang soạn thảo */}
                          {!isInEditPassageMode && (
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
                            disabled={isSavingPassage}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                              isInEditPassageMode
                                ? 'bg-crimson-primary text-white border border-crimson-primary shadow-xs ring-2 ring-crimson-primary/20'
                                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200'
                            }`}
                            title={
                              isSavingPassage
                                ? 'Đang lưu...'
                                : isInEditPassageMode
                                ? (isCreatingPassage ? 'Lưu bài đọc mới' : 'Lưu thay đổi bài đọc')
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
                        </div>
                      </div>

                      {/* Vùng hiển thị hoặc Soạn thảo TipTap ngay tại bài đọc */}
                      {isInEditPassageMode ? (
                        <div className="flex flex-col gap-3 animate-in fade-in duration-150">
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

                          <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] text-text-muted select-none">
                              <span>Mẹo: Nhấn</span>
                              <kbd className="inline-flex items-center px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200 text-[10px] font-mono font-bold shadow-2xs">
                                Ctrl + Enter
                              </kbd>
                              <span>để lưu nhanh</span>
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
                                disabled={isSavingPassage}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                              >
                                {isSavingPassage ? (
                                  <>
                                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang lưu...</span>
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
                      ) : (
                        <ReadingPassageReader
                          key={`passage-reader-${activePassageIndex}-${current?.id || 'p'}-${readingListVocabs.map((v) => v.id || v.word).join('_')}`}
                          content={current?.content}
                          vocabs={readingListVocabs}
                          activeVocabWord={hoveredVocabWord}
                          onSelectVocabWord={handleScrollToVocab}
                          onSaveHighlight={handleSaveHighlight}
                        />
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </section>
        ) : (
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

              <button
                type="button"
                onClick={handleAddNewPassageInline}
                className="group inline-flex items-center gap-1.5 px-3.5 py-2 max-sm:px-3 max-sm:py-1.5 rounded-xl max-sm:rounded-lg bg-white hover:bg-crimson-primary border border-slate-200/90 hover:border-crimson-primary text-slate-800 hover:text-white text-xs font-bold transition-all cursor-pointer shadow-2xs shrink-0"
              >
                <span className="material-symbols-outlined text-[16px] text-crimson-primary group-hover:text-white transition-colors">add_circle</span>
                <span className="max-sm:hidden">Thêm nội dung bài đọc</span>
                <span className="hidden max-sm:inline">Thêm bài đọc</span>
              </button>
            </section>
          )
        )}

        {/* SEARCH & POS FILTERS TOOLBAR */}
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
      </div>

      {/* Floating Tooltip hiển thị đầy đủ tên bài đọc khi hover tab */}
      {hoveredTabTooltip && (
        <div
          style={{ left: `${hoveredTabTooltip.x}px`, top: `${hoveredTabTooltip.y}px` }}
          className="fixed -translate-x-1/2 z-[9999] pointer-events-none animate-in fade-in zoom-in-95 duration-150 flex flex-col items-center"
        >
          <div className="w-2 h-1 border-x-4 border-x-transparent border-b-4 border-b-slate-900" />
          <div className="bg-slate-900 text-white text-[11px] font-medium px-2.5 py-1.5 rounded-lg shadow-2xl whitespace-nowrap max-w-[340px] truncate border border-slate-700 max-sm:max-w-[80vw]">
            {hoveredTabTooltip.title}
          </div>
        </div>
      )}
    </div>
  );
}
