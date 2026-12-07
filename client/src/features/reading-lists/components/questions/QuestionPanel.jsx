// [READING] Cột câu hỏi của một bài đọc: chế độ làm bài (Luyện tập) và chế độ soạn — zdocument/reading.md mục 3.4, 3.5, 7.2, 7.3
import React from 'react';
import { noteListApi } from '../../../../api/noteListApi';
import {
  countParagraphs,
  isExampleQuestion,
  computeNumbering,
  countQuestions,
  hasAnswerKey,
  gradeQuestion,
  isAnswered,
  numberLabel,
  QUESTION_TYPE_LABELS,
} from '../../utils/readingGrader';
import { clearQuestionDraft, loadQuestionDraft, saveQuestionDraft } from './questionDraft';
import QuestionGroupView from './QuestionGroupView';
import QuestionGroupEditor from './QuestionGroupEditor';
import PasteQuestionsDialog from './PasteQuestionsDialog';
import { cloneGroups, countMissingAnswers, createGroup, createHeadingsGroup, hydrateParsedGroup, keyAt, LIMITS, toQuestionSetPayload, validateGroups } from './questionModel';

export const ANSWERS_STORAGE_PREFIX = 'reading_answers_';

const loadProgress = (passageId) => {
  try {
    const raw = sessionStorage.getItem(ANSWERS_STORAGE_PREFIX + passageId);
    const data = raw ? JSON.parse(raw) : null;
    return { answers: data?.answers || {}, checked: data?.checked || [] };
  } catch {
    return { answers: {}, checked: [] };
  }
};

const saveProgress = (passageId, answers, checked) => {
  try {
    if (!Object.keys(answers).length && !checked.length) sessionStorage.removeItem(ANSWERS_STORAGE_PREFIX + passageId);
    else sessionStorage.setItem(ANSWERS_STORAGE_PREFIX + passageId, JSON.stringify({ answers, checked }));
  } catch {
    /* sessionStorage có thể bị chặn (chế độ riêng tư) — bỏ qua */
  }
};

export default function QuestionPanel({
  listId,
  passage,
  initialEditing = false,
  onSaved,
  onHidePanel,
  onEditingChange,
  showNotification,
  scrollable = false,
  evidenceByQuestion = {},
  armedEvidence = null,
  focusedEvidence = null,
  onToggleEvidenceMode,
  onStopEvidenceMode,
  onReviewEvidence,
  onClearEvidence,
}) {
  const passageId = passage?.id;
  const groups = React.useMemo(() => passage?.questionGroups || [], [passage?.questionGroups]);
  const startNumber = passage?.questionStartNumber || 1;

  // ===== Làm bài =====
  const [progress, setProgress] = React.useState(() => loadProgress(passageId));
  const { answers, checked } = progress;
  React.useEffect(() => {
    saveProgress(passageId, answers, checked);
  }, [passageId, answers, checked]);

  const numbering = React.useMemo(
    () => computeNumbering({ questionStartNumber: startNumber, questionGroups: groups }),
    [startNumber, groups]
  );

  const groupOfQuestion = React.useMemo(() => {
    const map = {};
    // Câu ví dụ của đề ghép không làm, không chấm (mục 4.3.1)
    groups.forEach((g) => (g.questions || []).forEach((q) => !isExampleQuestion(q) && (map[q.id] = { group: g, question: q })));
    return map;
  }, [groups]);

  const results = React.useMemo(() => {
    const map = {};
    for (const id of checked) {
      const entry = groupOfQuestion[id];
      if (entry) map[id] = gradeQuestion(entry.group, entry.question, answers[id]);
    }
    return map;
  }, [checked, answers, groupOfQuestion]);

  const totalQuestions = countQuestions({ questionGroups: groups });
  const answeredCount = Object.values(groupOfQuestion).filter(({ group, question }) => isAnswered(group, answers[question.id])).length;
  const score = React.useMemo(() => {
    let points = 0;
    let maxPoints = 0;
    for (const r of Object.values(results)) {
      points += r.points;
      maxPoints += r.maxPoints;
    }
    return { points, maxPoints };
  }, [results]);

  const setAnswer = (qid, value) =>
    setProgress((prev) => {
      if (prev.checked.includes(qid)) return prev;
      const next = { ...prev.answers };
      if (value == null || (Array.isArray(value) && value.length === 0)) delete next[qid];
      else next[qid] = value;
      return { ...prev, answers: next };
    });

  // Chỉ chấm câu đã có đáp án đúng (câu soạn dở không có đáp án thì bỏ qua)
  const check = (ids) => {
    const gradable = ids.filter((id) => {
      const entry = groupOfQuestion[id];
      return entry && hasAnswerKey(entry.group, entry.question);
    });
    if (!gradable.length) return;
    setProgress((prev) => ({ ...prev, checked: [...new Set([...prev.checked, ...gradable])] }));
  };
  const gradableCount = Object.values(groupOfQuestion).filter(({ group, question }) => hasAnswerKey(group, question)).length;

  const checkAll = () => check(Object.keys(groupOfQuestion));
  const reset = () => setProgress({ answers: {}, checked: [] });

  // ===== Soạn =====
  // Bản nháp còn lại từ lần tải trang trước (F5 khi đang soạn) thì mở lại chế độ soạn với nội dung đó
  const [restoredDraft] = React.useState(() => loadQuestionDraft(passageId));
  const [editing, setEditing] = React.useState(initialEditing || Boolean(restoredDraft));
  const [draftStart, setDraftStart] = React.useState(restoredDraft?.start ?? startNumber);
  // [READING] Nhãn đoạn A, B, C… trong bài đọc (mục 4.3.1)
  const [draftParagraphLabels, setDraftParagraphLabels] = React.useState(
    restoredDraft ? Boolean(restoredDraft.paragraphLabels) : Boolean(passage?.paragraphLabels)
  );
  const paragraphCount = React.useMemo(() => countParagraphs(passage?.content), [passage?.content]);
  const [draftGroups, setDraftGroups] = React.useState(() => (restoredDraft ? restoredDraft.groups : cloneGroups(groups)));
  const [dirty, setDirty] = React.useState(Boolean(restoredDraft?.dirty));

  // Ghi bản nháp mỗi khi nội dung soạn thay đổi; thoát chế độ soạn thì xóa
  React.useEffect(() => {
    if (!passageId) return;
    if (editing) {
      saveQuestionDraft(passageId, {
        start: draftStart,
        groups: draftGroups,
        paragraphLabels: draftParagraphLabels,
        dirty,
        savedAt: Date.now(),
      });
    } else {
      clearQuestionDraft(passageId);
    }
  }, [passageId, editing, draftStart, draftGroups, draftParagraphLabels, dirty]);

  // Có thay đổi chưa lưu: trình duyệt hỏi lại trước khi đóng tab (F5 vẫn giữ bản nháp ở trên)
  React.useEffect(() => {
    if (!editing || !dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editing, dirty]);
  // Sau lần bấm Lưu bị lỗi, lỗi được tính lại ngay khi sửa để thông báo biến mất đúng lúc
  const [showErrors, setShowErrors] = React.useState(false);
  const [serverError, setServerError] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [showTypeMenu, setShowTypeMenu] = React.useState(initialEditing && !restoredDraft && groups.length === 0);
  const [pasteGroupId, setPasteGroupId] = React.useState(null);

  React.useEffect(() => {
    onEditingChange?.(editing);
  }, [editing, onEditingChange]);

  const startEditing = () => {
    setDraftStart(startNumber);
    setDraftParagraphLabels(Boolean(passage?.paragraphLabels));
    setDraftGroups(cloneGroups(groups));
    setDirty(false);
    setShowErrors(false);
    setServerError('');
    setShowTypeMenu(groups.length === 0);
    setEditing(true);
  };

  const finishEditing = React.useCallback(() => {
    setEditing(false);
    setDirty(false);
    setShowTypeMenu(false);
    // Bài chưa có câu hỏi: đóng soạn thì ẩn luôn cột
    if (!(passage?.questionGroups || []).length) onHidePanel?.();
  }, [passage?.questionGroups, onHidePanel]);

  const cancelEditing = React.useCallback(() => {
    if (!dirty) return finishEditing();
    const confirmDiscard = () => finishEditing();
    if (showNotification) {
      return showNotification({
        title: 'Bỏ thay đổi',
        message: 'Các thay đổi chưa lưu của bộ câu hỏi sẽ bị mất. Bạn có chắc không?',
        type: 'danger',
        confirmText: 'Bỏ thay đổi',
        cancelText: 'Tiếp tục soạn',
        onConfirm: confirmDiscard,
      });
    }
    if (window.confirm('Bỏ các thay đổi chưa lưu?')) confirmDiscard();
    return undefined;
  }, [dirty, finishEditing, showNotification]);

  const errors = React.useMemo(
    () => (showErrors ? validateGroups(draftGroups) : { groupErrors: {}, questionErrors: {}, first: null }),
    [showErrors, draftGroups]
  );

  const draftNumbering = React.useMemo(
    () => computeNumbering({ questionStartNumber: draftStart, questionGroups: draftGroups }),
    [draftStart, draftGroups]
  );

  const updateDraft = (updater) => {
    setDraftGroups((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    setDirty(true);
  };

  const handleSave = React.useCallback(async () => {
    if (saving) return;
    const check = validateGroups(draftGroups);
    setServerError('');
    if (check.first) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    try {
      const res = await noteListApi.saveQuestions(listId, passageId, toQuestionSetPayload(draftStart, draftGroups, draftParagraphLabels));
      onSaved?.(passageId, res);
      // Bỏ câu trả lời của câu đã bị xóa
      const keep = new Set((res.groups || []).flatMap((g) => (g.questions || []).map((q) => q.id)));
      setProgress((prev) => ({
        answers: Object.fromEntries(Object.entries(prev.answers).filter(([id]) => keep.has(id))),
        checked: prev.checked.filter((id) => keep.has(id)),
      }));
      setEditing(false);
      setDirty(false);
      if (!(res.groups || []).length) onHidePanel?.();
    } catch (err) {
      setServerError(err?.response?.data?.message || err?.message || 'Không lưu được bộ câu hỏi.');
    } finally {
      setSaving(false);
    }
  }, [saving, draftGroups, draftStart, draftParagraphLabels, listId, passageId, onSaved, onHidePanel]);

  // Ctrl/Cmd + S lưu, Esc hủy — giống chế độ sửa bài đọc
  React.useEffect(() => {
    if (!editing) return undefined;
    const onKey = (e) => {
      // Đang mở hộp thoại khác (dán nhanh, xác nhận) thì để hộp thoại đó xử lý phím
      if (pasteGroupId || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if (e.key === 'Escape') {
        cancelEditing();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, pasteGroupId, handleSave, cancelEditing]);

  const addGroup = (type) => {
    if (draftGroups.length >= LIMITS.MAX_GROUPS) return;
    if (type === 'HEADINGS') {
      // Mẫu ghép tiêu đề: mỗi đoạn văn một câu, bật luôn nhãn đoạn trong bài đọc
      updateDraft((prev) => [...prev, createHeadingsGroup(paragraphCount)]);
      setDraftParagraphLabels(true);
    } else {
      updateDraft((prev) => [...prev, createGroup(type)]);
    }
    setShowTypeMenu(false);
  };

  const moveGroup = (i, dir) =>
    updateDraft((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const deleteGroup = (group, i) => {
    const doDelete = () => updateDraft((prev) => prev.filter((g) => g.id !== group.id));
    const n = group.questions?.length || 0;
    if (showNotification && n > 0) {
      showNotification({
        title: 'Xóa nhóm câu hỏi',
        message: `Xóa nhóm ${i + 1} (${QUESTION_TYPE_LABELS[group.type]}) kèm ${n} câu? Thay đổi chỉ áp dụng khi bạn bấm Lưu.`,
        type: 'danger',
        confirmText: 'Xóa nhóm',
        cancelText: 'Hủy',
        onConfirm: doDelete,
      });
    } else {
      doDelete();
    }
  };

  const pasteGroup = draftGroups.find((g) => g.id === pasteGroupId);

  const handleParsed = (parsed, suggestedStart) => {
    const index = draftGroups.findIndex((g) => g.id === pasteGroupId);
    updateDraft((prev) =>
      prev.map((g) => {
        if (g.id !== pasteGroupId) return g;
        // Ghép đáp án: chỉ dán danh sách lựa chọn (chưa có câu) thì thay danh sách, giữ nguyên câu và hướng dẫn đang có
        if (parsed.type === 'MATCHING' && !(parsed.questions || []).length) {
          const style = parsed.keyStyle || g.keyStyle || 'LETTER';
          const sharedOptions = (parsed.sharedOptions || []).map((o, i) => ({ key: keyAt(i, style), text: o.text || '' }));
          const keys = new Set(sharedOptions.map((o) => o.key));
          return {
            ...g,
            keyStyle: style,
            optionsTitle: parsed.optionsTitle || g.optionsTitle,
            allowReuse: parsed.allowReuse || g.allowReuse,
            sharedOptions,
            questions: (g.questions || []).map((q) => (q.correctKey && !keys.has(q.correctKey) ? { ...q, correctKey: null } : q)),
          };
        }
        return { ...hydrateParsedGroup(parsed), id: g.id };
      })
    );
    if (index === 0 && suggestedStart && Number(draftStart) === 1) setDraftStart(suggestedStart);
    setPasteGroupId(null);
  };

  // ===== Giao diện (theo bản thiết kế đã chốt 06/12/2026) =====
  const [activeQuestionId, setActiveQuestionId] = React.useState(null);

  /** Ô số câu ở đầu cột: đúng / sai / đang làm / đã trả lời / chưa làm */
  const chips = React.useMemo(
    () =>
      groups.flatMap((g) =>
        (g.questions || []).filter((q) => !isExampleQuestion(q)).map((q) => {
          const r = results[q.id];
          const status = r
            ? r.correct
              ? 'ok'
              : 'bad'
            : isAnswered(g, answers[q.id])
            ? 'answered'
            : activeQuestionId === q.id
            ? 'current'
            : 'empty';
          return { id: q.id, label: numberLabel(numbering.byQuestion[q.id]), status };
        })
      ),
    [groups, results, answers, numbering, activeQuestionId]
  );

  const jumpTo = (id) => {
    setActiveQuestionId(id);
    document.getElementById(`rq-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const chipTone = {
    ok: 'border-[1.5px] border-emerald-700 text-emerald-700 bg-white',
    bad: 'border-[1.5px] border-red-700 text-red-700 bg-white',
    answered: 'border border-slate-900 bg-slate-900 text-white',
    current: 'border-[1.5px] border-slate-900 text-slate-900 bg-white',
    empty: 'border border-dashed border-slate-300 text-slate-400 bg-white',
  };
  const chipTitle = { ok: 'Đúng', bad: 'Sai', current: 'Đang làm', answered: 'Đã trả lời', empty: 'Chưa làm' };

  const iconBtn =
    'w-8 h-8 max-sm:w-10 max-sm:h-10 rounded-[10px] border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-slate-900 cursor-pointer shrink-0 transition-colors';

  const errorCount = Object.keys(errors.groupErrors).length + Object.keys(errors.questionErrors).length;
  const missingAnswers = editing ? countMissingAnswers(draftGroups) : 0;

  const header = editing ? (
    <div className="flex items-center gap-2 min-h-[34px]">
      <div className="flex-1 min-w-0 flex flex-col">
        <span className="font-headline font-extrabold text-[15px] text-slate-900 leading-tight">Soạn câu hỏi</span>
        <span className="text-[11px] text-slate-500 truncate leading-tight">
          {passage?.title || 'Bài đọc'} · {dirty ? 'chưa lưu' : 'chưa có thay đổi'}
        </span>
      </div>
      <button
        type="button"
        onClick={cancelEditing}
        disabled={saving}
        className="h-[34px] max-sm:h-10 px-3 rounded-[10px] text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
      >
        Hủy
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="h-[34px] max-sm:h-10 px-3.5 rounded-[10px] bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
      >
        {saving ? (
          <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        ) : (
          <span className="material-symbols-outlined text-[15px]">check</span>
        )}
        Lưu
      </button>
    </div>
  ) : (
    <div className="flex items-center gap-2 min-h-[34px]">
      <span className="font-headline font-extrabold text-[15px] text-slate-900 flex-1">Câu hỏi</span>
      <div className="flex p-[3px] bg-slate-100 rounded-[10px]">
        <span className="h-7 max-sm:h-9 px-3 rounded-lg bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] text-xs font-bold text-crimson-primary inline-flex items-center">
          Luyện tập
        </span>
        <button
          type="button"
          disabled
          title="Chế độ Thi thử có đồng hồ sẽ có ở bản sau"
          className="h-7 max-sm:h-9 px-3 rounded-lg text-xs font-semibold text-slate-400 cursor-not-allowed"
        >
          Thi thử
        </button>
      </div>
      <button type="button" onClick={startEditing} className={iconBtn} title="Soạn câu hỏi" aria-label="Soạn câu hỏi">
        <span className="material-symbols-outlined text-[17px]">edit</span>
      </button>
      {onHidePanel && (
        <button type="button" onClick={onHidePanel} className={`${iconBtn} max-xl:hidden`} title="Ẩn cột câu hỏi" aria-label="Ẩn cột câu hỏi">
          <span className="material-symbols-outlined text-[17px]">right_panel_close</span>
        </button>
      )}
    </div>
  );

  const typeCards = [
    { type: 'MULTIPLE_CHOICE', mark: 'ABC', hint: 'Chọn 1 hoặc nhiều đáp án A–D' },
    { type: 'GAP_FILL', mark: '___', hint: 'Câu hoặc đoạn văn có chỗ trống' },
    { type: 'HEADINGS', mark: 'i→A', label: 'Ghép tiêu đề', hint: `Matching Headings, tạo sẵn ${paragraphCount || 'các'} đoạn` },
    { type: 'MATCHING', mark: 'A→1', hint: 'Thông tin, đặc điểm, nối nửa câu' },
    { type: 'TRUE_FALSE_NOT_GIVEN', mark: 'T/F', hint: 'Hoặc Yes / No / Not Given' },
  ];

  const stepStart = (delta) => {
    setDraftStart((prev) => Math.max(1, Math.min(999, (Number(prev) || 1) + delta)));
    setDirty(true);
  };

  const progressNav = !editing && (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => jumpTo(c.id)}
          title={`Câu ${c.label}: ${chipTitle[c.status]}`}
          aria-label={`Đến câu ${c.label}, ${chipTitle[c.status]}`}
          className={`min-w-[30px] h-[30px] max-sm:min-w-9 max-sm:h-9 px-1 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${chipTone[c.status]}`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );

  const body = editing ? (
    <div className="flex flex-col gap-[18px]">
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-200">
        <label htmlFor={`start-no-${passageId}`} className="flex-1 flex flex-col gap-0.5 min-w-0">
          <span className="text-xs font-bold text-slate-900">Số câu bắt đầu</span>
          <span className="text-[11px] text-slate-500">Ví dụ Passage 2 bắt đầu từ câu 14</span>
        </label>
        <div className="flex items-center rounded-[10px] border border-slate-200 overflow-hidden shrink-0">
          <button type="button" onClick={() => stepStart(-1)} aria-label="Giảm số câu bắt đầu" className="w-8 h-[34px] max-sm:w-10 max-sm:h-11 bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer text-base">
            −
          </button>
          <input
            id={`start-no-${passageId}`}
            type="number"
            min={1}
            max={999}
            value={draftStart}
            onChange={(e) => {
              setDraftStart(e.target.value === '' ? '' : Number(e.target.value));
              setDirty(true);
            }}
            className="w-11 h-[34px] max-sm:h-11 border-x border-slate-200 text-center text-sm font-bold text-slate-900 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none max-sm:text-base"
          />
          <button type="button" onClick={() => stepStart(1)} aria-label="Tăng số câu bắt đầu" className="w-8 h-[34px] max-sm:w-10 max-sm:h-11 bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer text-base">
            +
          </button>
        </div>
      </div>

      {/* [READING] Nhãn đoạn trong bài đọc — cần cho đề ghép tiêu đề / ghép thông tin theo đoạn */}
      <label className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-200 cursor-pointer">
        <span className="flex-1 flex flex-col gap-0.5 min-w-0">
          <span className="text-xs font-bold text-slate-900">Đánh nhãn đoạn A, B, C… trong bài đọc</span>
          <span className="text-[11px] text-slate-500">
            {paragraphCount > 0 ? `Bài đọc có ${paragraphCount} đoạn (A–${String.fromCharCode(64 + Math.min(paragraphCount, 26))})` : 'Bài đọc chưa có đoạn văn'}
          </span>
        </span>
        <input
          type="checkbox"
          checked={draftParagraphLabels}
          onChange={(e) => {
            setDraftParagraphLabels(e.target.checked);
            setDirty(true);
          }}
          className="accent-crimson-primary w-4 h-4 shrink-0"
        />
      </label>

      {serverError && (
        <p className="text-xs font-semibold text-red-700 rounded-xl border border-red-700 px-3 py-2">{serverError}</p>
      )}

      {draftGroups.map((g, i) => (
        <QuestionGroupEditor
          key={g.id}
          group={g}
          index={i}
          total={draftGroups.length}
          groupRange={draftNumbering.byGroup[g.id]}
          numbering={draftNumbering.byQuestion}
          errors={errors}
          onChange={(next) => updateDraft((prev) => prev.map((x) => (x.id === g.id ? next : x)))}
          onMove={(dir) => moveGroup(i, dir)}
          onDelete={() => deleteGroup(g, i)}
          onPaste={() => setPasteGroupId(g.id)}
          paragraphCount={paragraphCount}
        />
      ))}

      {draftGroups.length < LIMITS.MAX_GROUPS &&
        (showTypeMenu || draftGroups.length === 0 ? (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <span className="font-headline font-extrabold text-[13px] text-slate-900">Thêm nhóm câu hỏi</span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {draftGroups.length}/{LIMITS.MAX_GROUPS} nhóm
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {typeCards.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => addGroup(t.type)}
                  className="text-left p-3 rounded-xl border border-slate-200 bg-white hover:border-crimson-primary/50 flex flex-col gap-2 cursor-pointer transition-colors"
                >
                  <span className="w-[30px] h-[30px] rounded-[9px] border border-slate-200 flex items-center justify-center font-headline text-[11px] font-extrabold text-crimson-primary">
                    {t.mark}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-bold text-slate-900">{t.label || QUESTION_TYPE_LABELS[t.type]}</span>
                    <span className="text-[11px] leading-snug text-slate-500">{t.hint}</span>
                  </span>
                </button>
              ))}
            </div>
            {draftGroups.length > 0 && (
              <button type="button" onClick={() => setShowTypeMenu(false)} className="self-start text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer">
                Đóng
              </button>
            )}
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setShowTypeMenu(true)}
            className="h-10 max-sm:h-11 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 hover:text-crimson-primary hover:border-crimson-primary/40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            Thêm nhóm câu hỏi
          </button>
        ))}
    </div>
  ) : (
    <div className="flex flex-col gap-[22px]">
      {groups.map((g) => (
        <QuestionGroupView
          key={g.id}
          group={g}
          groupRange={numbering.byGroup[g.id]}
          numbering={numbering.byQuestion}
          answers={answers}
          results={results}
          activeQuestionId={activeQuestionId}
          onActivate={setActiveQuestionId}
          onAnswer={(id, v) => {
            setActiveQuestionId(id);
            setAnswer(id, v);
            onStopEvidenceMode?.();
          }}
          onCheckGroup={() => check((g.questions || []).map((q) => q.id))}
          evidenceByQuestion={evidenceByQuestion}
          armedEvidence={armedEvidence}
          focusedEvidence={focusedEvidence}
          onToggleEvidenceMode={onToggleEvidenceMode}
          onReviewEvidence={onReviewEvidence}
          onClearEvidence={onClearEvidence}
        />
      ))}
    </div>
  );

  const footer = editing ? (
    <div className="flex items-center gap-2">
      {errorCount === 0 && !errors.first && missingAnswers > 0 ? (
        <span className="flex-1 text-xs font-semibold text-slate-500">
          {missingAnswers} câu chưa có đáp án — vẫn lưu được, cần đủ đáp án khi chia sẻ
        </span>
      ) : errorCount > 0 || errors.first ? (
        <>
          <span className="material-symbols-outlined text-[16px] text-red-700">error</span>
          <span className="flex-1 text-xs font-semibold text-red-700">
            {errorCount > 0 ? `${errorCount} lỗi cần sửa trước khi lưu` : errors.first}
          </span>
        </>
      ) : (
        <span className="flex-1" />
      )}
      <span className="text-[11px] text-slate-400 max-sm:hidden">Ctrl/Cmd + S để lưu, Esc để hủy</span>
    </div>
  ) : (
    <div className="flex items-center gap-2.5">
      <div className="flex-1 flex flex-col">
        <span className="text-[11px] font-semibold text-slate-500">Điểm hiện tại</span>
        <span className="font-headline font-extrabold text-lg text-slate-900 tabular-nums leading-tight">
          {score.points} / {score.maxPoints || 0}
        </span>
      </div>
      {(answeredCount > 0 || checked.length > 0) && (
        <button
          type="button"
          onClick={reset}
          className="h-[38px] max-sm:h-11 px-3 rounded-[11px] text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          Làm lại
        </button>
      )}
      {checked.length < gradableCount && (
        <button
          type="button"
          onClick={checkAll}
          disabled={answeredCount === 0}
          className="h-[38px] max-sm:h-11 px-4 rounded-[11px] bg-crimson-primary hover:bg-crimson-dark text-white text-[13px] font-bold shadow-[0_1px_2px_rgba(227,30,36,0.3)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Kiểm tra tất cả
        </button>
      )}
    </div>
  );

  return (
    <div className={`flex flex-col bg-white ${scrollable ? 'h-full min-h-0' : ''}`}>
      <div className="shrink-0 px-[18px] py-3.5 sm:py-4 max-sm:px-3.5 max-sm:py-3 border-b border-slate-200/80 bg-white">
        {header}
      </div>
      {progressNav && (
        <div
          className={`shrink-0 px-[18px] py-3 max-sm:px-3.5 border-b border-slate-200/70 bg-white ${
            scrollable ? '' : 'sticky top-0 z-10'
          }`}
        >
          {progressNav}
        </div>
      )}
      <div className={`p-[18px] max-sm:p-3.5 ${scrollable ? 'flex-1 min-h-0 overflow-y-auto' : ''}`}>{body}</div>
      {/* Chân cột: điểm và nút kiểm tra (làm bài) / số lỗi (soạn) — dính đáy trên màn hình nhỏ */}
      <div className="shrink-0 px-[18px] py-3 max-sm:px-3.5 max-sm:pb-4 border-t border-slate-200 bg-white max-xl:sticky max-xl:bottom-0 max-xl:z-10">{footer}</div>
      {pasteGroup && (
        <PasteQuestionsDialog
          type={pasteGroup.type}
          listId={listId}
          passageId={passageId}
          onClose={() => setPasteGroupId(null)}
          onParsed={handleParsed}
        />
      )}
    </div>
  );
}
