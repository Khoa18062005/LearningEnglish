import { useState, useEffect, useMemo, useRef } from 'react';
import { submitFormSoon } from '../../../utils/submitShortcut';

// Tự động tạo mã thư mục viết tắt từ tên (vd: "Anh Văn 2" -> "AV2", "Cambridge 18" -> "C18")
function generateFolderCode(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  const ascii = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase();
  const segments = ascii.match(/[A-Z]+|[0-9]+/g);
  if (!segments || segments.length === 0) return '';
  if (segments.length === 1) {
    return segments[0].slice(0, 8);
  }
  return segments
    .map((seg) => (/^[0-9]+$/.test(seg) ? seg : seg[0]))
    .join('')
    .slice(0, 8);
}

export default function AddNoteFolderModal({
  isOpen,
  onClose,
  onSave,
  existingFolders = [],
  initialData = null,
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const formRef = useRef(null);
  const nameInputRef = useRef(null);
  const codeInputRef = useRef(null);
  const isEditing = Boolean(initialData);
  const isMac = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || ''),
    []
  );

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setCode(initialData.code || '');
        setName(initialData.name || '');
        setDescription(initialData.description || '');
        setIsCodeManuallyEdited(Boolean(initialData.code));
      } else {
        setCode('');
        setName('');
        setDescription('');
        setIsCodeManuallyEdited(false);
      }
      setIsSubmitting(false);
      setErrorMessage('');
    }
  }, [isOpen, initialData]);

  // Phím tắt ESC để đóng, Ctrl/Cmd + Enter để lưu nhanh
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
  }, [isOpen, onClose]);

  const trimmedName = (name || '').trim().toLowerCase();
  const isNameDuplicate = Boolean(
    trimmedName &&
      existingFolders.some((f) => {
        if (initialData && String(f.id) === String(initialData.id)) {
          return false;
        }
        return (f.name || '').trim().toLowerCase() === trimmedName;
      })
  );

  const trimmedCode = (code || '').trim().toUpperCase().replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const isCodeDuplicate = Boolean(
    trimmedCode &&
      existingFolders.some((f) => {
        if (initialData && String(f.id) === String(initialData.id)) {
          return false;
        }
        return (f.code || '').trim().toUpperCase() === trimmedCode;
      })
  );

  const handleCodeChange = (e) => {
    // Chỉ chấp nhận chữ và số, không khoảng trắng, tối đa 8 ký tự
    const sanitized = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
    setCode(sanitized);
    setIsCodeManuallyEdited(true);
    if (errorMessage) setErrorMessage('');
  };

  const handleNameChange = (e) => {
    const nextName = e.target.value.slice(0, 80);
    setName(nextName);
    if (!isCodeManuallyEdited) {
      setCode(generateFolderCode(nextName));
    }
    if (errorMessage) setErrorMessage('');
  };

  const handleCodeKeyDown = (e) => {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMessage('Vui lòng nhập tên thư mục trước khi lưu.');
      return;
    }

    if (isNameDuplicate) {
      setErrorMessage(`Thư mục "${cleanName}" đã tồn tại. Vui lòng chọn tên khác.`);
      return;
    }

    if (isCodeDuplicate) {
      setErrorMessage(`Mã thư mục "${trimmedCode}" đã tồn tại. Vui lòng chọn mã khác.`);
      return;
    }

    setErrorMessage('');

    try {
      setIsSubmitting(true);
      await onSave({
        id: initialData?.id,
        code: trimmedCode || null,
        name: cleanName,
        description: description.trim() || null,
      });
      onClose();
    } catch (err) {
      setErrorMessage(
        err.response?.data?.message || err.message || 'Không thể lưu thư mục. Vui lòng thử lại.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSubmitDisabled = isSubmitting || isNameDuplicate || isCodeDuplicate;

  return (
    <div
      /* [MOBILE] modal: lề nhỏ hơn và chiều cao theo màn hình thật (dvh) trên điện thoại */
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-sm overflow-y-auto max-sm:p-2"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-folder-modal-title"
    >
      <div className="relative w-full max-w-[600px] bg-white rounded-2xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] flex flex-col my-auto max-h-[92vh] max-sm:max-h-[calc(100dvh-1rem)] overflow-hidden border border-slate-200/90">
        {/* Header tối giản đồng bộ với AddReadingListModal */}
        <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-slate-100 bg-white shrink-0 max-sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-outlined text-[24px] text-crimson-primary shrink-0">
              folder_open
            </span>
            <h2
              id="note-folder-modal-title"
              className="font-headline text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate"
            >
              {isEditing ? 'Chỉnh sửa thư mục' : 'Tạo thư mục mới'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              type="button"
              aria-label="Đóng cửa sổ"
              title="Đóng cửa sổ (ESC)"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Form Body + Pinned Footer */}
        <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="px-6 py-5 overflow-y-auto custom-scrollbar flex flex-col gap-5 bg-white max-sm:px-4">
            {errorMessage && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-surface-crimson-subtle border border-border-crimson-tint text-xs font-medium text-crimson-dark flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px] text-crimson-primary shrink-0">
                  error
                </span>
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Tên thư mục & Mã thư mục (Tên bên trái, Mã tự sinh viết tắt bên phải) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {/* Tên thư mục */}
              <div className="sm:col-span-7 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="folder-name-input"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1"
                  >
                    <span>
                      Tên thư mục <span className="text-crimson-primary">*</span>
                    </span>
                  </label>
                  <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
                    {name.length}/80
                  </span>
                </div>

                <div className="relative">
                  <input
                    ref={nameInputRef}
                    id="folder-name-input"
                    type="text"
                    value={name}
                    maxLength={80}
                    autoComplete="off"
                    onChange={handleNameChange}
                    placeholder="vd: Anh văn 2, Cambridge 18, ETS TOEIC 2024"
                    className={`w-full h-10 pl-3.5 bg-white rounded-xl text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border transition-all outline-none ${
                      name ? (isNameDuplicate ? 'pr-14' : 'pr-9') : 'pr-3.5'
                    } ${
                      isNameDuplicate
                        ? 'border-crimson-primary bg-surface-crimson-subtle/50 focus:ring-2 focus:ring-crimson-primary/20'
                        : 'border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15'
                    }`}
                    autoFocus={!isEditing}
                  />
                  {(name || isNameDuplicate) && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                      {isNameDuplicate && (
                        <span className="material-symbols-outlined text-crimson-primary text-[18px] pointer-events-none">
                          error
                        </span>
                      )}
                      {name && (
                        <button
                          type="button"
                          onClick={() => {
                            setName('');
                            if (!isCodeManuallyEdited) setCode('');
                            if (errorMessage) setErrorMessage('');
                            nameInputRef.current?.focus();
                          }}
                          className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                          aria-label="Xóa tên thư mục"
                          title="Xóa tên thư mục"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isNameDuplicate && (
                  <span className="text-[11px] text-crimson-dark font-medium">
                    Tên thư mục đã tồn tại.
                  </span>
                )}
              </div>

              {/* Mã thư mục */}
              <div className="sm:col-span-5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="folder-code-input"
                    className="text-xs font-bold text-slate-800 flex items-center gap-1"
                  >
                    <span>Mã thư mục</span>
                  </label>
                  <span className="text-[11px] font-normal text-slate-400 tabular-nums shrink-0">
                    {code.length}/8
                  </span>
                </div>

                <div className="relative">
                  <input
                    ref={codeInputRef}
                    id="folder-code-input"
                    type="text"
                    value={code}
                    autoComplete="off"
                    onChange={handleCodeChange}
                    onKeyDown={handleCodeKeyDown}
                    placeholder="vd: AV2"
                    maxLength={8}
                    className={`w-full h-10 pl-3.5 bg-white rounded-xl text-sm font-semibold tracking-wide placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 border transition-all outline-none uppercase ${
                      code ? (isCodeDuplicate ? 'pr-14' : 'pr-9') : 'pr-3.5'
                    } ${
                      isCodeDuplicate
                        ? 'text-crimson-dark border-crimson-primary bg-surface-crimson-subtle/50 focus:ring-2 focus:ring-crimson-primary/20'
                        : 'text-slate-900 border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15'
                    }`}
                  />
                  {(code || isCodeDuplicate) && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                      {isCodeDuplicate && (
                        <span className="material-symbols-outlined text-crimson-primary text-[18px] pointer-events-none">
                          error
                        </span>
                      )}
                      {code && (
                        <button
                          type="button"
                          onClick={() => {
                            setCode('');
                            setIsCodeManuallyEdited(true);
                            if (errorMessage) setErrorMessage('');
                            codeInputRef.current?.focus();
                          }}
                          className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                          aria-label="Xóa mã thư mục"
                          title="Xóa mã thư mục"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isCodeDuplicate && (
                  <span className="text-[11px] text-crimson-dark font-medium">
                    Mã thư mục đã tồn tại.
                  </span>
                )}
              </div>
            </div>

            {/* Ghi chú thư mục */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="folder-desc-input"
                className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2"
              >
                <span>Ghi chú thư mục</span>
                <span className="text-[11px] font-normal text-slate-400">Không bắt buộc</span>
              </label>
              <textarea
                id="folder-desc-input"
                rows={3}
                value={description}
                maxLength={500} // [INPUT] trùng giới hạn server
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú ngắn về mục tiêu học hoặc phạm vi bài đọc của thư mục này..."
                className="w-full px-3.5 py-2.5 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Footer cố định đồng bộ với CategoryModal & AddVocabModal */}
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
                type="submit"
                disabled={isSubmitDisabled}
                className="h-10 px-5 rounded-xl text-xs font-bold text-white bg-crimson-primary hover:bg-crimson-dark shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined text-[16px] animate-spin">
                      progress_activity
                    </span>
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">
                      {isEditing ? 'check' : 'add'}
                    </span>
                    <span>{isEditing ? 'Lưu thay đổi' : 'Tạo thư mục'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
