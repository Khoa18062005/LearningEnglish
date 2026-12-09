import React from 'react';
import { createPortal } from 'react-dom';
import TipTapEditor from '../../../components/TipTapEditor';
import SearchableSelect from '../../../components/SearchableSelect';
import PassageImageEditor from './PassageImageEditor';
import PassageTaxonomyFields from './PassageTaxonomyFields';
import QuestionGroupEditor from './questions/QuestionGroupEditor';
import {
  buildImagePassageHtml,
  isEmptyPassageContent,
} from '../utils/passageImages';
import {
  collectUserExamCategories,
  collectUserTopics,
  isStandaloneReadingVault,
  normalizeExamCategory,
  normalizeTopics,
} from '../utils/passageTaxonomy';
import {
  computeNumbering,
  countParagraphs,
  countQuestions,
  QUESTION_TYPE_LABELS,
} from '../utils/readingGrader';
import {
  countMissingAnswers,
  createGroup,
  createHeadingsGroup,
  LIMITS,
  toQuestionSetPayload,
  validateGroups,
} from './questions/questionModel';

/**
 * Modal thêm nhanh một bài đọc riêng lẻ (không thuộc thư mục) kèm tùy chọn soạn ngay bộ câu hỏi đọc hiểu.
 */
export default function AddStandalonePassageModal({
  isOpen,
  onClose,
  onSave,
  existingLists = [],
  noteFolders = [],
  onOpenRedeemShareCode,
}) {
  const [title, setTitle] = React.useState('');
  const [mode, setMode] = React.useState('text'); // 'text' | 'image'
  const [content, setContent] = React.useState('');
  const [wordCount, setWordCount] = React.useState(0);
  const [images, setImages] = React.useState([]);
  const [isUploadingImage, setIsUploadingImage] = React.useState(false);
  const [examCategory, setExamCategory] = React.useState('');
  const [topics, setTopics] = React.useState([]);

  // Tùy chọn gắn vào Thư mục / Danh sách từ vựng (để trống = lưu vào kho Bài đọc riêng lẻ)
  const [selectedFolderKey, setSelectedFolderKey] = React.useState(''); // '' | '__NO_FOLDER__' | folderId
  const [targetListId, setTargetListId] = React.useState('');

  // Bộ câu hỏi đọc hiểu (tùy chọn)
  const [draftGroups, setDraftGroups] = React.useState([]);
  const [draftStartNumber, setDraftStartNumber] = React.useState(1);
  const [draftParagraphLabels, setDraftParagraphLabels] = React.useState(false);
  const [showTypeMenu, setShowTypeMenu] = React.useState(false);
  const [errors, setErrors] = React.useState({ groupErrors: {}, questionErrors: {}, first: null });
  const [mobileTab, setMobileTab] = React.useState('passage'); // 'passage' | 'questions'

  const [saving, setSaving] = React.useState(false);
  const [submitError, setSubmitError] = React.useState('');

  const titleInputRef = React.useRef(null);
  const editorRef = React.useRef(null);

  const userExamOptions = React.useMemo(
    () => collectUserExamCategories(existingLists),
    [existingLists]
  );
  const userTopicSuggestions = React.useMemo(
    () => collectUserTopics(existingLists),
    [existingLists]
  );

  // Danh sách từ vựng hợp lệ để gắn bài đọc (ẩn kho READING_VAULT và các danh sách đã đủ 50 bài)
  const availableVocabLists = React.useMemo(
    () =>
      (existingLists || []).filter(
        (l) =>
          l?.id &&
          !isStandaloneReadingVault(l) &&
          (Array.isArray(l.passages) ? l.passages.length : 0) < 50
      ),
    [existingLists]
  );

  const hasStandaloneVocabLists = React.useMemo(
    () => availableVocabLists.some((l) => !l.folderId),
    [availableVocabLists]
  );

  const folderSelectOptions = React.useMemo(() => {
    const opts = [
      { code: '__STANDALONE_VAULT__', name: 'Không chọn (Lưu bài đọc riêng lẻ)' },
      ...noteFolders
        .filter((f) => f?.id)
        .map((f) => ({
          code: String(f.id),
          name: f.code ? `${f.code} · ${f.name}` : f.name,
        })),
    ];
    if (hasStandaloneVocabLists) {
      opts.push({ code: '__NO_FOLDER__', name: 'Danh sách ngoài thư mục' });
    }
    return opts;
  }, [noteFolders, hasStandaloneVocabLists]);

  const filteredTargetLists = React.useMemo(() => {
    if (!selectedFolderKey || selectedFolderKey === '__STANDALONE_VAULT__') return [];
    if (selectedFolderKey === '__NO_FOLDER__') {
      return availableVocabLists.filter((l) => !l.folderId);
    }
    return availableVocabLists.filter((l) => String(l.folderId) === String(selectedFolderKey));
  }, [availableVocabLists, selectedFolderKey]);

  const targetListOptions = React.useMemo(
    () =>
      filteredTargetLists.map((l) => ({
        code: String(l.id),
        name: l.code ? `${l.code} · ${l.title}` : l.title,
      })),
    [filteredTargetLists]
  );

  const selectedTargetList = React.useMemo(
    () => availableVocabLists.find((l) => String(l.id) === String(targetListId)) || null,
    [availableVocabLists, targetListId]
  );

  // Reset form mỗi lần mở mới
  React.useEffect(() => {
    if (!isOpen) return;
    setTitle('');
    setMode('text');
    setContent('');
    setWordCount(0);
    setImages([]);
    setIsUploadingImage(false);
    setExamCategory('');
    setTopics([]);
    setSelectedFolderKey('');
    setTargetListId('');
    setDraftGroups([]);
    setDraftStartNumber(1);
    setDraftParagraphLabels(false);
    setShowTypeMenu(false);
    setErrors({ groupErrors: {}, questionErrors: {}, first: null });
    setMobileTab('passage');
    setSaving(false);
    setSubmitError('');
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving && !isUploadingImage) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, isUploadingImage, onClose]);

  const effectiveContent = mode === 'image' ? buildImagePassageHtml(images) : content;
  const hasPassageContent =
    mode === 'image'
      ? images.length > 0 || isUploadingImage
      : !isEmptyPassageContent(content);

  const paragraphCount = React.useMemo(
    () => (mode === 'text' ? countParagraphs(content) : 0),
    [mode, content]
  );

  const draftNumbering = React.useMemo(
    () =>
      computeNumbering({
        questionStartNumber: draftStartNumber,
        questionGroups: draftGroups,
      }),
    [draftStartNumber, draftGroups]
  );

  const totalDraftQuestions = React.useMemo(
    () => countQuestions({ questionGroups: draftGroups }),
    [draftGroups]
  );

  const missingAnswers = React.useMemo(
    () => countMissingAnswers(draftGroups),
    [draftGroups]
  );

  const errorCount =
    Object.keys(errors.groupErrors || {}).length +
    Object.keys(errors.questionErrors || {}).length;

  const typeCards = [
    { type: 'MULTIPLE_CHOICE', mark: 'ABC', hint: 'Chọn 1 hoặc nhiều đáp án A–D' },
    { type: 'GAP_FILL', mark: '___', hint: 'Câu hoặc đoạn văn có chỗ trống' },
    {
      type: 'HEADINGS',
      mark: 'i→A',
      label: 'Ghép tiêu đề',
      hint: `Matching Headings, tạo sẵn ${paragraphCount || 'các'} đoạn`,
    },
    { type: 'MATCHING', mark: 'A→1', hint: 'Thông tin, đặc điểm, nối nửa câu' },
    { type: 'TRUE_FALSE_NOT_GIVEN', mark: 'T/F', hint: 'Hoặc Yes / No / Not Given' },
  ];

  const clearValidationErrors = () => {
    if (errors.first || errorCount > 0) {
      setErrors({ groupErrors: {}, questionErrors: {}, first: null });
    }
    if (submitError) setSubmitError('');
  };

  const handleAddGroup = (type) => {
    if (draftGroups.length >= LIMITS.MAX_GROUPS) return;
    const nextGroup =
      type === 'HEADINGS'
        ? createHeadingsGroup(paragraphCount || 4)
        : createGroup(type);
    if (type === 'HEADINGS') {
      setDraftParagraphLabels(true);
    }
    setDraftGroups((prev) => [...prev, nextGroup]);
    setShowTypeMenu(false);
    clearValidationErrors();
  };

  const handleMoveGroup = (index, dir) => {
    setDraftGroups((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleDeleteGroup = (groupIndex) => {
    setDraftGroups((prev) => prev.filter((_, idx) => idx !== groupIndex));
    clearValidationErrors();
  };

  const handleSave = async () => {
    if (saving || isUploadingImage) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setSubmitError('Vui lòng nhập tiêu đề bài đọc.');
      setMobileTab('passage');
      titleInputRef.current?.focus();
      return;
    }

    if (mode === 'image' && images.length === 0) {
      setSubmitError('Vui lòng tải lên hoặc dán ít nhất 1 hình ảnh cho bài đọc.');
      setMobileTab('passage');
      return;
    }

    if (mode === 'text' && isEmptyPassageContent(content)) {
      setSubmitError('Vui lòng nhập nội dung bài đọc trước khi lưu.');
      setMobileTab('passage');
      editorRef.current?.commands?.focus?.('end');
      return;
    }

    let questionSet = null;
    if (draftGroups.length > 0) {
      const validation = validateGroups(draftGroups);
      const hasErr =
        Boolean(validation.first) ||
        Object.keys(validation.groupErrors).length > 0 ||
        Object.keys(validation.questionErrors).length > 0;
      if (hasErr) {
        setErrors(validation);
        setSubmitError(validation.first || 'Vui lòng kiểm tra lại các lỗi trong bộ câu hỏi.');
        setMobileTab('questions');
        return;
      }
      questionSet = toQuestionSetPayload({
        questionStartNumber: draftStartNumber,
        paragraphLabels: draftParagraphLabels,
        groups: draftGroups,
      });
    }

    setSaving(true);
    setSubmitError('');
    try {
      await onSave({
        title: cleanTitle,
        content: effectiveContent,
        wordCount: mode === 'image' ? 0 : wordCount,
        examCategory: normalizeExamCategory(examCategory),
        topics: normalizeTopics(topics),
        questionSet,
        targetListId: targetListId || null,
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err?.response?.data?.message || err?.message || 'Không thể lưu bài đọc. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-standalone-passage-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 max-sm:p-2 bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving && !isUploadingImage) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[1360px] h-[min(660px,92dvh)] max-sm:h-[94dvh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between gap-3 bg-white shrink-0 max-sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-crimson-primary text-white flex items-center justify-center shrink-0 shadow-2xs">
              <span className="material-symbols-outlined text-[18px]">note_add</span>
            </span>
            <div className="min-w-0">
              <h2
                id="add-standalone-passage-title"
                className="font-headline font-bold text-base sm:text-lg text-slate-900 truncate leading-tight"
              >
                Thêm bài đọc mới
              </h2>
              <p className="text-[11px] text-slate-500 truncate max-sm:hidden">
                Gắn vào danh sách từ vựng hoặc để riêng lẻ để cấu hình lại sau — kèm soạn bộ câu hỏi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenRedeemShareCode && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRedeemShareCode(targetListId || null);
                }}
                disabled={saving || isUploadingImage}
                className="h-8 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                title="Nhập mã chia sẻ bài đọc của người khác"
              >
                <span className="material-symbols-outlined text-[15px]">key</span>
                <span>Nhập mã bài đọc</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={saving || isUploadingImage}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              aria-label="Đóng"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        {/* Mobile Tabs (ẩn trên desktop lg+) */}
        <div className="lg:hidden px-4 py-2 border-b border-slate-200/80 bg-slate-50/70 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('passage')}
            className={`flex-1 h-9 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileTab === 'passage'
                ? 'bg-white text-crimson-primary shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">article</span>
            <span>Bài đọc</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('questions')}
            className={`flex-1 h-9 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileTab === 'questions'
                ? 'bg-white text-crimson-primary shadow-2xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">quiz</span>
            <span>Câu hỏi ({totalDraftQuestions})</span>
          </button>
        </div>

        {/* Body 2 cột */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 lg:divide-x divide-slate-200 overflow-hidden">
          {/* Cột trái: Nội dung bài đọc */}
          <div
            className={`lg:col-span-7 flex-col min-h-0 overflow-y-auto custom-scrollbar p-5 max-sm:p-4 gap-3.5 bg-white ${
              mobileTab === 'passage' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Tiêu đề bài đọc + chuyển đổi Văn bản/Hình ảnh (chỉ hiện khi chưa có nội dung) */}
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <div className="relative flex-1 min-w-[200px]">
                <input
                  ref={titleInputRef}
                  type="text"
                  autoFocus
                  autoComplete="off"
                  value={title}
                  maxLength={200}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  placeholder="Nhập tiêu đề bài đọc..."
                  className={`w-full h-10 pl-3.5 ${
                    title ? 'pr-9' : 'pr-3.5'
                  } rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all`}
                />
                {title && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle('');
                      titleInputRef.current?.focus();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Xóa tiêu đề"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {!hasPassageContent && (
                <div
                  className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200/80 shrink-0"
                  role="tablist"
                  aria-label="Chế độ nhập bài đọc"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'text'}
                    onClick={() => setMode('text')}
                    className={`h-8 px-2.5 rounded-lg text-[11.5px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                      mode === 'text'
                        ? 'bg-white text-crimson-primary shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">article</span>
                    <span>Văn bản</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'image'}
                    onClick={() => setMode('image')}
                    className={`h-8 px-2.5 rounded-lg text-[11.5px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                      mode === 'image'
                        ? 'bg-white text-crimson-primary shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px]">image</span>
                    <span>Hình ảnh</span>
                  </button>
                </div>
              )}
            </div>

            {/* Nơi lưu bài đọc: Chọn Thư mục & Danh sách từ vựng (tùy chọn; bỏ trống = lưu riêng lẻ) */}
            {(noteFolders.length > 0 || availableVocabLists.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <SearchableSelect
                  value={selectedFolderKey}
                  onChange={(item) => {
                    const nextKey = item?.code || '';
                    setSelectedFolderKey(nextKey === '__STANDALONE_VAULT__' ? '' : nextKey);
                    setTargetListId('');
                  }}
                  options={folderSelectOptions}
                  placeholder="Thư mục (Không chọn = Lưu riêng lẻ)"
                  icon="folder"
                  inputClassName="!h-9 !text-xs !font-semibold !rounded-xl"
                  emptyText="Không tìm thấy thư mục phù hợp"
                />

                <SearchableSelect
                  value={targetListId}
                  onChange={(item) => setTargetListId(item?.code || '')}
                  options={targetListOptions}
                  disabled={!selectedFolderKey || targetListOptions.length === 0}
                  placeholder={
                    !selectedFolderKey
                      ? 'Danh sách từ vựng (Chọn thư mục trước)'
                      : targetListOptions.length === 0
                      ? 'Thư mục này chưa có danh sách từ vựng'
                      : 'Tìm hoặc chọn danh sách từ vựng...'
                  }
                  icon="list_alt"
                  inputClassName="!h-9 !text-xs !font-semibold !rounded-xl"
                  emptyText="Không tìm thấy danh sách phù hợp"
                />
              </div>
            )}

            {/* Phạm trù & Chủ đề */}
            <PassageTaxonomyFields
              examCategory={examCategory}
              onChangeExamCategory={setExamCategory}
              topics={topics}
              onChangeTopics={setTopics}
              examOptions={userExamOptions}
              topicSuggestions={userTopicSuggestions}
            />

            {/* Trình soạn thảo Văn bản hoặc Hình ảnh */}
            {mode === 'image' ? (
              <PassageImageEditor
                images={images}
                onChange={(next) => {
                  setImages(next);
                  if (submitError) setSubmitError('');
                }}
                onUploadingChange={setIsUploadingImage}
              />
            ) : (
              <TipTapEditor
                editorRef={editorRef}
                content={content}
                onChange={(html, wc) => {
                  setContent(html);
                  setWordCount(wc);
                  if (submitError) setSubmitError('');
                }}
                placeholder="Dán hoặc soạn thảo bài đọc, transcript nghe... Hỗ trợ in đậm, in nghiêng, highlight từ vựng quan trọng."
                minHeight="280px"
              />
            )}
          </div>

          {/* Cột phải: Bộ câu hỏi đọc hiểu (tùy chọn) */}
          <div
            className={`lg:col-span-5 flex-col min-h-0 overflow-y-auto custom-scrollbar p-5 max-sm:p-4 gap-4 bg-slate-50/50 ${
              mobileTab === 'questions' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-headline font-extrabold text-[14px] text-slate-900">
                  Câu hỏi đọc hiểu
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[11px] font-bold tabular-nums">
                  {totalDraftQuestions} câu
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 shrink-0">
                <span>Bắt đầu từ</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={draftStartNumber}
                  onChange={(e) => {
                    const n = Math.max(1, Math.min(200, Number(e.target.value) || 1));
                    setDraftStartNumber(n);
                  }}
                  className="w-14 h-7 px-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 text-center tabular-nums focus:outline-none focus:border-crimson-primary"
                />
              </label>
            </div>

            {mode === 'text' && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={draftParagraphLabels}
                  onChange={(e) => setDraftParagraphLabels(e.target.checked)}
                  className="w-3.5 h-3.5 accent-crimson-primary rounded cursor-pointer"
                />
                <span>Tự đánh nhãn đoạn văn (A, B, C...) khi hiển thị bài đọc</span>
              </label>
            )}

            {/* Danh sách các nhóm câu hỏi đang soạn */}
            {draftGroups.map((g, i) => (
              <QuestionGroupEditor
                key={g.id}
                group={g}
                index={i}
                total={draftGroups.length}
                groupRange={draftNumbering.byGroup[g.id]}
                numbering={draftNumbering.byQuestion}
                errors={errors}
                onChange={(next) => {
                  setDraftGroups((prev) => prev.map((x) => (x.id === g.id ? next : x)));
                  clearValidationErrors();
                }}
                onMove={(dir) => handleMoveGroup(i, dir)}
                onDelete={() => handleDeleteGroup(i)}
                paragraphCount={paragraphCount}
              />
            ))}

            {/* Chọn loại nhóm câu hỏi để thêm */}
            {draftGroups.length < LIMITS.MAX_GROUPS &&
              (showTypeMenu || draftGroups.length === 0 ? (
                <section className="flex flex-col gap-2.5 shrink-0">
                  <div className="flex items-baseline justify-between">
                    <span className="font-headline font-extrabold text-[13px] text-slate-900">
                      {draftGroups.length === 0 ? 'Thêm câu hỏi (không bắt buộc)' : 'Thêm nhóm câu hỏi'}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {draftGroups.length}/{LIMITS.MAX_GROUPS} nhóm
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {typeCards.map((t) => (
                      <button
                        key={t.type}
                        type="button"
                        onClick={() => handleAddGroup(t.type)}
                        className="text-left p-3 rounded-xl border border-slate-200 bg-white hover:border-crimson-primary/50 flex flex-col gap-2 cursor-pointer transition-colors"
                      >
                        <span className="w-[30px] h-[30px] rounded-[9px] border border-slate-200 flex items-center justify-center font-headline text-[11px] font-extrabold text-crimson-primary">
                          {t.mark}
                        </span>
                        <span className="flex flex-col gap-0.5">
                          <span className="text-[13px] font-bold text-slate-900">
                            {t.label || QUESTION_TYPE_LABELS[t.type]}
                          </span>
                          <span className="text-[11px] leading-snug text-slate-500">{t.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  {draftGroups.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowTypeMenu(false)}
                      className="self-start text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Đóng
                    </button>
                  )}
                </section>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTypeMenu(true)}
                  className="h-10 min-h-10 shrink-0 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-bold text-slate-600 hover:text-crimson-primary hover:border-crimson-primary/40 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Thêm nhóm câu hỏi</span>
                </button>
              ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/80 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0 max-sm:px-4">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {submitError ? (
              <>
                <span className="material-symbols-outlined text-[16px] text-red-700 shrink-0">error</span>
                <span className="text-xs font-semibold text-red-700 truncate">{submitError}</span>
              </>
            ) : errorCount > 0 || errors.first ? (
              <>
                <span className="material-symbols-outlined text-[16px] text-red-700 shrink-0">error</span>
                <span className="text-xs font-semibold text-red-700">
                  {errorCount > 0 ? `${errorCount} lỗi cần sửa trong bộ câu hỏi` : errors.first}
                </span>
              </>
            ) : missingAnswers > 0 ? (
              <span className="text-xs font-medium text-slate-500">
                {missingAnswers} câu chưa có đáp án — vẫn lưu được, bạn có thể bổ sung sau.
              </span>
            ) : (
              <span className="text-xs text-slate-500 max-sm:hidden truncate">
                {selectedTargetList
                  ? `Bài đọc sẽ được gắn vào danh sách "${selectedTargetList.title}".`
                  : 'Chưa chọn danh sách — bài đọc sẽ lưu vào kho Bài đọc riêng lẻ để cấu hình lại sau.'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || isUploadingImage}
              className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isUploadingImage}
              className="h-10 px-5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <span className="material-symbols-outlined text-[16px]">check</span>
              )}
              <span>
                {saving
                  ? 'Đang lưu...'
                  : totalDraftQuestions > 0
                  ? `Lưu bài đọc & ${totalDraftQuestions} câu hỏi`
                  : 'Lưu bài đọc'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
