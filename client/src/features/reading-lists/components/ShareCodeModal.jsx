// [READING] Mã chia sẻ bài đọc — phía chủ bài (zdocument/reading.md mục 14.9)
import React from 'react';
import { createPortal } from 'react-dom';
import { readingShareApi } from '../../../api/readingShareApi';

const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

export default function ShareCodeModal({ listId, passage, onClose, showNotification }) {
  const [shareCode, setShareCode] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    readingShareApi
      .getShareCode(listId, passage.id)
      .then((res) => !cancelled && setShareCode(res))
      .catch((err) => !cancelled && setError(errorMessage(err, 'Không tải được mã chia sẻ.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [listId, passage.id]);

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Hộp xác nhận đang mở thì để hộp đó đóng trước
      if (document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 1) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = async (action, fallback) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () =>
    run(async () => setShareCode(await readingShareApi.createShareCode(listId, passage.id)), 'Không tạo được mã chia sẻ.');

  const confirm = (title, confirmText, onConfirm) => {
    const message = (
      <div className="text-center space-y-1">
        <p className="text-slate-600">Mã cũ sẽ không dùng được nữa.</p>
        <p className="text-xs text-slate-500">Những người đã nhận bài vẫn giữ bản của họ.</p>
      </div>
    );
    if (showNotification) {
      showNotification({ title, message, type: 'danger', confirmText, cancelText: 'Hủy', onConfirm });
    } else if (window.confirm(`${title}? Mã cũ sẽ không dùng được nữa.`)) {
      onConfirm();
    }
  };

  const handleRegenerate = () =>
    confirm('Tạo mã mới', 'Tạo mã mới', () =>
      run(async () => setShareCode(await readingShareApi.regenerateShareCode(listId, passage.id)), 'Không tạo được mã mới.')
    );

  const handleRevoke = () =>
    confirm('Thu hồi mã', 'Thu hồi mã', () =>
      run(async () => {
        await readingShareApi.revokeShareCode(listId, passage.id);
        setShareCode(null);
      }, 'Không thu hồi được mã.')
    );

  const handleCopy = async () => {
    if (!shareCode?.code) return;
    try {
      await navigator.clipboard.writeText(shareCode.code);
    } catch {
      // Trình duyệt chặn clipboard (http trên điện thoại): chọn sẵn chữ để người dùng tự sao chép
      const el = document.getElementById('reading-share-code-text');
      if (el) window.getSelection()?.selectAllChildren(el);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-code-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 max-sm:p-2 bg-slate-950/45"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-[540px] bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="share-code-title" className="font-headline font-bold text-base text-text-high-contrast">
              Chia sẻ bài đọc
            </h3>
            <p className="text-xs text-slate-500 truncate">{passage.title || 'Bài đọc'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 max-sm:w-10 max-sm:h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="flex justify-center py-6">
              <span className="w-6 h-6 border-2 border-slate-200 border-t-crimson-primary rounded-full animate-spin" />
            </div>
          ) : shareCode ? (
            <>
              <div className="rounded-xl border border-slate-200 px-4 py-4 text-center">
                <p
                  id="reading-share-code-text"
                  className="font-mono font-bold text-xl max-sm:text-lg tracking-wider text-text-high-contrast select-all break-all"
                >
                  {shareCode.code}
                </p>
                <p className="text-xs text-slate-500 mt-1.5">Đã có {shareCode.redeemCount || 0} lượt nhập</p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="w-full inline-flex items-center justify-center gap-1.5 h-10 max-sm:h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-sm font-bold shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">{copied ? 'check' : 'content_copy'}</span>
                {copied ? 'Đã sao chép' : 'Sao chép mã'}
              </button>
              <p className="text-[11.5px] text-slate-600 leading-relaxed sm:whitespace-nowrap">
                Người nhận mã sẽ có một bản sao bài đọc và bộ câu hỏi, không kèm từ vựng và highlight của bạn.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={busy}
                  className="px-3 py-1.5 max-sm:min-h-11 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-crimson-primary hover:text-white hover:border-crimson-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  Tạo mã mới
                </button>
                <button
                  type="button"
                  onClick={handleRevoke}
                  disabled={busy}
                  className="px-3 py-1.5 max-sm:min-h-11 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-crimson-primary hover:text-white hover:border-crimson-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  Thu hồi mã
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700 leading-relaxed">
                Người nhận mã sẽ có một bản sao bài đọc và bộ câu hỏi, không kèm từ vựng và highlight của bạn. Sau khi nhận, bản sao thuộc về người nhận.
              </p>
              <p className="text-xs text-slate-500">Chỉ chia sẻ nội dung bạn có quyền chia sẻ.</p>
              <button
                type="button"
                onClick={handleCreate}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 h-10 max-sm:h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-sm font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {busy && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                Tạo mã
              </button>
            </>
          )}
          {error && <p className="text-xs font-semibold text-red-700 text-center">{error}</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}
