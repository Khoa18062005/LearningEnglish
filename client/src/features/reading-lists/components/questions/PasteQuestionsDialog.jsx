// [READING] Dán nhanh: dán văn bản đề, server tách thành nhóm câu hỏi — zdocument/reading.md mục 8
import React from 'react';
import { createPortal } from 'react-dom';
import { noteListApi } from '../../../../api/noteListApi';
import { QUESTION_TYPE_LABELS } from '../../utils/readingGrader';

const SAMPLES = {
  MULTIPLE_CHOICE: '147. What is the purpose of the e-mail?\n(A) To confirm a reservation\n(B) To request a payment\n(C) To announce a change\n(D) To apply for a job',
  GAP_FILL: 'Complete the sentences below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.\n1. The museum was built in ______.\n2. Visitors must leave their bags at the ______.',
  MATCHING: 'List of Headings\ni. The early history\nii. A surprising discovery\niii. Plans for the future\n14. Paragraph A\n15. Paragraph B',
  TRUE_FALSE_NOT_GIVEN: '1. The company was founded in 1990.\n2. Most employees work from home.',
};

export default function PasteQuestionsDialog({ type, listId, passageId, onClose, onParsed }) {
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const handleParse = async () => {
    if (!text.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await noteListApi.parseQuestions(listId, passageId, type, text);
      onParsed(res.group, res.suggestedStartNumber);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Không tách được câu hỏi từ văn bản này.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[80] bg-slate-900/50 flex items-center justify-center p-4 max-sm:p-0"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl max-sm:rounded-none max-sm:h-full shadow-xl border border-slate-200 flex flex-col max-h-[90vh] max-sm:max-h-none">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-headline font-bold text-sm text-text-high-contrast">Dán nhanh câu hỏi</h3>
            <p className="text-[11px] text-text-muted">Dạng: {QUESTION_TYPE_LABELS[type]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 max-sm:w-10 max-sm:h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 cursor-pointer"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="p-5 max-sm:p-4 space-y-2 flex-1 min-h-0 overflow-y-auto">
          <p className="text-xs text-slate-600 leading-relaxed">
            Dán phần câu hỏi của đề, mỗi câu bắt đầu bằng số thứ tự: 1. / 1) / 1/ / (1) / Câu 1: hoặc chỉ số 1 đứng riêng một dòng như đề chép từ trang web. Hệ thống chỉ tách câu và lựa chọn,{' '}
            <span className="font-semibold">không đoán đáp án đúng</span>; bạn chọn đáp án sau khi tách. Nội dung nhóm hiện tại sẽ được thay thế.
          </p>
          <textarea
            autoFocus
            rows={12}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={SAMPLES[type]}
            maxLength={30000}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono leading-relaxed focus:outline-none focus:border-crimson-primary max-sm:text-base"
          />
          {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 max-sm:min-h-11 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleParse}
            disabled={!text.trim() || loading}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 max-sm:min-h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
          >
            {loading && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
            Tách câu hỏi
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
