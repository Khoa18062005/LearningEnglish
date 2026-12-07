import React, { useState, useEffect, useMemo, useRef } from 'react';
import { submitFormSoon } from '../../../utils/submitShortcut';
import TipTapEditor from '../../../components/TipTapEditor';

const removeVietnameseTones = (str) => {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
};

// Gợi ý mã danh sách theo mã thư mục: thư mục "AV5" -> "AV5 - 01", "AV5 - 02"...
// Thư mục không có mã (hoặc không chọn thư mục) -> "LIST 01".
// Lấy số nhỏ nhất chưa bị dùng, so sánh không phân biệt hoa thường.
function suggestListCode(folder, existingLists) {
  const prefix = (folder?.code || '').trim().toUpperCase();
  const usedCodes = new Set(
    existingLists
      .map((l) => (l.code || l.shortTitle || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const format = (n) => {
    const num = String(n).padStart(2, '0');
    return prefix ? `${prefix} - ${num}` : `LIST ${num}`;
  };
  let n = 1;
  while (usedCodes.has(format(n))) n++;
  return format(n);
}

export default function AddReadingListModal({
  isOpen,
  onClose,
  onSave,
  existingLists = [],
  existingFolders = [],
  defaultFolderId = null,
  onOpenCreateFolder = null,
  initialData = null,
}) {
  const [code, setCode] = useState('');
  // true khi mã đang là gợi ý tự động; người dùng tự gõ mã thì không ghi đè nữa
  const [isCodeAutoSuggested, setIsCodeAutoSuggested] = useState(false);
  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState(defaultFolderId || initialData?.folderId || '');
  const [isFolderDropdownOpen, setIsFolderDropdownOpen] = useState(false);
  const [folderSearch, setFolderSearch] = useState('');
  const folderDropdownRef = useRef(null);
  const folderSearchInputRef = useRef(null);
  const [sourceReference, setSourceReference] = useState('');
  const [note, setNote] = useState('');
  const [passages, setPassages] = useState([]);
  const [showPassages, setShowPassages] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const isMac = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || ''),
    []
  );

  // Đóng dropdown khi click ra ngoài và focus ô tìm kiếm khi mở
  useEffect(() => {
    if (!isFolderDropdownOpen) {
      setFolderSearch('');
      return;
    }
    const focusTimer = setTimeout(() => {
      folderSearchInputRef.current?.focus();
    }, 30);
    const handleClickOutside = (e) => {
      if (folderDropdownRef.current && !folderDropdownRef.current.contains(e.target)) {
        setIsFolderDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isFolderDropdownOpen]);

  const filteredFolders = useMemo(() => {
    const q = removeVietnameseTones(folderSearch.trim());
    if (!q) return existingFolders;
    return existingFolders.filter((f) => {
      const nameNorm = removeVietnameseTones(f.name || '');
      const codeNorm = removeVietnameseTones(f.code || '');
      return nameNorm.includes(q) || codeNorm.includes(q);
    });
  }, [existingFolders, folderSearch]);

  const showStandaloneOption = useMemo(() => {
    const q = removeVietnameseTones(folderSearch.trim());
    if (!q) return true;
    return 'danh sach rieng le khong thuoc thu muc'.includes(q);
  }, [folderSearch]);

  const selectedFolder = existingFolders.find(
    (f) => String(f.id) === String(folderId)
  );

  // Đổi thư mục; khi tạo mới và mã vẫn là gợi ý tự động thì gợi ý lại theo thư mục mới
  const changeFolder = (newFolderId) => {
    setFolderId(newFolderId);
    if (!initialData && isCodeAutoSuggested) {
      const folder = existingFolders.find((f) => String(f.id) === String(newFolderId));
      setCode(suggestListCode(folder, existingLists));
    }
  };

  // Auto-generate suggested list code on open or populate with initialData
  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setCode(initialData.code || initialData.shortTitle || '');
        setIsCodeAutoSuggested(false);
        setTitle(initialData.title || '');
        setFolderId(initialData.folderId ? String(initialData.folderId) : (defaultFolderId ? String(defaultFolderId) : ''));
        setSourceReference(initialData.sourceReference || '');
        setNote(initialData.note || '');

        if (Array.isArray(initialData.passages) && initialData.passages.length > 0) {
          setPassages(
            initialData.passages.map((p, idx) => ({
              id: p.id || `temp-${Date.now()}-${idx}`,
              title: p.title || `Bài đọc ${idx + 1}`,
              content: p.content || '',
              wordCount: p.wordCount || 0,
              isExpanded: idx === 0,
            }))
          );
          setShowPassages(true);
        } else if (initialData.passage) {
          setPassages([
            {
              id: `legacy-${Date.now()}`,
              title: 'Bài đọc 1',
              content: initialData.passage,
              wordCount: 0,
              isExpanded: true,
            },
          ]);
          setShowPassages(true);
        } else {
          setPassages([]);
          setShowPassages(false);
        }
      } else {
        // Gợi ý mã theo thư mục mặc định (VD: "AV5 - 01"), không có thư mục thì "LIST 01"
        const defaultFolder = existingFolders.find(
          (f) => String(f.id) === String(defaultFolderId)
        );
        setCode(suggestListCode(defaultFolder, existingLists));
        setIsCodeAutoSuggested(true);
        setTitle('');
        setFolderId(defaultFolderId ? String(defaultFolderId) : '');
        setSourceReference('');
        setNote('');
        setPassages([]);
        setShowPassages(false);
      }
      setErrorMessage('');
      setFolderSearch('');
      setIsFolderDropdownOpen(false);
      setIsSubmitting(false);
    }
  }, [isOpen, initialData, defaultFolderId]);

  const formRef = useRef(null);

  // Keyboard shortcut listener (ESC to close, Cmd/Ctrl+Enter to save)
  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen, code, title, sourceReference, note, passages]);

  // Kiểm tra trùng mã danh sách theo thời gian thực (không phân biệt hoa thường)
  const trimmedCode = (code || '').trim().toUpperCase();
  const isCodeDuplicate = Boolean(
    trimmedCode &&
      existingLists.some((list) => {
        if (initialData && String(list.id) === String(initialData.id)) {
          return false;
        }
        const otherCode = (list.code || list.shortTitle || '').trim().toUpperCase();
        return otherCode === trimmedCode;
      })
  );

  const handleTogglePassageSection = () => {
    if (!showPassages) {
      setShowPassages(true);
      if (passages.length === 0) {
        setPassages([
          {
            id: `temp-${Date.now()}`,
            title: 'Bài đọc 1',
            content: '',
            wordCount: 0,
            isExpanded: true,
          },
        ]);
      }
    } else {
      setShowPassages(false);
    }
  };

  const handleAddPassage = () => {
    setShowPassages(true);
    setPassages((prev) => [
      ...prev.map((p) => ({ ...p, isExpanded: false })),
      {
        id: `temp-${Date.now()}-${prev.length + 1}`,
        title: `Bài đọc ${prev.length + 1}`,
        content: '',
        wordCount: 0,
        isExpanded: true,
      },
    ]);
  };

  const handleRemovePassage = (indexToRemove) => {
    setPassages((prev) => {
      const updated = prev.filter((_, idx) => idx !== indexToRemove);
      if (updated.length > 0 && !updated.some((p) => p.isExpanded)) {
        updated[Math.max(0, indexToRemove - 1)].isExpanded = true;
      }
      return updated;
    });
  };

  const handleUpdatePassage = (index, field, value) => {
    setPassages((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, [field]: value } : p))
    );
  };

  const handleToggleExpandPassage = (index) => {
    setPassages((prev) =>
      prev.map((p, idx) => (idx === index ? { ...p, isExpanded: !p.isExpanded } : p))
    );
  };

  // Trạng thái kéo thả để sắp xếp bài đọc trong modal
  const [draggedModalPassageIndex, setDraggedModalPassageIndex] = useState(null);
  const [dragOverModalPassageIndex, setDragOverModalPassageIndex] = useState(null);

  const handleModalPassageDragStart = (e, index) => {
    setDraggedModalPassageIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleModalPassageDragOver = (e, index) => {
    e.preventDefault();
    if (draggedModalPassageIndex === null || draggedModalPassageIndex === index) return;
    e.dataTransfer.dropEffect = 'move';
    if (dragOverModalPassageIndex !== index) {
      setDragOverModalPassageIndex(index);
    }
  };

  const handleModalPassageDragLeave = (e, index) => {
    if (dragOverModalPassageIndex === index) {
      setDragOverModalPassageIndex(null);
    }
  };

  const handleModalPassageDrop = (e, targetIndex) => {
    e.preventDefault();
    setDragOverModalPassageIndex(null);
    if (draggedModalPassageIndex === null || draggedModalPassageIndex === targetIndex) {
      setDraggedModalPassageIndex(null);
      return;
    }
    setPassages((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(draggedModalPassageIndex, 1);
      updated.splice(targetIndex, 0, moved);
      return updated;
    });
    setDraggedModalPassageIndex(null);
  };

  const handleModalPassageDragEnd = () => {
    setDraggedModalPassageIndex(null);
    setDragOverModalPassageIndex(null);
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!code.trim()) {
      setErrorMessage('Vui lòng nhập mã danh sách (ví dụ: AV5 - 01, LIST 01).');
      return;
    }

    if (isCodeDuplicate) {
      setErrorMessage(`Mã danh sách "${code.trim()}" đã được sử dụng. Vui lòng chọn một mã khác!`);
      return;
    }

    if (!title.trim()) {
      setErrorMessage('Vui lòng nhập tiêu đề hoặc tên danh sách từ vựng.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const validPassages = passages
        .map((p, idx) => ({
          // ID bài đọc là ObjectId (chuỗi 24 ký tự hex); ID tạm phía client không gửi lên
          id: typeof p.id === 'string' && /^[a-f0-9]{24}$/i.test(p.id) ? p.id : null,
          title: (p.title || '').trim() || `Bài đọc ${idx + 1}`,
          content: p.content || '',
          wordCount: p.wordCount || 0,
          sortOrder: idx,
        }))
        .filter((p) => p.content.trim() || p.title.trim());

      const payload = {
        code: code.trim(),
        title: title.trim(),
        sourceReference: sourceReference.trim() || null,
        note: note.trim() || null,
        folderId: folderId ? String(folderId) : null,
        passages: validPassages,
        passage: validPassages[0]?.content || null,
      };

      await onSave(payload, initialData?.id);
      onClose();
    } catch (err) {
      console.error('Lỗi khi lưu danh sách bài đọc:', err);
      setErrorMessage(initialData ? 'Có lỗi xảy ra khi cập nhật danh sách từ vựng. Vui lòng thử lại.' : 'Có lỗi xảy ra khi tạo danh sách từ vựng. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
        <div /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */ className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200 max-sm:p-2">
      <div className="relative w-full max-w-[780px] bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_60px_-15px_rgba(15,23,42,0.3)] flex flex-col my-auto max-h-[92vh] max-sm:max-h-[calc(100dvh-1rem)] overflow-hidden border border-slate-200/90 ring-1 ring-black/5 animate-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 bg-white shrink-0 max-sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[24px] text-crimson-primary shrink-0">
              article
            </span>
            <h2 className="font-headline text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              {initialData ? 'Thiết lập danh sách từ vựng' : 'Tạo danh sách từ vựng mới'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              type="button"
              title="Đóng cửa sổ (ESC)"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Modal Body Form */}
        <form ref={formRef} onSubmit={handleSubmit} className="px-6 py-5 overflow-y-auto flex flex-col gap-4 bg-white custom-scrollbar max-sm:px-4">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-surface-crimson-subtle border border-border-crimson-tint text-xs font-medium text-crimson-dark flex items-center gap-2 animate-in fade-in duration-150">
              <span className="material-symbols-outlined text-[18px] text-crimson-primary">error</span>
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Thư mục */}
          <div className="flex flex-col gap-1.5" ref={folderDropdownRef}>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">
                Thư mục
              </label>
              {onOpenCreateFolder && (
                <button
                  type="button"
                  onClick={onOpenCreateFolder}
                  className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">add_circle</span>
                  <span>Tạo thư mục mới</span>
                </button>
              )}
            </div>

            {/* Custom Styled Dropdown Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsFolderDropdownOpen((prev) => !prev)}
                className={`w-full h-10 px-3.5 bg-white rounded-xl text-xs font-semibold flex items-center justify-between transition-all outline-none cursor-pointer border ${
                  isFolderDropdownOpen
                    ? 'border-crimson-primary ring-2 ring-crimson-primary/15 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 text-left">
                  {selectedFolder ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] text-slate-500 shrink-0">
                        folder_open
                      </span>
                      <span className="truncate text-slate-800 font-semibold text-xs">
                        {selectedFolder.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                        folder_off
                      </span>
                      <span className="text-slate-500 font-normal truncate">
                        Danh sách riêng lẻ (không thuộc thư mục)
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0 ml-2">
                  {folderId && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        changeFolder('');
                      }}
                      title="Bỏ chọn thư mục (chuyển thành danh sách riêng lẻ)"
                      className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary hover:bg-surface-crimson-subtle transition-colors cursor-pointer mr-0.5"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </span>
                  )}
                  <span
                    className={`material-symbols-outlined text-slate-400 text-[18px] transition-transform duration-200 shrink-0 ${
                      isFolderDropdownOpen ? 'rotate-180 text-crimson-primary' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </div>
              </button>

              {/* Dropdown Popover */}
              {isFolderDropdownOpen && (
                <div
                  className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-2xl shadow-2xl border border-slate-200/95 p-2 z-50 animate-in fade-in zoom-in-95 duration-150 flex flex-col gap-1.5 ring-1 ring-black/5"
                >
                  <div className="px-1.5 pt-0.5 pb-1 text-[11px] font-semibold text-slate-500 border-b border-slate-100 flex items-center justify-between">
                    <span>Chọn thư mục cha</span>
                    {onOpenCreateFolder && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsFolderDropdownOpen(false);
                          onOpenCreateFolder();
                        }}
                        className="text-[11px] font-bold text-crimson-primary hover:underline cursor-pointer"
                      >
                        + Tạo mới
                      </button>
                    )}
                  </div>

                  {/* Thanh tìm kiếm thư mục cha */}
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[16px] pointer-events-none">
                      search
                    </span>
                    <input
                      ref={folderSearchInputRef}
                      type="text"
                      value={folderSearch}
                      onChange={(e) => setFolderSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setIsFolderDropdownOpen(false);
                        }
                      }}
                      placeholder="Tìm tên hoặc mã thư mục..."
                      className="w-full h-9 pl-8 pr-8 bg-slate-50/70 focus:bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                    />
                    {folderSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setFolderSearch('');
                          folderSearchInputRef.current?.focus();
                        }}
                        aria-label="Xóa từ khóa tìm thư mục"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-52 overflow-y-auto custom-scrollbar flex flex-col gap-0.5 pr-0.5">
                    {/* Lựa chọn 1: Danh sách riêng lẻ */}
                    {showStandaloneOption && (
                      <button
                        type="button"
                        onClick={() => {
                          changeFolder('');
                          setIsFolderDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                          !folderId
                            ? 'bg-surface-crimson-subtle/80 text-crimson-primary font-bold'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                            folder_off
                          </span>
                          <span className="truncate">
                            Danh sách riêng lẻ (không thuộc thư mục)
                          </span>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            !folderId ? 'bg-crimson-primary text-white' : 'border border-slate-300'
                          }`}
                        >
                          {!folderId && (
                            <span className="material-symbols-outlined text-[11px] font-bold">check</span>
                          )}
                        </span>
                      </button>
                    )}

                    {/* Danh sách các thư mục hiện có */}
                    {filteredFolders.map((f) => {
                      const isSelected = String(f.id) === String(folderId);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            changeFolder(String(f.id));
                            setIsFolderDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-surface-crimson-subtle/80 text-crimson-primary font-bold'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="material-symbols-outlined text-[18px] text-slate-500 shrink-0">
                              folder_open
                            </span>
                            <span className="truncate font-semibold text-slate-800">
                              {f.name}
                            </span>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-crimson-primary text-white' : 'border border-slate-300'
                            }`}
                          >
                            {isSelected && (
                              <span className="material-symbols-outlined text-[11px] font-bold">check</span>
                            )}
                          </span>
                        </button>
                      );
                    })}

                    {!showStandaloneOption && filteredFolders.length === 0 && (
                      <div className="py-5 text-center text-xs text-slate-400">
                        Không tìm thấy thư mục phù hợp.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <span className="text-[11px] text-slate-500">
              Gom bài đọc này vào đề thi hoặc môn học tương ứng (vd: TOEIC Test 1, Anh văn 2...).
            </span>
          </div>

          {/* Code and Title Row */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            {/* List Code (e.g. LIST 01) */}
            <div className="sm:col-span-4 flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <span>Mã danh sách</span>
                  <span className="text-[11px] text-slate-400 font-normal">(viết tắt)</span>
                </div>
                {trimmedCode && (
                  isCodeDuplicate ? (
                    <span className="text-[11px] text-crimson-dark font-semibold flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[12px]">cancel</span>
                      Trùng mã
                    </span>
                  ) : (
                    <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[12px]">check_circle</span>
                      Hợp lệ
                    </span>
                  )
                )}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={code}
                  maxLength={30} // [INPUT] trùng giới hạn server
                  onChange={(e) => {
                    setCode(e.target.value);
                    setIsCodeAutoSuggested(false);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder={`vd: ${selectedFolder?.code ? `${selectedFolder.code.trim().toUpperCase()} - 01` : 'LIST 01'}`}
                  className={`w-full h-10 px-3.5 pr-8 bg-white rounded-xl text-sm font-semibold placeholder:font-normal placeholder:text-slate-400 transition-all outline-none ${
                    isCodeDuplicate
                      ? 'text-crimson-dark border border-crimson-primary bg-surface-crimson-subtle/50 focus:ring-2 focus:ring-crimson-primary/20'
                      : 'text-crimson-primary border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15'
                  }`}
                />
                {isCodeDuplicate && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 material-symbols-outlined text-crimson-primary text-[18px]">
                    error
                  </span>
                )}
              </div>
              {isCodeDuplicate ? (
                <span className="text-[11px] text-crimson-dark font-medium flex items-center gap-1 animate-in fade-in duration-150 whitespace-nowrap">
                  <span className="material-symbols-outlined text-[13px]">warning</span>
                  Mã đã được sử dụng
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Hiển thị ngắn gọn trên thanh sidebar
                </span>
              )}
            </div>

            {/* List Title */}
            <div className="sm:col-span-8 flex flex-col gap-1.5">
              <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>
                  Tiêu đề danh sách từ vựng <span className="text-crimson-primary">*</span>
                </span>
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                maxLength={200} // [INPUT] trùng giới hạn server
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Cambridge 18 - Test 1, The Economist, Podcast, TED Talks..."
                className="w-full h-10 px-3.5 bg-white rounded-xl text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
              />
              <span className="text-[11px] text-slate-500">
                Tên đầy đủ của bài đọc, bài nghe, tin tức hoặc chủ đề từ vựng
              </span>
            </div>
          </div>

          {/* Source Reference */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span>Nguồn tài liệu</span>
              <span className="text-[11px] text-slate-400 font-normal">Không bắt buộc</span>
            </label>
            <div className="relative">
              <input
                type="text"
                value={sourceReference}
                maxLength={300} // [INPUT] trùng giới hạn server
                onChange={(e) => setSourceReference(e.target.value)}
                placeholder="vd: Cambridge IELTS 18, The Economist, BBC News, TED Talks..."
                className="w-full h-10 px-3.5 bg-white rounded-xl text-xs text-slate-900 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
              />
            </div>
          </div>

          {/* General Notes */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
              <span>Ghi chú danh sách / mục tiêu</span>
              <span className="text-[11px] text-slate-400 font-normal">Không bắt buộc</span>
            </label>
            <textarea
              rows={2}
              value={note}
              maxLength={5000} // [INPUT] trùng giới hạn server
              onChange={(e) => setNote(e.target.value)}
              placeholder="vd: Tập trung vào từ vựng học thuật Band 7.5+, lưu ý các từ đồng nghĩa hay xuất hiện trong câu hỏi Matching Headings..."
              className="w-full px-3.5 py-2.5 bg-white rounded-xl text-xs text-slate-900 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none resize-none leading-relaxed"
            />
          </div>

          {/* Reading Passages Section with TipTap (Hỗ trợ nhiều bài đọc) */}
          <div className="pt-1 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handleTogglePassageSection}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-crimson-primary hover:text-crimson-dark transition-colors self-start cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPassages ? 'expand_less' : 'add_circle'}
                </span>
                <span>
                  {showPassages
                    ? `Thu gọn danh sách bài đọc (${passages.length} bài)`
                    : 'Thêm nội dung bài đọc / transcript nghe / trích đoạn'}
                </span>
              </button>

              {showPassages && (
                <button
                  type="button"
                  onClick={handleAddPassage}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-crimson-primary hover:bg-surface-crimson-subtle border border-crimson-primary/20 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">add</span>
                  <span>Thêm bài đọc tiếp theo</span>
                </button>
              )}
            </div>

            {showPassages && (
              <div className="flex flex-col gap-3 animate-in fade-in duration-200">
                {passages.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-white text-center flex flex-col items-center gap-2">
                    <span className="material-symbols-outlined text-slate-400 text-[28px]">menu_book</span>
                    <p className="text-xs text-slate-500">Chưa có bài đọc nào được thêm vào danh mục này.</p>
                    <button
                      type="button"
                      onClick={handleAddPassage}
                      className="px-3 py-1.5 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark transition-colors inline-flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      Thêm bài đọc đầu tiên
                    </button>
                  </div>
                ) : (
                  passages.map((p, idx) => (
                    <div
                      key={p.id || idx}
                      draggable={passages.length > 1}
                      onDragStart={(e) => handleModalPassageDragStart(e, idx)}
                      onDragOver={(e) => handleModalPassageDragOver(e, idx)}
                      onDragLeave={(e) => handleModalPassageDragLeave(e, idx)}
                      onDrop={(e) => handleModalPassageDrop(e, idx)}
                      onDragEnd={handleModalPassageDragEnd}
                      className={`rounded-xl border transition-colors overflow-hidden ${
                        draggedModalPassageIndex === idx
                          ? 'opacity-40 border-dashed border-slate-300'
                          : dragOverModalPassageIndex === idx
                          ? 'bg-slate-50 border-slate-300'
                          : 'border-slate-200 bg-white shadow-2xs'
                      }`}
                    >
                      {/* Card Header bài đọc */}
                      <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-crimson-primary/10 text-crimson-primary flex items-center justify-center text-[11px] font-bold shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={p.title}
                            maxLength={200} // [INPUT] trùng giới hạn server
                            onChange={(e) => handleUpdatePassage(idx, 'title', e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Tab') {
                                e.preventDefault();
                                const cardEl = e.currentTarget.closest('.rounded-xl');
                                const editorEl = cardEl?.querySelector('.tiptap-content .ProseMirror');
                                editorEl?.focus();
                              }
                            }}
                            placeholder={`VD: Passage ${idx + 1}: The History of Coffee`}
                            className="font-bold text-xs text-slate-800 bg-white/60 hover:bg-white focus:bg-white px-2 py-1 rounded-md border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all outline-none flex-1 min-w-0"
                          />
                          <span className="text-[10.5px] font-semibold text-slate-400 shrink-0">
                            ({p.wordCount || 0} từ)
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {/* Toggle Expand */}
                          <button
                            type="button"
                            onClick={() => handleToggleExpandPassage(idx)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                            title={p.isExpanded ? 'Thu gọn bài đọc' : 'Mở rộng soạn thảo bài đọc'}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {p.isExpanded ? 'expand_less' : 'expand_more'}
                            </span>
                          </button>

                          {/* Delete Passage */}
                          <button
                            type="button"
                            onClick={() => handleRemovePassage(idx)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Xóa bài đọc này"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>

                      {/* Card Body: TipTap Rich Text Editor */}
                      {p.isExpanded && (
                        <div className="p-3 bg-white">
                          <TipTapEditor
                            content={p.content}
                            onChange={(html, wc) => {
                              handleUpdatePassage(idx, 'content', html);
                              handleUpdatePassage(idx, 'wordCount', wc);
                            }}
                            placeholder="Dán hoặc soạn thảo nội dung bài đọc, transcript nghe... Hỗ trợ in đậm, in nghiêng, highlight từ vựng quan trọng."
                            minHeight="160px"
                          />
                        </div>
                      )}
                    </div>
                  ))
                )}

                <span className="text-[10px] text-text-muted">
                  Mỗi danh mục từ vựng có thể lưu nhiều bài đọc (ví dụ: Cambridge Reading gồm Passage 1, 2, 3). Các bài đọc này sẽ được hiển thị dạng thẻ/tab để đối chiếu ngữ cảnh lúc học.
                </span>
              </div>
            )}
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 max-sm:px-4">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 select-none">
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
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !title.trim() || !code.trim() || isCodeDuplicate}
              className="h-10 px-5 rounded-xl inline-flex items-center gap-1.5 bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold transition-colors shadow-sm cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">{initialData ? 'check' : 'add'}</span>
                  <span>{initialData ? 'Lưu thay đổi' : 'Tạo danh sách mới'}</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
