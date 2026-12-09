// [READING] Nhập mã & xem trước toàn bộ thông tin bài đọc được chia sẻ (phía người nhận)
import React from 'react';
import { createPortal } from 'react-dom';
import { readingShareApi } from '../../../api/readingShareApi';
import { extractShareCode, formatShareCode, formatShareCodeInput } from '../../../utils/shareCode';
import SearchableSelect from '../../../components/SearchableSelect';
import {
  QUESTION_TYPE_LABELS,
  TFNG_VALUES,
  tfngLabel,
  computeNumbering,
  numberLabel,
} from '../utils/readingGrader';
import {
  extractPassageImages,
  isImageOnlyPassage,
} from '../utils/passageImages';
import PassageTaxonomyFields from './PassageTaxonomyFields';
import {
  collectUserExamCategories,
  collectUserTopics,
  isStandaloneReadingVault,
  normalizeExamCategory,
  normalizeTopics,
} from '../utils/passageTaxonomy';

const MAX_PASSAGES_PER_LIST = 50;
const STANDALONE_FOLDER_CODE = '__STANDALONE__';
const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

const getInitials = (name) => {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/**
 * Hiển thị bộ câu hỏi ở chế độ CHỈ ĐỌC (chặn chọn/copy, không có nút tương tác)
 */
function ReadOnlyQuestionsPreview({ questionGroups = [], questionStartNumber = 1 }) {
  const numbering = React.useMemo(
    () => computeNumbering({ questionGroups, questionStartNumber }),
    [questionGroups, questionStartNumber]
  );

  return (
    <div className="space-y-3.5">
      {questionGroups.map((group, gIdx) => {
        const questions = Array.isArray(group?.questions) ? group.questions : [];
        const groupRange = numbering?.byGroup?.[group.id];
        const rangeLabel =
          groupRange && groupRange.to >= groupRange.from
            ? groupRange.from === groupRange.to
              ? `Question ${groupRange.from}`
              : `Questions ${numberLabel(groupRange, true)}`
            : group.title || `Nhóm ${gIdx + 1}`;

        const isTfng = group.type === 'TRUE_FALSE_NOT_GIVEN';
        const isMcq = group.type === 'MULTIPLE_CHOICE';
        const isFill = group.type === 'GAP_FILL';
        const sharedOpts = Array.isArray(group.sharedOptions) ? group.sharedOptions : [];

        return (
          <div key={group.id || gIdx} className="space-y-2.5">
            {/* Header nhóm câu hỏi */}
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-1 h-4 rounded-full bg-crimson-primary shrink-0" />
                <p className="font-headline font-bold text-xs text-slate-900">
                  {group.title || rangeLabel}
                </p>
              </div>
              {group.instruction && (
                <p className="text-[11.5px] text-slate-500 leading-relaxed whitespace-pre-line">
                  {group.instruction}
                </p>
              )}
              {sharedOpts.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                  {group.optionsTitle && (
                    <p className="text-[11px] font-bold text-slate-700">{group.optionsTitle}</p>
                  )}
                  <div className="grid grid-cols-1 gap-1">
                    {sharedOpts.map((opt, oIdx) => (
                      <div key={opt.key || oIdx} className="text-[11.5px] text-slate-700 flex items-baseline gap-1.5">
                        <span className="font-bold text-slate-900 shrink-0">{opt.key}.</span>
                        <span>{opt.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {isFill && group.content && (
                <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {group.content}
                </div>
              )}
            </div>

            {/* Từng câu hỏi trong nhóm */}
            {questions.map((q, qIdx) => {
              const numRange = numbering?.byQuestion?.[q.id];
              const badgeText = q.example ? 'VD' : numRange ? numberLabel(numRange) : String(qIdx + 1);
              const opts = Array.isArray(q.options) ? q.options : [];

              return (
                <div
                  key={q.id || qIdx}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="min-w-[24px] h-6 px-1.5 rounded-md bg-slate-900 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                      {badgeText}
                    </span>
                    <p className="text-xs font-medium text-slate-800 leading-relaxed flex-1">
                      {q.prompt || (isFill ? 'Điền vào chỗ trống tương ứng' : '')}
                    </p>
                  </div>

                  {isTfng && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {TFNG_VALUES.map((val) => (
                        <div
                          key={val}
                          className="py-1.5 px-2 rounded-lg border border-slate-200 text-center text-[10.5px] font-bold text-slate-600 bg-slate-50/70"
                        >
                          {tfngLabel(val, group.variant)}
                        </div>
                      ))}
                    </div>
                  )}

                  {isMcq && opts.length > 0 && (
                    <div className="space-y-1.5">
                      {opts.map((opt, oIdx) => (
                        <div
                          key={opt.key || oIdx}
                          className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-700"
                        >
                          <span className="w-5 h-5 rounded-full border border-slate-300 bg-white text-[10.5px] font-bold text-slate-700 inline-flex items-center justify-center shrink-0">
                            {opt.key}
                          </span>
                          <span className="leading-snug pt-0.5">{opt.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export default function RedeemShareCodeModal({
  existingLists = [],
  noteFolders = [],
  defaultTargetListId = null,
  onClose,
  onRedeemed,
  onCreateFolder,
  onEnsureStandaloneVault,
}) {
  const [step, setStep] = React.useState('code'); // code -> preview
  const [input, setInput] = React.useState('');
  const [inputError, setInputError] = React.useState('');
  const [preview, setPreview] = React.useState(null);
  const [code, setCode] = React.useState(null);
  const [avatarFailed, setAvatarFailed] = React.useState(false);

  // Chế độ lưu: 'standalone' (Kho bài đọc riêng lẻ — cấu hình lại sau) | 'vocab-list' (Gắn vào danh sách từ vựng)
  const [saveTargetMode, setSaveTargetMode] = React.useState('vocab-list');

  // Trình tự lưu: 1. Chọn thư mục (hoặc Danh sách riêng lẻ / tạo thư mục mới) -> 2. Chọn hoặc tạo danh sách từ vựng
  const [selectedFolderCode, setSelectedFolderCode] = React.useState(STANDALONE_FOLDER_CODE);
  const [isAddingFolder, setIsAddingFolder] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState('');
  const [creatingFolder, setCreatingFolder] = React.useState(false);
  const [folderError, setFolderError] = React.useState('');

  const [listMode, setListMode] = React.useState('existing'); // 'existing' | 'new'
  const [targetListId, setTargetListId] = React.useState('');
  const [newTitle, setNewTitle] = React.useState('');
  const newTitleInputRef = React.useRef(null);

  // Phạm trù & Chủ đề khi kéo bài đọc về
  const [redeemExamCategory, setRedeemExamCategory] = React.useState('');
  const [redeemTopics, setRedeemTopics] = React.useState([]);

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const userExamOptions = React.useMemo(
    () => collectUserExamCategories(existingLists),
    [existingLists]
  );
  const userTopicSuggestions = React.useMemo(
    () => collectUserTopics(existingLists),
    [existingLists]
  );

  React.useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && !creatingFolder && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy, creatingFolder]);

  // Danh sách tùy chọn thư mục (luôn có mục "Danh sách riêng lẻ (Không thuộc thư mục)" ở đầu)
  const folderOptions = React.useMemo(
    () => [
      { code: STANDALONE_FOLDER_CODE, name: 'Danh sách riêng lẻ (Không thuộc thư mục)' },
      ...noteFolders
        .filter((f) => f?.id)
        .map((f) => ({ code: String(f.id), name: f.name || f.code || 'Thư mục' })),
    ],
    [noteFolders]
  );

  // Lọc danh sách từ vựng thuộc thư mục đang chọn (chỉ lấy danh sách còn < 50 bài đọc)
  const filteredListOptions = React.useMemo(() => {
    const isStandalone = selectedFolderCode === STANDALONE_FOLDER_CODE || !selectedFolderCode;
    return existingLists
      .filter((l) => {
        if (!l?.id) return false;
        if ((l.passages?.length || 0) >= MAX_PASSAGES_PER_LIST) return false;
        if (isStandalone) return !l.folderId;
        return String(l.folderId) === String(selectedFolderCode);
      })
      .map((l) => ({
        code: String(l.id),
        name: `${l.code || l.shortTitle || ''} ${l.title || ''}`.trim(),
      }));
  }, [existingLists, selectedFolderCode]);

  // Tự động đồng bộ chế độ chọn danh sách khi đổi thư mục
  React.useEffect(() => {
    if (filteredListOptions.length === 0) {
      setListMode('new');
      setTargetListId('');
    } else {
      const stillValid = filteredListOptions.some((opt) => opt.code === targetListId);
      if (!stillValid) {
        // Nếu thư mục vừa chọn chỉ có 1 danh sách thì tự động chọn sẵn luôn cho tiện
        setTargetListId(filteredListOptions.length === 1 ? filteredListOptions[0].code : '');
        setListMode('existing');
      }
    }
  }, [filteredListOptions, targetListId]);

  const handleInput = (value) => {
    setInputError('');
    setError('');
    const found = value.length > 18 ? extractShareCode(value) : null;
    setInput(found ? formatShareCode(found) : formatShareCodeInput(value));
  };

  const handlePreview = async (e) => {
    e?.preventDefault();
    if (busy) return;
    const normalized = extractShareCode(input);
    if (!normalized) {
      setInputError('Mã có dạng LXR-XXXX-XXXX-XXXX (12 ký tự sau LXR).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await readingShareApi.previewSharedPassage(normalized);
      setCode(normalized);
      setPreview(res);
      setAvatarFailed(false);
      setNewTitle(res?.title || '');
      setRedeemExamCategory(res?.examCategory || '');
      setRedeemTopics(Array.isArray(res?.topics) ? res.topics : []);
      // Chọn mặc định: nếu mở từ một danh sách cụ thể (và chưa đầy 50 bài) thì chọn sẵn thư mục + danh sách đó
      const preferredList = defaultTargetListId
        ? existingLists.find(
            (l) =>
              l?.id &&
              !isStandaloneReadingVault(l) &&
              String(l.id) === String(defaultTargetListId) &&
              (l.passages?.length || 0) < MAX_PASSAGES_PER_LIST
          )
        : null;

      if (preferredList) {
        setSaveTargetMode('vocab-list');
        setSelectedFolderCode(
          preferredList.folderId ? String(preferredList.folderId) : STANDALONE_FOLDER_CODE
        );
        setListMode('existing');
        setTargetListId(String(preferredList.id));
      } else {
        // Nếu mở chung (không gắn sẵn danh sách đích) và có hỗ trợ kho bài đọc riêng lẻ -> mặc định lưu riêng lẻ cho gọn, người dùng vẫn chuyển sang gắn danh sách từ vựng 1 click
        setSaveTargetMode(onEnsureStandaloneVault ? 'standalone' : 'vocab-list');
        const hasStandaloneLists = existingLists.some(
          (l) =>
            l?.id &&
            !isStandaloneReadingVault(l) &&
            !l.folderId &&
            (l.passages?.length || 0) < MAX_PASSAGES_PER_LIST
        );
        setSelectedFolderCode(STANDALONE_FOLDER_CODE);
        setListMode(hasStandaloneLists ? 'existing' : 'new');
        setTargetListId('');
      }
      setStep('preview');
    } catch (err) {
      setError(errorMessage(err, 'Mã không hợp lệ hoặc đã bị thu hồi.'));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCreateFolder = async (e) => {
    e?.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setFolderError('Vui lòng nhập tên thư mục.');
      return;
    }
    if (!onCreateFolder || creatingFolder) return;
    setCreatingFolder(true);
    setFolderError('');
    try {
      const created = await onCreateFolder({ name: trimmed });
      if (created?.id) {
        setSelectedFolderCode(String(created.id));
        setListMode('new');
        setTargetListId('');
      }
      setNewFolderName('');
      setIsAddingFolder(false);
    } catch (err) {
      setFolderError(errorMessage(err, 'Không tạo được thư mục mới.'));
    } finally {
      setCreatingFolder(false);
    }
  };

  const canRedeem =
    saveTargetMode === 'standalone'
      ? Boolean(onEnsureStandaloneVault)
      : listMode === 'existing'
      ? Boolean(targetListId)
      : Boolean(newTitle.trim());

  const handleRedeem = async () => {
    if (busy || !canRedeem) return;
    setBusy(true);
    setError('');
    try {
      const resolvedExamCategory = normalizeExamCategory(redeemExamCategory);
      const resolvedTopics = normalizeTopics(redeemTopics);

      if (saveTargetMode === 'standalone' && onEnsureStandaloneVault) {
        const vaultListId = await onEnsureStandaloneVault();
        if (!vaultListId) {
          throw new Error('Không thể khởi tạo kho Bài đọc riêng lẻ.');
        }
        const res = await readingShareApi.redeemSharedPassage({
          code,
          targetListId: vaultListId,
          examCategory: resolvedExamCategory,
          topics: resolvedTopics,
        });
        onRedeemed?.(res);
        return;
      }

      const resolvedFolderId =
        selectedFolderCode && selectedFolderCode !== STANDALONE_FOLDER_CODE
          ? selectedFolderCode
          : null;
      const payload =
        listMode === 'existing'
          ? { code, targetListId, examCategory: resolvedExamCategory, topics: resolvedTopics }
          : {
              code,
              newList: { title: newTitle.trim(), folderId: resolvedFolderId },
              examCategory: resolvedExamCategory,
              topics: resolvedTopics,
            };
      const res = await readingShareApi.redeemSharedPassage(payload);
      onRedeemed?.(res);
    } catch (err) {
      setError(errorMessage(err, 'Không lấy được bài đọc.'));
      setBusy(false);
    }
  };

  const blockCopyProps = {
    onCopy: (e) => e.preventDefault(),
    onCut: (e) => e.preventDefault(),
    onContextMenu: (e) => e.preventDefault(),
    onDragStart: (e) => e.preventDefault(),
  };

  const previewContent = preview?.content || '';
  const isImagePassage = isImageOnlyPassage(previewContent);
  const previewImages = React.useMemo(
    () => (isImagePassage ? extractPassageImages(previewContent) : []),
    [isImagePassage, previewContent]
  );
  const previewGroups = Array.isArray(preview?.questionGroups) ? preview.questionGroups : [];
  const hasQuestions = previewGroups.length > 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="redeem-code-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 max-sm:p-2 bg-slate-950/45"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && !creatingFolder && onClose()}
    >
      <div
        className={`w-full bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[92dvh] transition-all ${
          step === 'code' ? 'max-w-md' : hasQuestions ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {/* Header Modal */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-crimson-primary text-white flex items-center justify-center shrink-0 shadow-2xs">
              <span className="material-symbols-outlined text-[18px]">
                {step === 'code' ? 'key' : 'newspaper'}
              </span>
            </span>
            <h3
              id="redeem-code-title"
              className="font-headline font-bold text-base text-slate-900 truncate"
            >
              {step === 'code' ? 'Nhập mã bài đọc' : 'Thông tin bài đọc'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || creatingFolder}
            className="w-8 h-8 max-sm:w-10 max-sm:h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 cursor-pointer shrink-0 transition-colors"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Body Modal */}
        {step === 'code' ? (
          <div className="p-5 space-y-4 overflow-y-auto">
            <form onSubmit={handlePreview} className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Nhập mã do người khác gửi để xem trước và nhận một bản sao bài đọc kèm bộ câu hỏi.
              </p>
              <input
                type="text"
                autoFocus
                value={input}
                onChange={(e) => handleInput(e.target.value)}
                placeholder="LXR-XXXX-XXXX-XXXX"
                autoCapitalize="characters"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                inputMode="text"
                aria-label="Mã bài đọc"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 font-mono text-base tracking-wider uppercase text-center focus:outline-none focus:border-crimson-primary"
              />
              {inputError && <p className="text-xs font-semibold text-red-700">{inputError}</p>}
              <button
                type="submit"
                disabled={!input || busy}
                className="w-full inline-flex items-center justify-center gap-1.5 h-10 max-sm:h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-sm font-bold shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
              >
                {busy && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                Xem trước
              </button>
            </form>
            {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
          </div>
        ) : (
          <>
            <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0">
              {/* 1. Tác giả: Avatar hình tròn + Tên người tạo bên dưới */}
              <div className="flex flex-col items-center text-center gap-1.5 pb-1">
                {preview?.authorAvatarUrl && !avatarFailed ? (
                  <img
                    src={preview.authorAvatarUrl}
                    alt={preview.authorName || 'Tác giả'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-14 h-14 rounded-full object-cover border-2 border-slate-200 shadow-xs"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-slate-900 text-white font-headline font-bold text-base flex items-center justify-center border-2 border-slate-200 shadow-xs select-none">
                    {getInitials(preview?.authorName)}
                  </div>
                )}

                <div className="space-y-0.5">
                  <p className="font-headline font-bold text-sm text-slate-900">
                    {preview?.authorName || 'Người dùng LexiconVocab'}
                  </p>
                  <p className="text-[11.5px] text-slate-500">
                    {isImagePassage
                      ? `${previewImages.length} hình ảnh`
                      : `${preview?.wordCount || 0} từ`}
                    {' · '}
                    {preview?.questionCount || 0} câu hỏi
                    {preview?.questionTypes?.length
                      ? ` (${preview.questionTypes
                          .map((t) => QUESTION_TYPE_LABELS[t] || t)
                          .join(', ')})`
                      : ''}
                  </p>
                  {(preview?.examCategory || (preview?.topics && preview.topics.length > 0)) && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      {preview.examCategory && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10.5px] font-bold tracking-wide">
                          <span className="material-symbols-outlined text-[12px]">school</span>
                          <span>{preview.examCategory}</span>
                        </span>
                      )}
                      {(preview.topics || []).map((topic) => (
                        <span
                          key={topic}
                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10.5px] font-semibold"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Khung xem trước toàn bộ bài đọc & câu hỏi (CHẶN COPY, KHÔNG CÓ BUTTON) */}
              <div
                {...blockCopyProps}
                className="select-none rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
              >
                <div
                  className={`grid grid-cols-1 ${
                    hasQuestions ? 'lg:grid-cols-12 lg:divide-x divide-slate-200' : ''
                  }`}
                >
                  {/* Cột trái: Nội dung bài đọc hoàn chỉnh */}
                  <div className={hasQuestions ? 'lg:col-span-7 flex flex-col min-w-0' : 'flex flex-col min-w-0'}>
                    <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/70 flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-crimson-primary text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                        1
                      </span>
                      <h4 className="font-headline font-bold text-sm text-crimson-primary truncate">
                        {preview?.title || 'Bài đọc'}
                      </h4>
                    </div>

                    <div className="p-4 sm:p-5 max-h-[34vh] overflow-y-auto custom-scrollbar">
                      {isImagePassage ? (
                        <div className="space-y-3">
                          {previewImages.map((imgItem, idx) => {
                            const imgUrl = typeof imgItem === 'string' ? imgItem : imgItem?.url;
                            if (!imgUrl) return null;
                            return (
                              <div
                                key={`${imgUrl}-${idx}`}
                                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Ảnh bài đọc ${idx + 1}`}
                                  draggable={false}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-auto block pointer-events-none select-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                      ) : previewContent ? (
                        <div
                          className="tiptap-content text-xs sm:text-[13.5px] text-slate-800 leading-relaxed"
                          dangerouslySetInnerHTML={{ __html: previewContent }}
                        />
                      ) : (
                        <p className="text-xs text-slate-400 italic">Không có nội dung hiển thị.</p>
                      )}
                    </div>
                  </div>

                  {/* Cột phải: Toàn bộ bộ câu hỏi (chỉ đọc, không có bất kỳ nút nào) */}
                  {hasQuestions && (
                    <div className="lg:col-span-5 flex flex-col min-w-0 border-t lg:border-t-0 border-slate-200 bg-slate-50/40">
                      <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/70 flex items-center">
                        <h4 className="font-headline font-bold text-sm text-slate-900">Câu hỏi</h4>
                      </div>
                      <div className="p-3.5 max-h-[34vh] overflow-y-auto custom-scrollbar">
                        <ReadOnlyQuestionsPreview
                          questionGroups={previewGroups}
                          questionStartNumber={preview?.questionStartNumber || 1}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Chọn nơi lưu: Lưu thành bài đọc riêng lẻ HOẶC gắn vào Danh sách từ vựng */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                {onEnsureStandaloneVault && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                    <div
                      role="tablist"
                      aria-label="Nơi lưu bài đọc"
                      className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200 self-start"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={saveTargetMode === 'standalone'}
                        onClick={() => setSaveTargetMode('standalone')}
                        className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          saveTargetMode === 'standalone'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">auto_stories</span>
                        <span>Lưu bài đọc riêng lẻ</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={saveTargetMode === 'vocab-list'}
                        onClick={() => setSaveTargetMode('vocab-list')}
                        className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          saveTargetMode === 'vocab-list'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]">list_alt</span>
                        <span>Gắn vào danh sách từ vựng</span>
                      </button>
                    </div>
                    {saveTargetMode === 'standalone' && (
                      <span className="text-[11.5px] text-slate-500">
                        Lưu vào kho <strong>Bài đọc riêng lẻ</strong> — bạn có thể gắn vào danh sách từ vựng bất cứ lúc nào.
                      </span>
                    )}
                  </div>
                )}

                {saveTargetMode === 'vocab-list' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* BƯỚC 1: Chọn thư mục (hoặc Danh sách riêng lẻ / tạo thư mục mới) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center">
                          1
                        </span>
                        <span>Chọn thư mục lưu</span>
                      </label>
                      {onCreateFolder && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingFolder((prev) => !prev);
                            setFolderError('');
                          }}
                          className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {isAddingFolder ? 'close' : 'create_new_folder'}
                          </span>
                          <span>{isAddingFolder ? 'Đóng' : 'Tạo thư mục mới'}</span>
                        </button>
                      )}
                    </div>

                    {isAddingFolder ? (
                      <form onSubmit={handleQuickCreateFolder} className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={newFolderName}
                            onChange={(e) => {
                              setNewFolderName(e.target.value);
                              setFolderError('');
                            }}
                            placeholder="Nhập tên thư mục mới..."
                            maxLength={200}
                            className="flex-1 h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-crimson-primary"
                          />
                          <button
                            type="submit"
                            disabled={creatingFolder || !newFolderName.trim()}
                            className="h-11 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1 shrink-0"
                          >
                            {creatingFolder && (
                              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            )}
                            <span>Tạo</span>
                          </button>
                        </div>
                        {folderError && (
                          <p className="text-[11px] font-semibold text-red-700">{folderError}</p>
                        )}
                      </form>
                    ) : (
                      <SearchableSelect
                        value={selectedFolderCode}
                        onChange={(item) => {
                          setSelectedFolderCode(item?.code || STANDALONE_FOLDER_CODE);
                          setTargetListId('');
                        }}
                        options={folderOptions}
                        placeholder="Chọn thư mục..."
                        icon="folder"
                      />
                    )}
                  </div>

                  {/* BƯỚC 2: Chọn danh sách từ vựng trong thư mục đã chọn (hoặc tạo mới) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-slate-900 text-white text-[10px] inline-flex items-center justify-center">
                          2
                        </span>
                        <span>Chọn danh sách từ vựng</span>
                      </label>

                      {listMode === 'new' ? (
                        filteredListOptions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setListMode('existing')}
                            className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">close</span>
                            <span>Chọn có sẵn</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => setListMode('new')}
                          className="text-[11px] font-bold text-crimson-primary hover:text-crimson-dark inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">playlist_add</span>
                          <span>Tạo danh sách mới</span>
                        </button>
                      )}
                    </div>

                    {listMode === 'existing' ? (
                      <SearchableSelect
                        value={targetListId}
                        onChange={(item) => setTargetListId(item?.code || '')}
                        options={filteredListOptions}
                        placeholder="Chọn danh sách từ vựng..."
                        icon="list_alt"
                      />
                    ) : (
                      <div className="relative">
                        <input
                          ref={newTitleInputRef}
                          type="text"
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          placeholder="Nhập tên danh sách từ vựng mới..."
                          maxLength={200}
                          autoComplete="off"
                          className={`w-full h-11 pl-3 ${
                            newTitle ? 'pr-9' : 'pr-3'
                          } rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-crimson-primary`}
                        />
                        {newTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewTitle('');
                              newTitleInputRef.current?.focus();
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                            aria-label="Xóa tên danh sách từ vựng"
                            title="Xóa nhanh"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                )}

                {/* Phạm trù & Chủ đề (hiển thị trực tiếp gọn gàng, không cần nút bật/tắt rườm rà) */}
                <div className="pt-2.5 border-t border-slate-200/80">
                  <PassageTaxonomyFields
                    examCategory={redeemExamCategory}
                    onChangeExamCategory={setRedeemExamCategory}
                    topics={redeemTopics}
                    onChangeTopics={setRedeemTopics}
                    examOptions={userExamOptions}
                    topicSuggestions={userTopicSuggestions}
                    dropdownDirection="up"
                    variant="modal"
                  />
                </div>

                {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 border-t border-slate-200/80 bg-white rounded-b-2xl flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setStep('code');
                  setError('');
                }}
                disabled={busy || creatingFolder}
                className="px-3.5 h-10 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors"
              >
                Đổi mã khác
              </button>

              <button
                type="button"
                onClick={handleRedeem}
                disabled={!canRedeem || busy || creatingFolder}
                className="px-6 h-10 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-sm font-bold shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {busy && (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                )}
                <span className="material-symbols-outlined text-[17px]">download_done</span>
                <span>Lấy bài đọc</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
