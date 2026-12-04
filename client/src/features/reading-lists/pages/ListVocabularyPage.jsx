import { useState, useMemo, useRef, useEffect } from 'react';
import { getVocabNoteListIds, vocabInList } from '../../../utils/vocabLists';
import MoveFolderConfirmModal from '../components/MoveFolderConfirmModal';
import astronautImg from '../../../assets/Chibi_PhiHanhGia.png';

export default function ListVocabularyPage({
  readingLists = [],
  noteFolders = [],
  vocabList = [],
  onSelectList,
  onOpenAddReadingListModal,
  onOpenAddFolderModal,
  onEditReadingList,
  onDeleteReadingList,
  onEditFolder,
  onDeleteFolder,
  onReorderReadingLists,
  onMoveReadingListToFolder,
  // Trang tổng quan thư mục: truyền ID thư mục để chỉ hiển thị thư mục đó
  focusedFolderId = null,
  onOpenFolder,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  // Bố cục trang tổng quan: 'grouped' (thư mục kèm danh sách) | 'folders' (chỉ lưới thư mục)
  const [layoutMode, setLayoutMode] = useState(() => {
    try {
      return localStorage.getItem('list_vocab_layout_mode') === 'folders' ? 'folders' : 'grouped';
    } catch {
      return 'grouped';
    }
  });
  const handleSetLayoutMode = (mode) => {
    setLayoutMode(mode);
    try {
      localStorage.setItem('list_vocab_layout_mode', mode);
    } catch (err) {
      console.warn('Không thể lưu chế độ hiển thị:', err);
    }
  };
  const [selectedFolderFilter, setSelectedFolderFilter] = useState('all'); // 'all' | folderId | 'none'
  const isFolderMode = focusedFolderId != null && focusedFolderId !== '';
  const focusedFolder = isFolderMode
    ? noteFolders.find((f) => String(f.id) === String(focusedFolderId)) || null
    : null;
  // Ở trang thư mục luôn lọc theo đúng thư mục đó, bỏ qua bộ lọc thư mục của trang tổng quan
  const activeFolderFilter = isFolderMode ? String(focusedFolderId) : selectedFolderFilter;
  const [sortBy, setSortBy] = useState(() => {
    try {
      return localStorage.getItem('list_vocab_sort_by') || 'custom';
    } catch {
      return 'custom';
    }
  }); // 'custom' (mặc định - lưu thứ tự kéo thả) | 'oldest' | 'newest' | 'most-vocabs' | 'title-az'
  const [isFolderFilterOpen, setIsFolderFilterOpen] = useState(false);
  const [isSortOpen, setIsSortOpen] = useState(false);
  const folderFilterRef = useRef(null);
  const sortRef = useRef(null);
  const [moveModalState, setMoveModalState] = useState({
    isOpen: false,
    listName: '',
    listCode: '',
    sourceFolderName: '',
    targetFolderName: '',
    onConfirm: null,
  });

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (folderFilterRef.current && !folderFilterRef.current.contains(e.target)) {
        setIsFolderFilterOpen(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target)) {
        setIsSortOpen(false);
      }
    };
    if (isFolderFilterOpen || isSortOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isFolderFilterOpen, isSortOpen]);

  // Tên hiển thị của bộ lọc Thư mục & Sắp xếp
  const selectedFolderLabel = useMemo(() => {
    if (selectedFolderFilter === 'all') return 'Tất cả thư mục';
    if (selectedFolderFilter === 'none') return 'Danh sách riêng lẻ';
    const folder = noteFolders.find((f) => String(f.id) === String(selectedFolderFilter));
    return folder ? folder.name : 'Tất cả thư mục';
  }, [selectedFolderFilter, noteFolders]);

  const selectedSortLabel = useMemo(() => {
    switch (sortBy) {
      case 'newest': return 'Mới nhất';
      case 'most-vocabs': return 'Nhiều từ nhất';
      case 'title-az': return 'Tên (A - Z)';
      case 'oldest': return 'Cũ nhất';
      case 'custom':
      default: return 'Tùy chỉnh';
    }
  }, [sortBy]);
  const listsWithStats = useMemo(() => {
    return readingLists.map((list) => {
      const targetId = String(list.id);
      const matchedVocabs = vocabList.filter((v) => {
        if (!v) return false;
        if (vocabInList(v, targetId)) return true;
        if (getVocabNoteListIds(v).length === 0 && v.readingListName && list.code) {
          return v.readingListName === list.code;
        }
        return false;
      });
      const vocabCount = matchedVocabs.length;

      const folder = list.folderId
        ? noteFolders.find((f) => String(f.id) === String(list.folderId))
        : null;

      return {
        ...list,
        folderName: list.folderName || folder?.name || null,
        folderCode: list.folderCode || folder?.code || null,
        vocabCount,
      };
    });
  }, [readingLists, vocabList, noteFolders]);

  // Lọc và sắp xếp
  const filteredAndSortedLists = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    let result = listsWithStats;

    if (term) {
      result = result.filter(
        (list) =>
          (list.title && list.title.toLowerCase().includes(term)) ||
          (list.code && list.code.toLowerCase().includes(term)) ||
          (list.sourceReference && list.sourceReference.toLowerCase().includes(term)) ||
          (list.note && list.note.toLowerCase().includes(term))
      );
    }

    if (activeFolderFilter && activeFolderFilter !== 'all') {
      if (activeFolderFilter === 'none') {
        result = result.filter((list) => !list.folderId);
      } else {
        result = result.filter((list) => String(list.folderId) === String(activeFolderFilter));
      }
    }

    const sorted = [...result];
    switch (sortBy) {
      case 'newest':
        sorted.sort((a, b) => (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) || String(b.id || '').localeCompare(String(a.id || '')));
        break;
      case 'most-vocabs':
        sorted.sort((a, b) => b.vocabCount - a.vocabCount);
        break;
      case 'title-az':
        sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
        break;
      case 'oldest':
        sorted.sort((a, b) => (new Date(a.createdAt || 0) - new Date(b.createdAt || 0)) || String(a.id || '').localeCompare(String(b.id || '')));
        break;
      case 'custom':
      default:
        // Giữ nguyên thứ tự của readingLists (thứ tự tự nhiên / thứ tự kéo thả đã lưu)
        break;
    }

    return sorted;
  }, [listsWithStats, searchTerm, sortBy, activeFolderFilter]);

  // Nhóm các danh sách bài đọc theo Thư mục
  const folderGroups = useMemo(() => {
    const groupsMap = new Map();

    // 1. Khởi tạo nhóm cho từng folder trong noteFolders
    noteFolders.forEach((folder) => {
      groupsMap.set(String(folder.id), {
        id: String(folder.id),
        name: folder.name,
        code: folder.code,
        folder,
        isStandalone: false,
        lists: [],
      });
    });

    // 2. Nhóm danh sách riêng lẻ (chưa gán folder)
    const standaloneGroup = {
      id: '__standalone__',
      name: noteFolders.length > 0 ? 'Danh sách riêng lẻ' : 'Danh sách từ vựng',
      code: null,
      folder: null,
      isStandalone: true,
      lists: [],
    };

    // 3. Phân bổ các danh sách đã lọc và sắp xếp vào các nhóm
    filteredAndSortedLists.forEach((list) => {
      const folderId = list.folderId ? String(list.folderId) : null;
      if (folderId && groupsMap.has(folderId)) {
        groupsMap.get(folderId).lists.push(list);
      } else {
        standaloneGroup.lists.push(list);
      }
    });

    const result = [];

    if (activeFolderFilter === 'all') {
      // Khi chọn "Tất cả thư mục": Hiển thị các thư mục trước
      noteFolders.forEach((f) => {
        const grp = groupsMap.get(String(f.id));
        if (grp) {
          if (searchTerm.trim()) {
            // Khi đang tìm kiếm: chỉ hiển thị thư mục có bài đọc khớp
            if (grp.lists.length > 0) result.push(grp);
          } else {
            // Bình thường: hiển thị tất cả thư mục
            result.push(grp);
          }
        }
      });

      // Thêm nhóm danh sách riêng lẻ nếu có phần tử
      if (standaloneGroup.lists.length > 0) {
        result.push(standaloneGroup);
      }
    } else if (activeFolderFilter === 'none') {
      // Chỉ xem danh sách riêng lẻ
      if (standaloneGroup.lists.length > 0 || !searchTerm.trim()) {
        result.push(standaloneGroup);
      }
    } else {
      // Khi lọc theo một thư mục cụ thể
      const grp = groupsMap.get(String(activeFolderFilter));
      if (grp) {
        result.push(grp);
      }
    }

    return result;
  }, [noteFolders, filteredAndSortedLists, activeFolderFilter, searchTerm]);

  // Quản lý trạng thái mở rộng (hiển thị 3 hay 6 danh sách) cho từng thư mục
  const [expandedFolderIds, setExpandedFolderIds] = useState({});

  // Quản lý trạng thái thu gọn toàn bộ nội dung thư mục (đóng/mở nhóm thư mục)
  const [collapsedFolderIds, setCollapsedFolderIds] = useState({});

  const toggleCollapseFolder = (folderId) => {
    setCollapsedFolderIds((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  // Quản lý hộp thoại modal "Xem chi tiết" hiển thị trọn vẹn tất cả danh sách của thư mục
  const [viewingFolderId, setViewingFolderId] = useState(null);
  const [modalSearchTerm, setModalSearchTerm] = useState('');

  // Chế độ xem trong modal Xem chi tiết: 'grid' (Dạng cột / Lưới) | 'list' (Dạng danh sách / Hàng ngang)
  const [modalViewMode, setModalViewMode] = useState(() => {
    try {
      return localStorage.getItem('list_vocab_modal_view_mode') || 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleSetModalViewMode = (mode) => {
    setModalViewMode(mode);
    try {
      localStorage.setItem('list_vocab_modal_view_mode', mode);
    } catch (err) {
      console.warn('Không thể lưu chế độ xem modal:', err);
    }
  };

  // State hỗ trợ kéo thả sắp xếp (Drag & Drop) danh sách bài đọc trong thư mục
  const [draggedListId, setDraggedListId] = useState(null);
  const [dragOverListId, setDragOverListId] = useState(null);
  const dragJustEndedRef = useRef(false);
  const activeDragRef = useRef(null);
  const hasReorderedRef = useRef(false);
  const isDragCancelledRef = useRef(false);
  const modalBodyRef = useRef(null);
  const autoScrollAnimRef = useRef(null);
  const scrollVelocityRef = useRef(0);
  const lastMousePosRef = useRef({ x: 0, y: 0 });

  // Dọn dẹp animation cuộn tự động khi unmount
  useEffect(() => {
    return () => {
      if (autoScrollAnimRef.current) {
        cancelAnimationFrame(autoScrollAnimRef.current);
      }
    };
  }, []);

  // Xử lý đổi thứ tự danh sách khi kéo thả (Áp dụng cho cả thẻ to ở trang chính và trong Modal)
  const handleReorderInFolder = (draggedId, targetId, position) => {
    if (!draggedId || !targetId || String(draggedId) === String(targetId)) return;

    const draggedItem = readingLists.find((l) => String(l.id) === String(draggedId));
    const targetItem = readingLists.find((l) => String(l.id) === String(targetId));
    if (!draggedItem || !targetItem) return;

    const isMatch = (a, b) => (!a && !b) || String(a) === String(b);
    const isSameFolder = isMatch(draggedItem.folderId, targetItem.folderId);

    // Kéo thả giữa 2 thư mục khác nhau trên giao diện trang chính
    if (!isSameFolder && onMoveReadingListToFolder) {
      const sourceFolder = noteFolders.find((f) => String(f.id) === String(draggedItem.folderId));
      const targetFolder = targetItem.folderId
        ? noteFolders.find((f) => String(f.id) === String(targetItem.folderId))
        : null;

      const listCode = draggedItem.code || draggedItem.shortTitle || '';
      const listName = draggedItem.title || draggedItem.code || 'Danh sách từ vựng';
      const sourceName = sourceFolder ? sourceFolder.name : 'Danh sách riêng lẻ';
      const targetName = targetFolder ? targetFolder.name : 'Danh sách riêng lẻ';

      setMoveModalState({
        isOpen: true,
        listName,
        listCode,
        sourceFolderName: sourceName,
        targetFolderName: targetName,
        onConfirm: async () => {
          await onMoveReadingListToFolder({
            listId: draggedItem.id,
            targetFolderId: targetFolder ? targetFolder.id : null,
            targetListId: targetItem.id,
            dropPosition: position,
          });
          setMoveModalState((prev) => ({ ...prev, isOpen: false }));
        },
      });
      return;
    }

    // Sắp xếp lại trong CÙNG thư mục hoặc CÙNG mục riêng lẻ
    const targetFolderId = draggedItem.folderId;
    const currentFolderLists = readingLists.filter((l) => isMatch(l.folderId, targetFolderId));

    const draggedIndex = currentFolderLists.findIndex((l) => String(l.id) === String(draggedId));
    const targetIndex = currentFolderLists.findIndex((l) => String(l.id) === String(targetId));
    if (draggedIndex === -1 || targetIndex === -1) return;

    const effectivePos =
      position === 'before' || position === 'after'
        ? position
        : draggedIndex < targetIndex
        ? 'after'
        : 'before';

    // Tách phần tử được kéo
    const [moved] = currentFolderLists.splice(draggedIndex, 1);

    // Xác định lại vị trí của target trong mảng còn lại
    const newTargetIndex = currentFolderLists.findIndex((l) => String(l.id) === String(targetId));
    if (newTargetIndex === -1) return;

    let insertIndex = effectivePos === 'before' ? newTargetIndex : newTargetIndex + 1;
    insertIndex = Math.max(0, Math.min(insertIndex, currentFolderLists.length));
    currentFolderLists.splice(insertIndex, 0, moved);

    // Đồng bộ vào readingLists toàn cục
    const folderListIds = new Set(currentFolderLists.map((l) => String(l.id)));
    const folderListQueue = [...currentFolderLists];

    const updatedAllLists = readingLists.map((list) => {
      if (folderListIds.has(String(list.id))) {
        const nextItem = folderListQueue.shift();
        return nextItem || list;
      }
      return list;
    });

    // Luôn chuyển sortBy về 'custom' để không bị date sorting ghi đè
    setSortBy('custom');
    try {
      localStorage.setItem('list_vocab_sort_by', 'custom');
    } catch (err) {
      console.warn('Không thể lưu kiểu sắp xếp:', err);
    }

    // Lưu thứ tự id vào localStorage ngay lập tức
    try {
      const orderIds = updatedAllLists.map((l) => l.id);
      localStorage.setItem('reading_list_custom_order', JSON.stringify(orderIds));
    } catch (e) {
      console.warn('Lỗi khi lưu thứ tự reading list vào localStorage:', e);
    }

    if (onReorderReadingLists) {
      onReorderReadingLists(updatedAllLists);
    }
  };

  const handleDragStart = (e, listId) => {
    dragJustEndedRef.current = false;
    hasReorderedRef.current = false;
    isDragCancelledRef.current = false;
    const rect = e.currentTarget?.getBoundingClientRect?.() || {
      left: 0,
      right: 300,
      top: 0,
      bottom: 200,
      width: 300,
      height: 200,
    };
    activeDragRef.current = {
      id: listId,
      targetId: null,
      startX: e.clientX,
      startY: e.clientY,
      sourceRect: {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width || 300,
        height: rect.height || 200,
      },
    };
    setDraggedListId(listId);
    setDragOverListId(null);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(listId));
    }
  };

  // Phát hiện thẻ mục tiêu đối xứng trái/phải tuyệt đối và tự động hủy viền khi rê chuột về vị trí cũ
  const getTouchedCardId = (container, clientX, clientY, activeDraggedId) => {
    if (!container || !activeDraggedId) return null;
    const dragInfo = activeDragRef.current;
    if (!dragInfo || !dragInfo.sourceRect) return null;

    const cards = container.querySelectorAll('[data-card-id]');
    if (!cards || cards.length === 0) return null;

    const deltaX = clientX - dragInfo.startX;
    const deltaY = clientY - dragInfo.startY;

    // Nếu di chuyển chưa quá 20px từ vị trí bắt đầu kéo -> vẫn coi là ở vị trí cũ (không chọn thẻ nào)
    const totalDistMoved = Math.hypot(deltaX, deltaY);
    if (totalDistMoved < 20) {
      return null;
    }

    const sourceRect = dragInfo.sourceRect;
    // Bounding box thực tế của thẻ đang kéo tại thời điểm hiện tại
    const draggedBox = {
      left: sourceRect.left + deltaX,
      right: sourceRect.right + deltaX,
      top: sourceRect.top + deltaY,
      bottom: sourceRect.bottom + deltaY,
      centerX: sourceRect.left + sourceRect.width / 2 + deltaX,
      centerY: sourceRect.top + sourceRect.height / 2 + deltaY,
    };

    let bestTargetId = null;
    let highestScore = 0;

    cards.forEach((el) => {
      const cardId = el.getAttribute('data-card-id');
      if (!cardId || String(cardId) === String(activeDraggedId)) return;

      const rect = el.getBoundingClientRect();
      const targetCenterX = rect.left + rect.width / 2;
      const targetCenterY = rect.top + rect.height / 2;

      // 1. Kiểm tra chuột có nằm bên trong thẻ mục tiêu không
      const mouseInside =
        clientX >= rect.left && clientX <= rect.right &&
        clientY >= rect.top && clientY <= rect.bottom;

      // 2. Tính diện tích va chạm (overlap) giữa thẻ đang kéo và thẻ mục tiêu
      const overlapX = Math.max(0, Math.min(draggedBox.right, rect.right) - Math.max(draggedBox.left, rect.left));
      const overlapY = Math.max(0, Math.min(draggedBox.bottom, rect.bottom) - Math.max(draggedBox.top, rect.top));
      const overlapArea = overlapX * overlapY;

      // Khoảng cách từ tâm thẻ đang kéo đến tâm thẻ mục tiêu
      const dist = Math.hypot(draggedBox.centerX - targetCenterX, draggedBox.centerY - targetCenterY);

      let score = 0;
      if (mouseInside) {
        score = 1000000 + (10000 - dist);
      } else if (overlapArea > 0) {
        score = 500000 + overlapArea;
      }

      if (score > highestScore) {
        highestScore = score;
        bestTargetId = cardId;
      }
    });

    return bestTargetId;
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
  };

  const handleGridDragOver = (e) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }

    const activeDraggedId = activeDragRef.current?.id || draggedListId;
    if (!activeDraggedId) return;

    if (e.clientX === 0 && e.clientY === 0) return;

    const targetId = getTouchedCardId(e.currentTarget, e.clientX, e.clientY, activeDraggedId);
    if (activeDragRef.current) {
      activeDragRef.current.targetId = targetId;
    }
    if (dragOverListId !== targetId) {
      setDragOverListId(targetId);
    }

    // Auto-scroll cho cửa sổ trình duyệt khi kéo trên lưới chính (khi không mở modal)
    if (!viewingFolderId) {
      const mouseY = e.clientY;
      const windowH = window.innerHeight;
      const threshold = 70;
      const maxSpeed = 16;
      let velocity = 0;

      if (mouseY < threshold) {
        const ratio = Math.min(2, Math.max(0.3, (threshold - mouseY) / threshold));
        velocity = -Math.round(ratio * maxSpeed);
      } else if (mouseY > windowH - threshold) {
        const ratio = Math.min(2, Math.max(0.3, (mouseY - (windowH - threshold)) / threshold));
        velocity = Math.round(ratio * maxSpeed);
      }

      scrollVelocityRef.current = velocity;
      if (velocity !== 0 && !autoScrollAnimRef.current) {
        startAutoScroll();
      } else if (velocity === 0 && autoScrollAnimRef.current && !modalBodyRef.current) {
        stopAutoScroll();
      }
    }
  };

  const handleGridDragLeave = (e) => {
    e.preventDefault();
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
      if (activeDragRef.current) {
        activeDragRef.current.targetId = null;
      }
      if (dragOverListId !== null) {
        setDragOverListId(null);
      }
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
  };

  // Tự động cuộn mượt mà vùng xem chi tiết hoặc trang chính khi kéo thẻ lên sát mép trên hoặc xuống sát mép dưới
  const startAutoScroll = () => {
    if (autoScrollAnimRef.current) return;

    const step = () => {
      const container = modalBodyRef.current;
      const velocity = scrollVelocityRef.current;

      if (velocity === 0 || !activeDragRef.current) {
        stopAutoScroll();
        return;
      }

      if (container) {
        container.scrollTop += velocity;
      } else {
        const mainScroll = document.getElementById('app-main-scroll');
        if (mainScroll) {
          mainScroll.scrollTop += velocity;
        } else {
          window.scrollBy(0, velocity);
        }
      }

      // Cập nhật thẻ mục tiêu khi danh sách cuộn bên dưới chuột
      const lastPos = lastMousePosRef.current;
      const activeDraggedId = activeDragRef.current?.id;
      if (lastPos && activeDraggedId && container) {
        const targetId = getTouchedCardId(container, lastPos.x, lastPos.y, activeDraggedId);
        if (activeDragRef.current) {
          activeDragRef.current.targetId = targetId;
        }
        if (targetId !== dragOverListId) {
          setDragOverListId(targetId);
        }
      }

      autoScrollAnimRef.current = requestAnimationFrame(step);
    };

    autoScrollAnimRef.current = requestAnimationFrame(step);
  };

  const stopAutoScroll = () => {
    if (autoScrollAnimRef.current) {
      cancelAnimationFrame(autoScrollAnimRef.current);
      autoScrollAnimRef.current = null;
    }
    scrollVelocityRef.current = 0;
  };

  const handleModalBodyDragOver = (e) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }

    const activeDraggedId = activeDragRef.current?.id || draggedListId;
    if (!activeDraggedId) return;

    lastMousePosRef.current = { x: e.clientX, y: e.clientY };

    const container = modalBodyRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mouseY = e.clientY;

    // Vùng phát hiện cuộn tự động (75px từ mép trên hoặc mép dưới)
    const threshold = 75;
    const maxSpeed = 18;

    let velocity = 0;
    // Chuột ở vùng trên của scroll container hoặc kéo lên vùng toolbar/header của modal
    if (mouseY < rect.top + threshold) {
      const ratio = Math.min(2, Math.max(0.3, (rect.top + threshold - mouseY) / threshold));
      velocity = -Math.round(ratio * maxSpeed);
    } else if (mouseY > rect.bottom - threshold) {
      // Chuột ở vùng dưới của scroll container hoặc kéo xuống vùng footer của modal
      const ratio = Math.min(2, Math.max(0.3, (mouseY - (rect.bottom - threshold)) / threshold));
      velocity = Math.round(ratio * maxSpeed);
    }

    scrollVelocityRef.current = velocity;

    if (velocity !== 0 && !autoScrollAnimRef.current) {
      startAutoScroll();
    } else if (velocity === 0 && autoScrollAnimRef.current) {
      stopAutoScroll();
    }
  };

  const handleModalBodyDragLeave = (e) => {
    e.preventDefault();
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
      stopAutoScroll();
    }
  };

  // Đảm bảo thao tác hoán đổi vị trí luôn được thực thi chính xác 1 lần
  const commitReorder = (sourceId, targetId) => {
    if (hasReorderedRef.current) return;
    if (!sourceId || !targetId || String(sourceId) === String(targetId)) return;
    hasReorderedRef.current = true;
    handleReorderInFolder(sourceId, targetId);
  };

  const handleDrop = (e, cardId) => {
    e.preventDefault();
    e.stopPropagation();

    const transferId = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
    const activeDraggedId = activeDragRef.current?.id || draggedListId || transferId;
    const targetId =
      cardId && String(cardId) !== String(activeDraggedId)
        ? cardId
        : (activeDragRef.current?.targetId || dragOverListId);

    commitReorder(activeDraggedId, targetId);
    cleanupDragState();
  };

  const handleGridDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const transferId = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
    const activeDraggedId = activeDragRef.current?.id || draggedListId || transferId;
    const targetId = activeDragRef.current?.targetId || dragOverListId;

    commitReorder(activeDraggedId, targetId);
    cleanupDragState();
  };

  const handleDragEnd = (e) => {
    // Nếu người dùng hủy thao tác kéo bằng phím ESC hoặc trình duyệt báo dropEffect === 'none'
    if (isDragCancelledRef.current || e?.dataTransfer?.dropEffect === 'none') {
      cleanupDragState();
      return;
    }

    // Nếu trình duyệt (như Safari) không dispatch sự kiện drop khi thả gần thẻ kéo,
    // nhưng thẻ mục tiêu targetId vẫn đang được chọn -> cam kết hoán đổi vị trí ngay lập tức!
    const activeDraggedId = activeDragRef.current?.id || draggedListId;
    const targetId = activeDragRef.current?.targetId || dragOverListId;

    if (!hasReorderedRef.current && activeDraggedId && targetId && String(activeDraggedId) !== String(targetId)) {
      commitReorder(activeDraggedId, targetId);
    }
    cleanupDragState();
  };

  const cleanupDragState = () => {
    stopAutoScroll();
    activeDragRef.current = null;
    dragJustEndedRef.current = true;
    setTimeout(() => {
      dragJustEndedRef.current = false;
      isDragCancelledRef.current = false;
    }, 200);
    setDraggedListId(null);
    setDragOverListId(null);
  };

  const toggleExpandFolder = (folderId) => {
    setExpandedFolderIds((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  // Thư mục hiện tại đang mở trong modal Xem chi tiết
  const viewingFolderGroup = useMemo(() => {
    if (!viewingFolderId) return null;
    return folderGroups.find((g) => String(g.id) === String(viewingFolderId)) || null;
  }, [viewingFolderId, folderGroups]);

  // Lọc danh sách bài đọc bên trong modal Xem chi tiết khi người dùng gõ tìm kiếm
  const modalFilteredLists = useMemo(() => {
    if (!viewingFolderGroup) return [];
    const term = modalSearchTerm.trim().toLowerCase();
    if (!term) return viewingFolderGroup.lists;
    return viewingFolderGroup.lists.filter(
      (list) =>
        (list.title && list.title.toLowerCase().includes(term)) ||
        (list.code && list.code.toLowerCase().includes(term)) ||
        (list.sourceReference && list.sourceReference.toLowerCase().includes(term)) ||
        (list.note && list.note.toLowerCase().includes(term))
    );
  }, [viewingFolderGroup, modalSearchTerm]);

  // Tổng số từ vựng trong folder đang xem chi tiết
  const modalTotalVocabs = useMemo(() => {
    if (!viewingFolderGroup) return 0;
    return viewingFolderGroup.lists.reduce((acc, curr) => acc + (curr.vocabCount || 0), 0);
  }, [viewingFolderGroup]);

  // Tự động dừng auto-scroll khi kết thúc hoặc thả kéo
  useEffect(() => {
    if (!draggedListId) {
      stopAutoScroll();
      return;
    }

    const handleWindowDragEnd = () => {
      stopAutoScroll();
    };

    window.addEventListener('dragend', handleWindowDragEnd);
    window.addEventListener('drop', handleWindowDragEnd);

    return () => {
      window.removeEventListener('dragend', handleWindowDragEnd);
      window.removeEventListener('drop', handleWindowDragEnd);
      stopAutoScroll();
    };
  }, [draggedListId]);

  // Xử lý phím ESC: Hủy thao tác kéo thẻ (nếu đang kéo) hoặc đóng modal Xem chi tiết (nếu không kéo)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        const isDragging = Boolean(activeDragRef.current || draggedListId);
        if (isDragging) {
          e.preventDefault();
          e.stopPropagation();
          isDragCancelledRef.current = true;
          hasReorderedRef.current = true;
          cleanupDragState();
          return;
        }

        if (viewingFolderId) {
          setViewingFolderId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [viewingFolderId, draggedListId]);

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

  // Trích xuất danh sách tên bài đọc sạch sẽ cho danh sách (xử lý cả list.passages và legacy list.passage)
  const getPassageTitles = (list) => {
    if (!list) return [];

    const rawPassages = Array.isArray(list.passages) && list.passages.length > 0
      ? list.passages
      : (list.passage ? [{ id: 'legacy', title: '', content: list.passage }] : []);

    if (rawPassages.length === 0) return [];

    return rawPassages.map((p, idx) => {
      let title = (p.title || '').trim();
      const content = p.content || '';

      // Nếu tiêu đề chưa có hoặc là tiêu đề mặc định ("Nội dung bài đọc", "Bài đọc 1"...),
      // ưu tiên trích xuất tiêu đề thực tế từ heading/strong đầu tiên của nội dung bài đọc
      const isGeneric = !title || title.toLowerCase() === 'nội dung bài đọc' || /^bài đọc\s*\d*$/i.test(title);

      if (isGeneric && content) {
        // 1. Thử trích xuất từ thẻ tiêu đề h1-h6 hoặc thẻ in đậm strong/b đầu tiên
        const headingMatch = content.match(/<(?:h[1-6]|strong|b)[^>]*>(.*?)<\/(?:h[1-6]|strong|b)>/i);
        if (headingMatch && headingMatch[1]) {
          const clean = headingMatch[1].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
          if (clean && clean.length > 1) {
            return clean;
          }
        }

        // 2. Thử trích xuất đoạn văn p đầu tiên
        const pMatch = content.match(/<p[^>]*>(.*?)<\/p>/i);
        if (pMatch && pMatch[1]) {
          const clean = pMatch[1].replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
          if (clean && clean.length > 1) {
            return clean.length > 60 ? clean.slice(0, 60) + '...' : clean;
          }
        }

        // 3. Fallback text thuần không dính HTML
        const plainText = content.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
        if (plainText) {
          return plainText.length > 50 ? plainText.slice(0, 50) + '...' : plainText;
        }
      }

      return title || `Bài đọc ${idx + 1}`;
    });
  };

  // Bố cục lưới thư mục chỉ áp dụng ở trang tổng quan
  const showFolderGrid = !isFolderMode && layoutMode === 'folders';

  // Thống kê từng thư mục: số danh sách, số bài đọc, các từ vựng (không trùng)
  const folderStatsById = useMemo(() => {
    const map = {};
    noteFolders.forEach((f) => {
      map[String(f.id)] = { listCount: 0, passageCount: 0, vocabIds: new Set() };
    });
    const listToFolder = {};
    listsWithStats.forEach((l) => {
      const fid = l.folderId ? String(l.folderId) : null;
      if (!fid || !map[fid]) return;
      map[fid].listCount += 1;
      map[fid].passageCount +=
        Array.isArray(l.passages) && l.passages.length > 0 ? l.passages.length : l.passage ? 1 : 0;
      listToFolder[String(l.id)] = fid;
    });
    vocabList.forEach((v) => {
      if (!v) return;
      const ids = getVocabNoteListIds(v);
      const folderIds = new Set();
      ids.forEach((id) => {
        const fid = id != null ? listToFolder[String(id)] : null;
        if (fid) folderIds.add(fid);
      });
      folderIds.forEach((fid) => map[fid].vocabIds.add(v.id || v.word));
    });
    return map;
  }, [noteFolders, listsWithStats, vocabList]);

  // Thư mục hiển thị trong lưới: khớp tên/mã thư mục hoặc có danh sách khớp từ khóa
  const folderCards = useMemo(() => {
    if (selectedFolderFilter === 'none') return [];
    const term = searchTerm.trim().toLowerCase();
    const matchedFolderIds = new Set(
      filteredAndSortedLists.filter((l) => l.folderId).map((l) => String(l.folderId))
    );
    return noteFolders.filter((f) => {
      if (selectedFolderFilter !== 'all' && String(f.id) !== String(selectedFolderFilter)) return false;
      if (!term) return true;
      return (
        (f.name || '').toLowerCase().includes(term) ||
        (f.code || '').toLowerCase().includes(term) ||
        matchedFolderIds.has(String(f.id))
      );
    });
  }, [noteFolders, filteredAndSortedLists, searchTerm, selectedFolderFilter]);

  // Danh sách không thuộc thư mục nào (vẫn hiển thị bên dưới lưới thư mục)
  const standaloneLists = useMemo(
    () =>
      filteredAndSortedLists.filter(
        (l) => !l.folderId || !noteFolders.some((f) => String(f.id) === String(l.folderId))
      ),
    [filteredAndSortedLists, noteFolders]
  );

  // Tổng số bài đọc và từ vựng duy nhất thuộc các danh sách (cho Hero Cover)
  const heroStats = useMemo(() => {
    let totalPassages = 0;
    const validListIds = new Set();
    listsWithStats.forEach((l) => {
      validListIds.add(String(l.id));
      totalPassages +=
        Array.isArray(l.passages) && l.passages.length > 0 ? l.passages.length : l.passage ? 1 : 0;
    });

    const uniqueVocabs = new Set();
    vocabList.forEach((v) => {
      if (!v) return;
      const ids = getVocabNoteListIds(v);
      if (ids.some((id) => validListIds.has(String(id)))) {
        uniqueVocabs.add(v.id || v.word);
      }
    });

    return {
      totalPassages,
      totalVocabs: uniqueVocabs.size,
    };
  }, [listsWithStats, vocabList]);

  const focusedFolderStats = useMemo(() => {
    if (!isFolderMode || !focusedFolder) {
      return { listCount: 0, passageCount: 0, vocabCount: 0 };
    }
    const st = folderStatsById[String(focusedFolder.id)];
    return {
      listCount: st ? st.listCount : 0,
      passageCount: st ? st.passageCount : 0,
      vocabCount: st ? st.vocabIds.size : 0,
    };
  }, [isFolderMode, focusedFolder, folderStatsById]);

  const renderCard = (list, customOnSelect = null, dragProps = null) => {
    const displayCode = list.code || list.shortTitle || 'LIST';
    const displayTitle = list.title || 'Danh sách từ vựng';
    const passageTitles = getPassageTitles(list);
    const createdLabel = formatDate(list.createdAt);

    return (
      <div
        key={list.id}
        data-card-id={list.id}
        draggable={dragProps?.draggable}
        onDragStart={dragProps?.onDragStart}
        onDragEnter={dragProps?.onDragEnter}
        onDragOver={dragProps?.onDragOver}
        onDragLeave={dragProps?.onDragLeave}
        onDragEnd={dragProps?.onDragEnd}
        onDrop={dragProps?.onDrop}
        onClick={() => {
          if (dragJustEndedRef.current) return;
          if (customOnSelect) {
            customOnSelect(list.id);
          } else if (onSelectList) {
            onSelectList(list.id);
          }
        }}
        className={`group relative bg-white rounded-2xl border transition-all duration-200 p-5 flex flex-col justify-between gap-4 cursor-pointer ${
          dragProps?.draggable ? 'cursor-grab active:cursor-grabbing' : ''
        } ${
          dragProps?.isBeingDragged
            ? 'opacity-35 scale-95 ring-2 ring-crimson-primary ring-dashed bg-red-50/20'
            : dragProps?.isOver
            ? 'ring-2 ring-crimson-primary border-crimson-primary bg-red-50/15 shadow-md'
            : 'border-slate-200/90 hover:border-slate-300 hover:shadow-md'
        }`}
      >
        {/* Phần trên: Mã code + thao tác + Tiêu đề + Nguồn/bài đọc */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-bold tracking-wide">
              <span className="material-symbols-outlined text-[14px] text-slate-500">article</span>
              <span>{displayCode}</span>
            </span>

            <div className="flex items-center gap-0.5 shrink-0 -mr-1">
              {onEditReadingList && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditReadingList(list);
                  }}
                  title="Chỉnh sửa danh sách"
                  aria-label={`Chỉnh sửa ${displayTitle}`}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                </button>
              )}

              {onDeleteReadingList && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteReadingList(list.id);
                  }}
                  title="Xóa danh sách từ vựng"
                  aria-label={`Xóa ${displayTitle}`}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                </button>
              )}
            </div>
          </div>

          <h3 className="font-headline text-base font-extrabold text-slate-900 group-hover:text-crimson-primary transition-colors line-clamp-2 leading-snug">
            {displayTitle}
          </h3>

          {/* Nguồn / Ghi chú / Bài đọc gọn gàng */}
          <div className="flex flex-col gap-1.5 text-xs">
            {list.sourceReference ? (
              <div
                className="inline-flex items-center gap-1.5 text-slate-500 truncate"
                title={`Nguồn: ${list.sourceReference}`}
              >
                <span className="material-symbols-outlined text-[15px] text-slate-400 shrink-0">
                  bookmark
                </span>
                <span className="truncate">{list.sourceReference}</span>
              </div>
            ) : list.note ? (
              <div
                className="inline-flex items-center gap-1.5 text-slate-500 truncate"
                title={`Ghi chú: ${list.note}`}
              >
                <span className="material-symbols-outlined text-[15px] text-slate-400 shrink-0">
                  sticky_note_2
                </span>
                <span className="truncate">{list.note}</span>
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic leading-relaxed">
                Danh sách chưa có nguồn hoặc ghi chú.
              </p>
            )}

            {passageTitles.length > 0 && (
              <div
                className="mt-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs text-slate-700 overflow-hidden"
                title={passageTitles.join(' • ')}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="material-symbols-outlined text-[16px] text-slate-500 shrink-0">
                    menu_book
                  </span>
                  <span className="truncate font-semibold">{passageTitles[0]}</span>
                </div>
                {passageTitles.length > 1 && (
                  <span className="text-[11px] text-slate-500 font-semibold shrink-0 whitespace-nowrap">
                    +{passageTitles.length - 1} bài
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Nút căn giữa + Chân thẻ đồng bộ với TopicVocabularyPage */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (dragJustEndedRef.current) return;
              if (customOnSelect) {
                customOnSelect(list.id);
              } else if (onSelectList) {
                onSelectList(list.id);
              }
            }}
            className="w-full h-10 px-4 rounded-xl bg-slate-50 border border-slate-200/90 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-200 group-hover:bg-crimson-primary group-hover:border-crimson-primary group-hover:text-white group-hover:shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <span>Vào học ngay</span>
            <span className="material-symbols-outlined text-[16px] transition-transform duration-200 group-hover:translate-x-1">
              arrow_forward
            </span>
          </button>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-700 tabular-nums">
              {list.vocabCount} từ vựng
            </span>
            {createdLabel && (
              <span className="text-[11px] text-slate-400 tabular-nums truncate">
                {createdLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderRow = (list, customOnSelect = null, dragProps = null) => {
    const displayCode = list.code || list.shortTitle || 'LIST';
    const displayTitle = list.title || 'Danh sách từ vựng';
    const passageTitles = getPassageTitles(list);

    return (
      <div
        key={list.id}
        data-card-id={list.id}
        draggable={dragProps?.draggable}
        onDragStart={dragProps?.onDragStart}
        onDragEnter={dragProps?.onDragEnter}
        onDragOver={dragProps?.onDragOver}
        onDragLeave={dragProps?.onDragLeave}
        onDragEnd={dragProps?.onDragEnd}
        onDrop={dragProps?.onDrop}
        onClick={() => {
          if (dragJustEndedRef.current) return;
          if (customOnSelect) {
            customOnSelect(list.id);
          } else if (onSelectList) {
            onSelectList(list.id);
          }
        }}
        className={`group relative bg-white rounded-xl border transition-all duration-150 px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-4 cursor-pointer shadow-sm hover:border-slate-300 ${
          dragProps?.isBeingDragged
            ? 'opacity-40 scale-[0.99] border-dashed border-crimson-primary bg-red-50/20'
            : dragProps?.isOver
            ? 'ring-2 ring-crimson-primary border-crimson-primary bg-red-50/15 shadow-sm'
            : 'border-slate-200/90'
        }`}
      >
        {/* Left Section: Drag handle + Code + Title + Date + Note/Source preview */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="material-symbols-outlined text-[19px] text-slate-300 group-hover:text-slate-500 cursor-grab active:cursor-grabbing select-none shrink-0"
            title="Kéo thả để sắp xếp vị trí"
            onClick={(e) => e.stopPropagation()}
          >
            drag_indicator
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-bold tracking-wide shrink-0">
            <span className="material-symbols-outlined text-[14px] text-slate-500">article</span>
            <span>{displayCode}</span>
          </span>

          <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-crimson-primary transition-colors truncate min-w-0">
            {displayTitle}
          </h3>

          {list.createdAt && (
            <span className="text-[11px] text-slate-400 font-medium shrink-0 hidden md:inline tabular-nums">
              {formatDate(list.createdAt)}
            </span>
          )}

          {list.sourceReference ? (
            <span
              className="items-center gap-1 text-xs text-slate-500 font-medium truncate max-w-[200px] hidden lg:inline-flex"
              title={`Nguồn: ${list.sourceReference}`}
            >
              <span className="material-symbols-outlined text-[14px] text-slate-400 shrink-0">bookmark</span>
              <span className="truncate">{list.sourceReference}</span>
            </span>
          ) : list.note ? (
            <span
              className="items-center gap-1 text-xs text-slate-500 font-medium truncate max-w-[200px] hidden lg:inline-flex"
              title={`Ghi chú: ${list.note}`}
            >
              <span className="material-symbols-outlined text-[14px] text-slate-400 shrink-0">sticky_note_2</span>
              <span className="truncate">{list.note}</span>
            </span>
          ) : null}

          {passageTitles.length > 0 && (
            <span
              className="items-center gap-1 text-xs text-slate-700 font-semibold truncate max-w-[240px] hidden xl:inline-flex"
              title={`Bài đọc: ${passageTitles.join(', ')}`}
            >
              <span className="material-symbols-outlined text-[15px] text-slate-500 shrink-0">menu_book</span>
              <span className="truncate">{passageTitles[0]}</span>
              {passageTitles.length > 1 && (
                <span className="text-[11px] text-slate-500 font-semibold shrink-0">
                  +{passageTitles.length - 1} bài
                </span>
              )}
            </span>
          )}
        </div>

        {/* Right Section: Vocab count + Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="text-xs font-bold text-slate-700 tabular-nums shrink-0">
            {list.vocabCount} từ
          </span>

          <div className="flex items-center gap-0.5">
            {onEditReadingList && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditReadingList(list);
                }}
                title="Chỉnh sửa danh sách"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">edit</span>
              </button>
            )}

            {onDeleteReadingList && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteReadingList(list.id);
                }}
                title="Xóa danh sách từ vựng"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
              </button>
            )}
          </div>

          <span className="items-center gap-1 text-xs font-bold text-slate-700 group-hover:text-slate-950 transition-colors shrink-0 hidden sm:inline-flex">
            <span>Vào học</span>
            <span className="material-symbols-outlined text-[15px] transition-transform duration-200 group-hover:translate-x-0.5">
              arrow_forward
            </span>
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col gap-5">
      {/* 1. Red Hero Cover (Đồng bộ ngôn ngữ thiết kế với All Vocabulary & Topic Vocabulary) */}
      <div
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#be1824] via-[#d3202b] to-[#b91622] shadow-lg shadow-red-950/10 border border-red-400/20 px-6 pb-5 sm:px-8 sm:py-6 text-white ${
          isFolderMode && focusedFolder?.code ? 'pt-8 sm:pt-6' : 'pt-5 sm:pt-6'
        }`}
      >
        {/* Nhãn mã thư mục gắn gọn ở mép trên bên trái thẻ đỏ */}
        {isFolderMode && focusedFolder?.code && (
          <div className="absolute top-0 left-0 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-br-xl bg-slate-950/35 border-r border-b border-white/15 backdrop-blur-sm text-[11px] font-extrabold tracking-widest uppercase text-white select-none">
            <span className="material-symbols-outlined text-[13px] text-rose-100/90">folder_open</span>
            <span>{focusedFolder.code}</span>
          </div>
        )}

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
                {isFolderMode && focusedFolder ? focusedFolder.name : 'Danh sách từ vựng'}
              </h1>
              <p className="text-xs sm:text-sm text-rose-50/90 leading-relaxed max-w-2xl">
                {isFolderMode && focusedFolder
                  ? focusedFolder.description?.trim() ||
                    'Quản lý các danh sách bài đọc và từ vựng thuộc thư mục học tập này.'
                  : 'Tổ chức từ vựng theo từng thư mục học phần, bài đọc và lộ trình ôn tập của riêng bạn.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                {isFolderMode && focusedFolder ? (
                  <>
                    {onOpenAddReadingListModal && (
                      <button
                        type="button"
                        onClick={() => onOpenAddReadingListModal({ defaultFolderId: focusedFolderId })}
                        className="group/btn h-10 px-4 rounded-xl bg-white hover:bg-rose-50 text-[#b91c1c] font-bold text-xs shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none transition-transform duration-200 group-hover/btn:rotate-90">
                          add
                        </span>
                        <span>Thêm danh sách mới</span>
                      </button>
                    )}
                    {onEditFolder && (
                      <button
                        type="button"
                        onClick={() => onEditFolder(focusedFolder)}
                        className="group/btn h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs border border-white/25 backdrop-blur-sm shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px] leading-none transition-transform duration-200 group-hover/btn:-rotate-12">
                          edit
                        </span>
                        <span>Sửa thư mục</span>
                      </button>
                    )}
                    {onDeleteFolder && (
                      <button
                        type="button"
                        onClick={() => onDeleteFolder(focusedFolder.id)}
                        title="Xóa thư mục"
                        aria-label="Xóa thư mục"
                        className="group/btn w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover/btn:scale-110">
                          delete
                        </span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {onOpenAddFolderModal && (
                      <button
                        type="button"
                        onClick={onOpenAddFolderModal}
                        className="group/btn h-10 px-4 rounded-xl bg-white hover:bg-rose-50 text-[#b91c1c] font-bold text-xs shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                      >
                        <span className="material-symbols-outlined text-[18px] leading-none transition-transform duration-200 group-hover/btn:scale-110">
                          create_new_folder
                        </span>
                        <span>Tạo thư mục mới</span>
                      </button>
                    )}
                    {onOpenAddReadingListModal && (
                      <button
                        type="button"
                        onClick={() => onOpenAddReadingListModal()}
                        className="group/btn h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs border border-white/25 backdrop-blur-sm shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#c41b26]"
                      >
                        <span className="material-symbols-outlined text-[17px] leading-none transition-transform duration-200 group-hover/btn:scale-110">
                          post_add
                        </span>
                        <span>Thêm danh sách</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              <div aria-hidden="true" className="hidden sm:block h-8 w-px bg-white/20 shrink-0" />

              <dl className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
                {!isFolderMode && (
                  <div className="flex flex-col-reverse items-center text-center">
                    <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                      Thư mục
                    </dt>
                    <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                      {noteFolders.length}
                    </dd>
                  </div>
                )}

                <div className="flex flex-col-reverse items-center text-center">
                  <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                    Danh sách
                  </dt>
                  <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                    {isFolderMode ? focusedFolderStats.listCount : readingLists.length}
                  </dd>
                </div>

                <div className="flex flex-col-reverse items-center text-center">
                  <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                    Bài đọc
                  </dt>
                  <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                    {isFolderMode ? focusedFolderStats.passageCount : heroStats.totalPassages}
                  </dd>
                </div>

                <div className="flex flex-col-reverse items-center text-center">
                  <dt className="text-[11px] font-medium text-rose-100/85 mt-1 whitespace-nowrap">
                    Từ vựng
                  </dt>
                  <dd className="font-headline text-xl font-extrabold text-white leading-none tabular-nums">
                    {isFolderMode ? focusedFolderStats.vocabCount : heroStats.totalVocabs}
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

      {/* 2. Thanh tìm kiếm, chuyển chế độ xem & bộ lọc cân đối (đồng bộ Topic Vocabulary & Word Families) */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        {/* Ô tìm kiếm full width */}
        <div className="relative flex-1 min-w-0 h-11 flex items-center">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã code (AV5, LIST...), tên thư mục, bài đọc, nguồn..."
            className="w-full h-full pl-10 pr-24 bg-white border border-slate-200/90 rounded-xl text-[13px] outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all text-slate-900 placeholder:text-slate-400 shadow-sm"
          />
          {searchTerm && (
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                {showFolderGrid ? `${folderCards.length} thư mục` : `${filteredAndSortedLists.length} danh sách`}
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

        {/* Nhóm điều khiển bên phải */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          {/* Chuyển bố cục: Theo nhóm / Thư mục (Segmented Control sáng) */}
          {!isFolderMode && (
            <div
              role="group"
              aria-label="Chế độ hiển thị"
              className="flex items-center gap-1 p-1 h-11 bg-slate-100/95 rounded-xl border border-slate-200/80 shadow-sm shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetLayoutMode('grouped')}
                className={`h-full px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap border transition-all duration-150 cursor-pointer ${
                  layoutMode === 'grouped'
                    ? 'bg-white text-crimson-primary font-bold border-slate-200/90 shadow-sm'
                    : 'border-transparent text-slate-600 font-medium hover:text-slate-900 hover:bg-white/60'
                }`}
                title="Hiển thị thư mục kèm danh sách"
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    layoutMode === 'grouped' ? 'text-crimson-primary' : 'text-slate-400'
                  }`}
                >
                  view_agenda
                </span>
                <span>Theo nhóm</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetLayoutMode('folders')}
                className={`h-full px-3 rounded-lg text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap border transition-all duration-150 cursor-pointer ${
                  layoutMode === 'folders'
                    ? 'bg-white text-crimson-primary font-bold border-slate-200/90 shadow-sm'
                    : 'border-transparent text-slate-600 font-medium hover:text-slate-900 hover:bg-white/60'
                }`}
                title="Chỉ hiển thị các thư mục"
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    layoutMode === 'folders' ? 'text-crimson-primary' : 'text-slate-400'
                  }`}
                >
                  grid_view
                </span>
                <span>Thư mục</span>
              </button>
            </div>
          )}

          {/* Bộ lọc thư mục */}
          {!isFolderMode && noteFolders.length > 0 && (
            <div className="relative" ref={folderFilterRef}>
              <button
                type="button"
                onClick={() => {
                  setIsFolderFilterOpen((prev) => !prev);
                  setIsSortOpen(false);
                }}
                className={`h-11 px-3.5 rounded-xl border bg-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                  isFolderFilterOpen
                    ? 'border-crimson-primary ring-2 ring-crimson-primary/15'
                    : 'border-slate-200/90 hover:border-slate-300 text-slate-700'
                }`}
              >
                <span className="material-symbols-outlined text-[16px] text-slate-500">folder_open</span>
                <span className="font-bold text-slate-800 max-w-[130px] truncate">{selectedFolderLabel}</span>
                <span
                  className={`material-symbols-outlined text-[16px] text-slate-400 transition-transform duration-200 ${
                    isFolderFilterOpen ? 'rotate-180 text-crimson-primary' : ''
                  }`}
                >
                  expand_more
                </span>
              </button>

              {isFolderFilterOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-50 flex flex-col gap-0.5 max-h-64 overflow-y-auto custom-scrollbar">
                  <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    Lọc theo thư mục
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderFilter('all');
                      setIsFolderFilterOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between text-left transition-colors cursor-pointer ${
                      selectedFolderFilter === 'all'
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>Tất cả thư mục</span>
                    {selectedFolderFilter === 'all' && (
                      <span className="material-symbols-outlined text-[15px] text-slate-900">check</span>
                    )}
                  </button>
                  {noteFolders.map((f) => {
                    const isSelected = String(f.id) === String(selectedFolderFilter);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setSelectedFolderFilter(String(f.id));
                          setIsFolderFilterOpen(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-100 text-slate-900 font-bold'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate flex-1 min-w-0 pr-1">
                          <span className="material-symbols-outlined text-[15px] text-slate-500 shrink-0">folder_open</span>
                          <span className="truncate">{f.name}</span>
                        </div>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[15px] text-slate-900 shrink-0">check</span>
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderFilter('none');
                      setIsFolderFilterOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between text-left transition-colors cursor-pointer ${
                      selectedFolderFilter === 'none'
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[15px] text-slate-400">folder_off</span>
                      <span>Danh sách riêng lẻ</span>
                    </div>
                    {selectedFolderFilter === 'none' && (
                      <span className="material-symbols-outlined text-[15px] text-slate-900">check</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Sắp xếp dropdown */}
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => {
                setIsSortOpen((prev) => !prev);
                setIsFolderFilterOpen(false);
              }}
              className={`h-11 px-3.5 rounded-xl border bg-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                isSortOpen
                  ? 'border-crimson-primary ring-2 ring-crimson-primary/15'
                  : 'border-slate-200/90 hover:border-slate-300 text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] text-slate-400">swap_vert</span>
              <span className="font-bold text-slate-800 whitespace-nowrap">{selectedSortLabel}</span>
              <span
                className={`material-symbols-outlined text-[16px] text-slate-400 transition-transform duration-200 ${
                  isSortOpen ? 'rotate-180 text-crimson-primary' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {isSortOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-50 flex flex-col gap-0.5">
                <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Sắp xếp theo
                </div>
                {[
                  { id: 'custom', label: 'Tùy chỉnh (Kéo thả)', icon: 'swap_vert' },
                  { id: 'oldest', label: 'Cũ nhất trước', icon: 'history' },
                  { id: 'newest', label: 'Mới nhất trước', icon: 'schedule' },
                  { id: 'most-vocabs', label: 'Nhiều từ vựng nhất', icon: 'format_list_numbered' },
                  { id: 'title-az', label: 'Tên danh sách (A–Z)', icon: 'sort_by_alpha' },
                ].map((opt) => {
                  const isSelected = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.id);
                        try {
                          localStorage.setItem('list_vocab_sort_by', opt.id);
                        } catch (err) {
                          console.warn('Không thể lưu kiểu sắp xếp:', err);
                        }
                        setIsSortOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl text-xs flex items-center justify-between text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-100 text-slate-900 font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`material-symbols-outlined text-[16px] ${
                            isSelected ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {opt.icon}
                        </span>
                        <span>{opt.label}</span>
                      </div>
                      {isSelected && (
                        <span className="material-symbols-outlined text-[15px] text-slate-900">check</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Nội dung chính: Lưới thư mục hoặc Nhóm danh sách */}
      {showFolderGrid ? (
        /* 3a. Bố cục "Thư mục": lưới thẻ thư mục đồng bộ thiết kế với Topic Vocabulary */
        <div className="flex flex-col gap-6">
          {folderCards.length === 0 && standaloneLists.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-14 text-center max-w-xl mx-auto shadow-sm my-4">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-[26px]">
                  {searchTerm.trim() ? 'search_off' : 'folder_open'}
                </span>
              </div>
              <h3 className="font-headline text-base font-bold text-slate-900 mb-1.5">
                {searchTerm.trim() ? 'Không tìm thấy thư mục phù hợp' : 'Chưa có thư mục học tập nào'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto mb-5">
                {searchTerm.trim()
                  ? `Không có thư mục nào khớp với "${searchTerm}". Hãy thử từ khóa khác.`
                  : 'Tạo thư mục để gom nhóm các danh sách bài đọc theo môn học, giáo trình hoặc mục tiêu ôn tập.'}
              </p>
              {searchTerm.trim() ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Xóa bộ lọc tìm kiếm
                </button>
              ) : (
                onOpenAddFolderModal && (
                  <button
                    type="button"
                    onClick={onOpenAddFolderModal}
                    className="h-10 px-5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
                    <span>Tạo thư mục đầu tiên</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {folderCards.map((folder) => {
                const stats = folderStatsById[String(folder.id)] || {
                  listCount: 0,
                  passageCount: 0,
                  vocabIds: new Set(),
                };
                return (
                  <div
                    key={folder.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenFolder && onOpenFolder(folder.id)}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && onOpenFolder) {
                        e.preventDefault();
                        onOpenFolder(folder.id);
                      }
                    }}
                    className="group relative bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 hover:shadow-md transition-all duration-200 p-5 flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-primary/40"
                  >
                    {/* Phần trên: Icon thư mục + Tên + Mã + Nút sửa/xóa + Mô tả */}
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                          >
                            <span className="material-symbols-outlined text-[19px] text-slate-600 group-hover:text-crimson-primary transition-colors">
                              folder_open
                            </span>
                          </span>
                          <h3
                            className="font-headline text-base font-extrabold text-slate-900 group-hover:text-crimson-primary transition-colors truncate"
                            title={folder.name}
                          >
                            {folder.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5">
                          {onEditFolder && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditFolder(folder);
                              }}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                              title="Chỉnh sửa thư mục"
                              aria-label={`Chỉnh sửa thư mục ${folder.name}`}
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                          )}
                          {onDeleteFolder && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteFolder(folder.id);
                              }}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                              title="Xóa thư mục"
                              aria-label={`Xóa thư mục ${folder.name}`}
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {folder.description?.trim() ? (
                        <p
                          className="text-xs text-slate-500 leading-relaxed line-clamp-2"
                          title={folder.description}
                        >
                          {folder.description}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-400 italic leading-relaxed line-clamp-2">
                          Thư mục chưa có mô tả.
                        </p>
                      )}
                    </div>

                    {/* Nút căn giữa "Mở thư mục" kèm hiệu ứng hover sắc đỏ thương hiệu + Chân thẻ rõ nghĩa */}
                    <div className="flex flex-col gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenFolder) onOpenFolder(folder.id);
                        }}
                        className="w-full h-10 px-4 rounded-xl bg-slate-50 border border-slate-200/90 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-200 group-hover:bg-crimson-primary group-hover:border-crimson-primary group-hover:text-white group-hover:shadow-sm active:scale-[0.98] cursor-pointer"
                      >
                        <span>Mở thư mục</span>
                        <span className="material-symbols-outlined text-[16px] transition-transform duration-200 group-hover:translate-x-1">
                          arrow_forward
                        </span>
                      </button>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-500 min-w-0 flex-wrap">
                          <span className="font-bold text-slate-700 tabular-nums">
                            {stats.listCount} danh sách
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-600 tabular-nums">
                            {stats.vocabIds.size} từ vựng
                          </span>
                          {stats.passageCount > 0 && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-500 tabular-nums">
                                {stats.passageCount} bài đọc
                              </span>
                            </>
                          )}
                        </div>
                        {folder.code && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-bold tracking-wide shrink-0">
                            {folder.code}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Danh sách chưa thuộc thư mục nào */}
          {standaloneLists.length > 0 && (
            <section className="flex flex-col gap-4 pt-2">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[20px] text-slate-400">folder_off</span>
                <h2 className="font-headline text-base font-extrabold text-slate-900 tracking-tight">
                  Danh sách riêng lẻ
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold border border-slate-200/80 tabular-nums">
                  {standaloneLists.length} danh sách
                </span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {standaloneLists.map((list) => renderCard(list))}
              </div>
            </section>
          )}
        </div>
      ) : folderGroups.length === 0 ? (
        /* Empty State */
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 sm:p-14 text-center max-w-xl mx-auto shadow-sm my-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-[26px]">
              {searchTerm ? 'search_off' : 'auto_stories'}
            </span>
          </div>
          <h3 className="font-headline text-base font-bold text-slate-900 mb-1.5">
            {searchTerm
              ? 'Không tìm thấy danh sách từ vựng phù hợp'
              : selectedFolderFilter === 'none'
              ? 'Chưa có danh sách riêng lẻ nào'
              : 'Chưa có danh sách từ vựng nào'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto mb-5">
            {searchTerm
              ? `Không tìm thấy danh sách nào khớp với từ khóa "${searchTerm}". Hãy thử từ khóa khác.`
              : selectedFolderFilter === 'none'
              ? 'Tất cả các danh sách đã được phân bổ vào các thư mục tương ứng.'
              : 'Tạo danh sách từ vựng để gom nhóm từ theo từng bài đọc, bài nghe hoặc giáo trình.'}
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
              onClick={onOpenAddReadingListModal}
              className="h-10 px-5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tạo danh sách đầu tiên</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          {folderGroups.map((group) => {
            const isExpanded = Boolean(expandedFolderIds[group.id]);
            const isCollapsed = !isFolderMode && Boolean(collapsedFolderIds[group.id]);
            const limit = isFolderMode ? group.lists.length : isExpanded ? 6 : 3;
            const displayedLists = group.lists.slice(0, limit);

            return (
              <section
                key={group.id}
                className={`flex flex-col ${isCollapsed ? 'mb-3' : 'mb-7'} last:mb-0`}
              >
                {!isFolderMode && (
                  <div className={`flex items-center gap-3 ${isCollapsed ? 'mb-0' : 'mb-3.5'}`}>
                    {/* Left: Icon, Name, Badge, Count */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`material-symbols-outlined text-[21px] select-none shrink-0 ${
                          group.isStandalone ? 'text-slate-400' : 'text-slate-600'
                        }`}
                      >
                        {group.isStandalone ? 'folder_off' : 'folder_open'}
                      </span>

                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-headline text-base font-extrabold text-slate-900 tracking-tight">
                          {!group.isStandalone && onOpenFolder ? (
                            <button
                              type="button"
                              onClick={() => onOpenFolder(group.id)}
                              className="hover:text-crimson-primary hover:underline underline-offset-4 decoration-2 transition-colors cursor-pointer text-left"
                              title="Mở trang thư mục"
                            >
                              {group.name}
                            </button>
                          ) : (
                            group.name
                          )}
                        </h2>

                        {group.code && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80 text-[10px] font-bold tracking-wide">
                            {group.code}
                          </span>
                        )}

                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold border border-slate-200/80 tabular-nums">
                          {group.lists.length} danh sách
                        </span>
                      </div>
                    </div>

                    {/* Đường kẻ ngang sang bên phải */}
                    <div className="flex-1 h-px bg-slate-200/80" />

                    {/* Right: Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onOpenAddReadingListModal && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAddReadingListModal(
                              group.isStandalone ? null : { defaultFolderId: group.id }
                            )
                          }
                          className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1 transition-colors hover:border-slate-300 cursor-pointer"
                          title={group.isStandalone ? 'Thêm danh sách riêng lẻ' : 'Thêm danh sách vào thư mục này'}
                        >
                          <span className="material-symbols-outlined text-[15px] text-crimson-primary">add</span>
                          <span className="hidden sm:inline">Thêm danh sách</span>
                        </button>
                      )}

                      {!group.isStandalone && onEditFolder && (
                        <button
                          type="button"
                          onClick={() => onEditFolder(group.folder)}
                          className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                          title="Chỉnh sửa thư mục"
                        >
                          <span className="material-symbols-outlined text-[15px]">edit</span>
                        </button>
                      )}

                      {!group.isStandalone && onDeleteFolder && (
                        <button
                          type="button"
                          onClick={() => onDeleteFolder(group.id)}
                          className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-crimson-primary flex items-center justify-center transition-colors cursor-pointer"
                          title="Xóa thư mục"
                        >
                          <span className="material-symbols-outlined text-[15px]">delete</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleCollapseFolder(group.id)}
                        className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                        title={isCollapsed ? 'Mở rộng thư mục' : 'Thu gọn thư mục'}
                      >
                        <span
                          className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${
                            isCollapsed ? 'rotate-180' : 'rotate-0'
                          }`}
                        >
                          keyboard_arrow_down
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Danh sách thẻ: Mặc định hiển thị 3 thẻ, ấn Xem thêm sẽ hiển thị 6 thẻ */}
                {!isCollapsed && (
                  group.lists.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white/80 p-6 sm:p-8 text-center flex flex-col items-center justify-center gap-2">
                      <span className="material-symbols-outlined text-[24px] text-slate-300">folder_open</span>
                      <p className="text-xs font-medium text-slate-500">
                        {searchTerm.trim()
                          ? 'Không có danh sách nào khớp với từ khóa tìm kiếm.'
                          : 'Chưa có danh sách bài đọc nào trong thư mục này.'}
                      </p>
                      {onOpenAddReadingListModal && !searchTerm.trim() && (
                        <button
                          type="button"
                          onClick={() => onOpenAddReadingListModal({ defaultFolderId: group.id })}
                          className="mt-1 h-9 px-3.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">add</span>
                          <span>Thêm danh sách vào thư mục</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                        onDragOver={handleGridDragOver}
                        onDragLeave={handleGridDragLeave}
                        onDrop={handleGridDrop}
                      >
                        {displayedLists.map((list) => {
                          const isBeingDragged = String(draggedListId) === String(list.id);
                          const isOver = String(dragOverListId) === String(list.id);

                          return renderCard(list, null, {
                            draggable: !searchTerm.trim() && (sortBy === 'custom' || !sortBy),
                            isBeingDragged,
                            isOver,
                            onDragStart: (e) => handleDragStart(e, list.id),
                            onDragEnter: handleDragEnter,
                            onDragOver: handleDragOver,
                            onDragLeave: handleDragLeave,
                            onDragEnd: handleDragEnd,
                            onDrop: (e) => handleDrop(e, list.id),
                          });
                        })}
                      </div>

                      {/* Chân nhóm: tiến độ hiển thị + Xem thêm / Mở thư mục */}
                      {!isFolderMode && (
                        <div className="flex items-center justify-between pt-2 pb-0.5 px-1 flex-wrap gap-2 text-xs">
                          <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                            Đang hiển thị {displayedLists.length} / {group.lists.length} danh sách
                          </span>

                          <div className="flex items-center gap-2">
                            {group.lists.length > 3 && (
                              <button
                                type="button"
                                onClick={() => toggleExpandFolder(group.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 font-semibold transition-colors cursor-pointer"
                              >
                                <span>{isExpanded ? 'Thu gọn' : 'Xem thêm'}</span>
                                <span
                                  className={`material-symbols-outlined text-[15px] transition-transform duration-200 ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                >
                                  expand_more
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (!group.isStandalone && onOpenFolder) {
                                  onOpenFolder(group.id);
                                  return;
                                }
                                setViewingFolderId(group.id);
                                setModalSearchTerm('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 font-semibold transition-colors cursor-pointer"
                            >
                              <span>Xem tất cả</span>
                              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Modal Xem chi tiết: Hiển thị trọn vẹn tất cả danh sách bài đọc của thư mục */}
      {viewingFolderGroup && (
        <div
          /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-sm overflow-y-auto max-sm:p-2"
          onClick={() => setViewingFolderId(null)}
        >
          <div
            className="relative w-full max-w-[1160px] bg-white rounded-2xl shadow-2xl flex flex-col my-auto max-h-[92vh] max-sm:max-h-[calc(100dvh-1rem)] overflow-hidden border border-slate-200/90"
            onClick={(e) => e.stopPropagation()}
            onDragOver={handleModalBodyDragOver}
            onDragLeave={handleModalBodyDragLeave}
          >
            {/* Modal Header sạch gọn */}
            <div className="px-6 sm:px-7 pt-5 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 bg-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                  <span
                    className={`material-symbols-outlined text-[22px] ${
                      viewingFolderGroup.isStandalone ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {viewingFolderGroup.isStandalone ? 'folder_off' : 'folder_open'}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-headline text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                      {viewingFolderGroup.name}
                    </h2>
                    {viewingFolderGroup.code && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold">
                        {viewingFolderGroup.code}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      {viewingFolderGroup.lists.length} danh sách · {modalTotalVocabs} từ vựng
                    </span>
                  </div>

                  {viewingFolderGroup.folder?.description && (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {viewingFolderGroup.folder.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onOpenAddReadingListModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAddReadingListModal(
                        viewingFolderGroup.isStandalone ? null : { defaultFolderId: viewingFolderGroup.id }
                      );
                    }}
                    className="h-9 px-3.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Thêm danh sách</span>
                  </button>
                )}

                <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
                  ESC
                </kbd>

                <button
                  onClick={() => setViewingFolderId(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  type="button"
                  title="Đóng hộp thoại (ESC)"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            {/* Modal Toolbar */}
            <div className="px-6 sm:px-7 py-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0 flex-wrap">
              <div className="relative flex-1 max-w-sm">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px] pointer-events-none">
                  search
                </span>
                <input
                  type="text"
                  value={modalSearchTerm}
                  onChange={(e) => setModalSearchTerm(e.target.value)}
                  placeholder="Tìm danh sách theo tên, mã code, nguồn..."
                  className="w-full h-9 pl-9 pr-7 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all"
                />
                {modalSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setModalSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/90 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSetModalViewMode('grid')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer select-none ${
                    modalViewMode === 'grid'
                      ? 'bg-white text-crimson-primary border-slate-200/90 shadow-sm'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                  title="Xem dưới dạng cột"
                >
                  <span className="material-symbols-outlined text-[16px]">grid_view</span>
                  <span>Dạng cột</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSetModalViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer select-none ${
                    modalViewMode === 'list'
                      ? 'bg-white text-crimson-primary border-slate-200/90 shadow-sm'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                  title="Xem dưới dạng danh sách"
                >
                  <span className="material-symbols-outlined text-[16px]">view_list</span>
                  <span>Dạng danh sách</span>
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div
              ref={modalBodyRef}
              onDragOver={handleModalBodyDragOver}
              onDragLeave={handleModalBodyDragLeave}
              className="p-6 sm:p-7 overflow-y-auto flex-1 bg-slate-50/50 custom-scrollbar"
            >
              {modalFilteredLists.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center justify-center gap-2">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]">search_off</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-600">
                    Không tìm thấy danh sách nào khớp với từ khóa &ldquo;{modalSearchTerm}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalSearchTerm('')}
                    className="mt-1 text-xs text-crimson-primary font-bold hover:underline cursor-pointer"
                  >
                    Xóa tìm kiếm
                  </button>
                </div>
              ) : modalViewMode === 'list' ? (
                <div
                  className="flex flex-col gap-2.5"
                  onDragOver={handleGridDragOver}
                  onDragLeave={handleGridDragLeave}
                  onDrop={handleGridDrop}
                >
                  {modalFilteredLists.map((list) => {
                    const isBeingDragged = String(draggedListId) === String(list.id);
                    const isOver = String(dragOverListId) === String(list.id);

                    return renderRow(
                      list,
                      (id) => {
                        if (dragJustEndedRef.current) return;
                        setViewingFolderId(null);
                        if (onSelectList) onSelectList(id);
                      },
                      {
                        draggable: !modalSearchTerm.trim(),
                        isBeingDragged,
                        isOver,
                        onDragStart: (e) => handleDragStart(e, list.id),
                        onDragEnter: handleDragEnter,
                        onDragOver: handleDragOver,
                        onDragLeave: handleDragLeave,
                        onDragEnd: handleDragEnd,
                        onDrop: (e) => handleDrop(e, list.id),
                      }
                    );
                  })}
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                  onDragOver={handleGridDragOver}
                  onDragLeave={handleGridDragLeave}
                  onDrop={handleGridDrop}
                >
                  {modalFilteredLists.map((list) => {
                    const isBeingDragged = String(draggedListId) === String(list.id);
                    const isOver = String(dragOverListId) === String(list.id);

                    return renderCard(
                      list,
                      (id) => {
                        if (dragJustEndedRef.current) return;
                        setViewingFolderId(null);
                        if (onSelectList) onSelectList(id);
                      },
                      {
                        draggable: !modalSearchTerm.trim(),
                        isBeingDragged,
                        isOver,
                        onDragStart: (e) => handleDragStart(e, list.id),
                        onDragEnter: handleDragEnter,
                        onDragOver: handleDragOver,
                        onDragLeave: handleDragLeave,
                        onDragEnd: handleDragEnd,
                        onDrop: (e) => handleDrop(e, list.id),
                      }
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 sm:px-7 py-3.5 border-t border-slate-200/80 bg-white flex items-center justify-between shrink-0 flex-wrap gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="material-symbols-outlined text-[16px] text-slate-400">drag_indicator</span>
                <span>
                  {modalSearchTerm.trim()
                    ? 'Đang lọc tìm kiếm — xóa từ khóa để kéo thả sắp xếp.'
                    : 'Kéo thả danh sách bất kỳ để thay đổi vị trí sắp xếp.'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setViewingFolderId(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận chuyển thư mục */}
      <MoveFolderConfirmModal
        isOpen={moveModalState.isOpen}
        onClose={() => setMoveModalState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={moveModalState.onConfirm}
        listName={moveModalState.listName}
        listCode={moveModalState.listCode}
        sourceFolderName={moveModalState.sourceFolderName}
        targetFolderName={moveModalState.targetFolderName}
      />
    </div>
  );
}
