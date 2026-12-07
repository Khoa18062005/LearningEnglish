// [READING] Form soạn một nhóm câu hỏi — zdocument/reading.md mục 4, 7.3
// Giao diện theo bản thiết kế đã chốt 06/12/2026 (canvas "Lexicon - Thiết kế lại cột câu hỏi Reading")
import React from 'react';
import { numberLabel, QUESTION_TYPE_LABELS, tfngLabel, TFNG_VALUES } from '../../utils/readingGrader';
import {
  BLANK_TOKEN,
  createQuestion,
  defaultTfngInstruction,
  isDefaultTfngInstruction,
  keyAt,
  LIMITS,
  matchingShortage,
  paragraphQuestions,
  rekeyOptions,
  rekeySharedOptions,
} from './questionModel';

const inputCls =
  'w-full min-w-0 h-[34px] max-sm:h-11 px-2.5 rounded-[9px] border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-crimson-primary max-sm:text-base';
const autoFieldCls =
  'w-full min-w-0 min-h-[34px] max-sm:min-h-11 px-2.5 py-[7px] max-sm:py-[10px] rounded-[9px] border border-slate-200 bg-white text-[13px] leading-[1.4] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-crimson-primary resize-none overflow-hidden block max-sm:text-base';
const areaCls =
  'w-full px-2.5 py-2 rounded-[10px] border border-slate-200 bg-white text-[12.5px] leading-normal text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-crimson-primary resize-none max-sm:text-base';
const fieldLabel = 'text-[11px] font-semibold text-slate-500 shrink-0';

/** Ô nhập tự xuống dòng và giãn chiều cao theo nội dung để người soạn luôn đọc được đầy đủ câu hỏi / đáp án */
function AutoTextarea({ value, onChange, className = '', allowNewline = false, ...props }) {
  const ref = React.useRef(null);

  const syncHeight = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  React.useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e)}
      onKeyDown={(e) => {
        if (!allowNewline && e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
        }
      }}
      className={className || autoFieldCls}
      {...props}
    />
  );
}

const IconTrash = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-[15px] h-[15px]" aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
  </svg>
);
const IconPlus = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className={className} aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const deleteBtnCls =
  'w-[30px] h-[30px] max-sm:w-10 max-sm:h-10 shrink-0 rounded-lg flex items-center justify-center text-slate-400 hover:text-crimson-primary hover:bg-slate-50 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed';

function Segmented({ value, options, onChange }) {
  return (
    <div className="inline-flex p-[3px] rounded-[10px] bg-slate-100 self-start">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`h-[26px] max-sm:h-9 px-2.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
            value === o.value ? 'bg-white text-slate-900 font-bold shadow-[0_1px_2px_rgba(15,23,42,0.08)]' : 'text-slate-500 font-semibold hover:text-slate-800'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Nút chọn đáp án đúng nhỏ: tô nền xanh lá khi được chọn */
function AnswerChip({ active, onClick, children, round = false, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`h-7 max-sm:h-10 min-w-7 px-2.5 text-[10.5px] font-bold cursor-pointer shrink-0 transition-colors ${round ? 'rounded-full px-0 w-7 max-sm:w-10' : 'rounded-lg'} ${
        active
          ? 'border border-emerald-700 bg-emerald-700 text-white'
          : 'border border-slate-200 text-slate-500 bg-white hover:border-slate-400'
      }`}
    >
      {children}
    </button>
  );
}

/** Danh sách ô nhập có thêm/xóa — dùng cho đáp án trắc nghiệm, đáp án chấp nhận và lựa chọn dùng chung */
function OptionRows({ items, onChange, onRemove, onAdd, max, min = 1, addLabel, renderKey, placeholder }) {
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, i) => (
        <div key={item.key ?? i} className="flex items-start gap-1.5">
          {renderKey ? <div className="pt-[3px] max-sm:pt-0.5 shrink-0">{renderKey(item, i)}</div> : null}
          <AutoTextarea
            value={item.text ?? ''}
            onChange={(e) => onChange(i, e.target.value)}
            placeholder={placeholder}
            className={`${autoFieldCls} flex-1`}
          />
          <button type="button" onClick={() => onRemove(i)} disabled={items.length <= min} className={`${deleteBtnCls} mt-[2px] max-sm:mt-0.5`} aria-label="Xóa dòng">
            <IconTrash />
          </button>
        </div>
      ))}
      {items.length < max && (
        <button
          type="button"
          onClick={onAdd}
          className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-crimson-primary cursor-pointer py-1"
        >
          <IconPlus />
          {addLabel}
        </button>
      )}
    </div>
  );
}

/** Một câu trong form: số câu + ô đề bài, phần đáp án, phần giải thích thu gọn và nút thao tác */
function QuestionRow({ question, range, index, count, error, onMove, onRemove, onChangeField, promptInput, children }) {
  const [showExtra, setShowExtra] = React.useState(Boolean(question.explanation || question.evidenceQuote));
  return (
    <div className={`rounded-xl p-2.5 flex flex-col gap-2 bg-white ${error ? 'border border-red-700' : 'border border-slate-200'}`}>
      <div className="flex items-start gap-2">
        <span
          className={`mt-[5px] max-sm:mt-2.5 min-w-6 h-6 px-1 rounded-[7px] text-[11px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
            question.example ? 'border border-slate-300 text-slate-500 bg-white' : 'bg-slate-900 text-white'
          }`}
          title={question.example ? 'Câu ví dụ: không đánh số, không tính điểm' : undefined}
        >
          {question.example ? 'VD' : numberLabel(range)}
        </span>
        {promptInput}
      </div>
      {/* Đáp án thẳng hàng với ô số câu bên trái */}
      <div className="flex flex-col gap-2">{children}</div>
      {showExtra && (
        <div className="flex flex-col gap-1.5">
          <textarea
            rows={2}
            value={question.explanation || ''}
            onChange={(e) => onChangeField('explanation', e.target.value)}
            placeholder="Giải thích vì sao đáp án đúng"
            maxLength={2000}
            className={areaCls}
          />
          <AutoTextarea
            value={question.evidenceQuote || ''}
            onChange={(e) => onChangeField('evidenceQuote', e.target.value)}
            placeholder="Trích nguyên văn câu trong bài đọc làm bằng chứng"
            maxLength={500}
            className={autoFieldCls}
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        {!showExtra ? (
          <button
            type="button"
            onClick={() => setShowExtra(true)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer py-0.5"
          >
            <IconPlus />
            Giải thích và câu bằng chứng
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center shrink-0">
          {count > 1 && (
            <>
              <button type="button" onClick={() => onMove(-1)} disabled={index === 0} className={`${deleteBtnCls} max-sm:hidden`} aria-label="Đưa câu lên">
                <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
              </button>
              <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} className={`${deleteBtnCls} max-sm:hidden`} aria-label="Đưa câu xuống">
                <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
              </button>
            </>
          )}
          <button type="button" onClick={onRemove} disabled={count <= 1} className={deleteBtnCls} aria-label="Xóa câu">
            <IconTrash />
          </button>
        </div>
      </div>
      {error && <p className="text-[11.5px] font-semibold text-red-700">{error}</p>}
    </div>
  );
}

/** Menu "⋯" của nhóm: đưa lên, đưa xuống, xóa nhóm */
function GroupMenu({ index, total, onMove, onDelete }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const item = 'w-full px-3 h-9 max-sm:h-11 flex items-center gap-2 text-left text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
  const run = (fn) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thao tác cho nhóm"
        aria-expanded={open}
        className="w-7 h-7 max-sm:w-10 max-sm:h-10 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 w-44 py-1 rounded-xl border border-slate-200 bg-white shadow-lg">
          <button type="button" onClick={run(() => onMove(-1))} disabled={index === 0} className={`${item} text-slate-700 hover:bg-slate-50`}>
            <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
            Đưa nhóm lên
          </button>
          <button type="button" onClick={run(() => onMove(1))} disabled={index === total - 1} className={`${item} text-slate-700 hover:bg-slate-50`}>
            <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
            Đưa nhóm xuống
          </button>
          <div className="my-1 border-t border-slate-100" />
          <button type="button" onClick={run(onDelete)} className={`${item} text-crimson-primary hover:bg-slate-50`}>
            <IconTrash />
            Xóa nhóm
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * [READING] Chọn đáp án đúng cho câu ghép: thay ô chọn thả xuống của trình duyệt bằng danh sách mở ngay trong form,
 * hiện đủ nội dung lựa chọn, ghi chú lựa chọn đã là đáp án của câu khác — cùng kiểu với chế độ làm bài.
 */
function MatchingKeyPicker({ options, value, usedElsewhere, onChange }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const chosen = options.find((o) => o.key === value);
  // Mở lên trên khi phía dưới không đủ chỗ (câu nằm gần đáy cột)
  const [dropUp, setDropUp] = React.useState(false);
  const toggle = () => {
    if (!open && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 300 && rect.top > spaceBelow);
    }
    setOpen((v) => !v);
  };
  return (
    <div ref={ref} className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={chosen ? `Đáp án đúng: ${chosen.key}` : 'Chọn đáp án đúng'}
        className={`w-full min-h-[34px] max-sm:min-h-11 px-2.5 py-1.5 rounded-[9px] bg-white text-left text-[13px] flex items-center gap-2 cursor-pointer transition-colors ${
          open ? 'border border-crimson-primary' : chosen ? 'border-[1.5px] border-emerald-700' : 'border border-slate-200 hover:border-slate-300'
        }`}
      >
        {chosen ? (
          <>
            <span className="font-bold text-emerald-700 shrink-0">{chosen.key}</span>
            <span className="flex-1 min-w-0 leading-snug text-slate-800">{chosen.text || 'Lựa chọn chưa có nội dung'}</span>
          </>
        ) : (
          <span className="flex-1 text-slate-400">Chọn lựa chọn đúng</span>
        )}
        <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">{open ? 'expand_less' : 'expand_more'}</span>
      </button>
      {open && (
        // Danh sách nổi đè lên nội dung bên dưới, không đẩy form xuống
        <div
          className={`absolute left-0 right-0 z-30 max-h-72 overflow-y-auto overscroll-contain flex flex-col gap-0.5 rounded-[10px] border border-slate-200 bg-white p-1 shadow-lg ${
            dropUp ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="w-full min-h-8 max-sm:min-h-10 px-2 py-1 rounded-lg text-left text-[12px] text-slate-500 hover:bg-slate-50 cursor-pointer"
            >
              Bỏ chọn
            </button>
          )}
          {options.length === 0 && <p className="px-2 py-1.5 text-[12px] text-slate-400">Chưa có lựa chọn nào.</p>}
          {options.map((o) => {
            const selected = o.key === value;
            const usedBy = usedElsewhere[o.key];
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => {
                  onChange(o.key);
                  setOpen(false);
                }}
                className={`w-full min-h-8 max-sm:min-h-10 px-2 py-1.5 rounded-lg text-left text-[12.5px] leading-snug flex items-start gap-2 cursor-pointer transition-colors ${
                  selected ? 'bg-emerald-700 text-white' : usedBy ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-bold w-7 shrink-0">{o.key}</span>
                <span className="flex-1 min-w-0">{o.text || 'Lựa chọn chưa có nội dung'}</span>
                {usedBy && !selected && (
                  <span className="shrink-0 text-[10px] font-bold border border-slate-200 rounded px-1 mt-px">{usedBy}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function QuestionGroupEditor({
  group,
  index,
  total,
  groupRange,
  numbering,
  errors,
  onChange,
  onMove,
  onDelete,
  onPaste,
  paragraphCount = 0,
}) {
  const questions = group.questions || [];
  const set = (patch) => onChange({ ...group, ...patch });
  const setQuestion = (qid, patch) => set({ questions: questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) });
  const moveQuestion = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= questions.length) return;
    const next = [...questions];
    [next[i], next[j]] = [next[j], next[i]];
    set({ questions: next });
  };
  const removeQuestion = (qid) => set({ questions: questions.filter((q) => q.id !== qid) });
  const addQuestion = () => {
    if (questions.length >= LIMITS.MAX_QUESTIONS_PER_GROUP) return;
    const q = createQuestion(group);
    // Trắc nghiệm: câu mới dùng cùng số đáp án với câu trước
    if (group.type === 'MULTIPLE_CHOICE' && questions.length) {
      const n = questions[questions.length - 1].options?.length || 4;
      q.options = Array.from({ length: n }, (_, k) => ({ key: keyAt(k), text: '' }));
    }
    set({ questions: [...questions, q] });
  };

  const promptInputFor = (q) => {
    if (group.type === 'GAP_FILL' && group.layout === 'SUMMARY') {
      return <span className="flex-1 text-xs text-slate-500">Chỗ trống [[{questions.indexOf(q) + 1}]] trong đoạn văn</span>;
    }
    const placeholder =
      group.type === 'MATCHING'
        ? 'Ví dụ: Paragraph B'
        : group.type === 'TRUE_FALSE_NOT_GIVEN'
        ? 'Câu nhận định'
        : group.type === 'GAP_FILL'
        ? `Câu có chỗ trống, ví dụ: Founded by ${BLANK_TOKEN}.`
        : 'Đề bài';
    return (
      <AutoTextarea
        value={q.prompt || ''}
        onChange={(e) => setQuestion(q.id, { prompt: e.target.value })}
        placeholder={placeholder}
        maxLength={1000}
        aria-label="Đề bài"
        allowNewline
        className={`${autoFieldCls} flex-1`}
      />
    );
  };

  const renderAnswer = (q) => {
    if (group.type === 'MULTIPLE_CHOICE') {
      const choiceCount = Number(group.choiceCount) || 1;
      const options = q.options || [];
      const toggleCorrect = (key) => {
        const cur = q.correctKeys || [];
        if (choiceCount === 1) return setQuestion(q.id, { correctKeys: [key] });
        if (cur.includes(key)) return setQuestion(q.id, { correctKeys: cur.filter((k) => k !== key) });
        if (cur.length >= choiceCount) return setQuestion(q.id, { correctKeys: [...cur.slice(1), key] });
        return setQuestion(q.id, { correctKeys: [...cur, key] });
      };
      return (
        <>
          <p className="text-[11px] text-slate-500">Bấm vào ký hiệu để đánh dấu đáp án đúng.</p>
          <OptionRows
            items={options}
            min={LIMITS.MIN_OPTIONS}
            max={LIMITS.MAX_MC_OPTIONS}
            addLabel="Thêm đáp án"
            placeholder="Nội dung đáp án"
            onChange={(i, text) => setQuestion(q.id, { options: options.map((o, k) => (k === i ? { ...o, text } : o)) })}
            onRemove={(i) =>
              onChange({
                ...group,
                questions: questions.map((x) => (x.id === q.id ? rekeyOptions(x, options.filter((_, k) => k !== i)) : x)),
              })
            }
            onAdd={() => setQuestion(q.id, { options: [...options, { key: keyAt(options.length), text: '' }] })}
            renderKey={(o) => {
              const isCorrect = (q.correctKeys || []).includes(o.key);
              return (
                <AnswerChip round active={isCorrect} onClick={() => toggleCorrect(o.key)} title={isCorrect ? 'Đáp án đúng' : 'Đánh dấu là đáp án đúng'}>
                  {o.key}
                </AnswerChip>
              );
            }}
          />
        </>
      );
    }

    if (group.type === 'GAP_FILL') {
      const accepted = (q.acceptedAnswers?.length ? q.acceptedAnswers : ['']).map((text, i) => ({ key: i, text }));
      return (
        <>
          {group.layout !== 'SUMMARY' && !(q.prompt || '').includes(BLANK_TOKEN) && (
            <button
              type="button"
              onClick={() => setQuestion(q.id, { prompt: `${(q.prompt || '').trimEnd()} ${BLANK_TOKEN}`.trimStart() })}
              className="self-start text-[11px] font-semibold text-slate-500 hover:text-crimson-primary cursor-pointer"
            >
              Chèn chỗ trống {BLANK_TOKEN} vào cuối câu
            </button>
          )}
          <span className={fieldLabel}>Đáp án chấp nhận</span>
          <OptionRows
            items={accepted}
            max={LIMITS.MAX_ACCEPTED_ANSWERS}
            addLabel="Thêm cách viết khác"
            placeholder="Ví dụ: 10%"
            onChange={(i, text) => setQuestion(q.id, { acceptedAnswers: accepted.map((a, k) => (k === i ? text : a.text)) })}
            onRemove={(i) => {
              const next = accepted.filter((_, k) => k !== i).map((a) => a.text);
              setQuestion(q.id, { acceptedAnswers: next.length ? next : [''] });
            }}
            onAdd={() => setQuestion(q.id, { acceptedAnswers: [...accepted.map((a) => a.text), ''] })}
          />
        </>
      );
    }

    if (group.type === 'MATCHING') {
      // Không cho dùng lại: lựa chọn đã là đáp án của câu khác (kể cả câu ví dụ) được ghi chú trong danh sách
      const usedElsewhere = {};
      if (!group.allowReuse) {
        questions.forEach((x, xi) => {
          if (x.id !== q.id && x.correctKey && !usedElsewhere[x.correctKey]) {
            usedElsewhere[x.correctKey] = x.example ? 'câu ví dụ' : `câu ${numberLabel(numbering[x.id]) || xi + 1}`;
          }
        });
      }
      return (
        <div className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <span className={`${fieldLabel} pt-2 max-sm:pt-3`}>Đáp án</span>
          <MatchingKeyPicker
            options={group.sharedOptions || []}
            value={q.correctKey || null}
            usedElsewhere={usedElsewhere}
            onChange={(key) => setQuestion(q.id, { correctKey: key })}
          />
        </div>
        {/* Câu ví dụ (Example) của đề: hiện sẵn đáp án cho người làm, không đánh số, không tính điểm */}
        <label className="self-start inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer">
          <input
            type="checkbox"
            checked={q.example === true}
            onChange={(e) => setQuestion(q.id, { example: e.target.checked ? true : undefined })}
            className="accent-crimson-primary w-3.5 h-3.5"
          />
          Câu ví dụ (Example) — hiện sẵn đáp án, không tính điểm
        </label>
        </div>
      );
    }

    if (group.type === 'TRUE_FALSE_NOT_GIVEN') {
      return (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`${fieldLabel} mr-0.5`}>Đáp án</span>
          {TFNG_VALUES.map((v) => (
            <AnswerChip key={v} active={q.correctValue === v} onClick={() => setQuestion(q.id, { correctValue: v })}>
              {tfngLabel(v, group.variant)}
            </AnswerChip>
          ))}
        </div>
      );
    }
    return null;
  };

  const sharedOptions = group.sharedOptions || [];
  const groupError = errors.groupErrors[group.id];

  return (
    <section className={`rounded-[14px] overflow-visible ${groupError ? 'border border-red-700' : 'border border-slate-200'}`}>
      <header className="px-3 py-2.5 bg-slate-50 border-b border-slate-200 rounded-t-[14px] flex items-center justify-between gap-2.5">
        <div className="flex flex-col items-start gap-1 min-w-0 flex-1">
          <span className="text-[13px] font-bold text-slate-900 tabular-nums leading-tight">
            {groupRange && groupRange.to >= groupRange.from ? `Câu ${numberLabel(groupRange, true)}` : `Nhóm ${index + 1}`}
          </span>
          <span className="text-[10px] font-bold tracking-wide uppercase text-crimson-primary border border-border-crimson-tint bg-white rounded-md px-1.5 py-0.5 max-w-full truncate">
            {QUESTION_TYPE_LABELS[group.type]}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onPaste}
            className="h-7 max-sm:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer shrink-0"
            title="Dán văn bản đề để tự tách câu hỏi"
          >
            <span className="material-symbols-outlined text-[14px]">content_paste</span>
            Dán nhanh
          </button>
          <GroupMenu index={index} total={total} onMove={onMove} onDelete={onDelete} />
        </div>
      </header>

      <div className="p-3 flex flex-col gap-2.5">
        {/* Tùy chọn theo dạng */}
        {group.type === 'MULTIPLE_CHOICE' && (
          <div className="flex items-center gap-2">
            <span className={fieldLabel}>Số đáp án cần chọn</span>
            <Segmented
              value={Number(group.choiceCount) || 1}
              options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
              onChange={(n) =>
                onChange({
                  ...group,
                  choiceCount: n,
                  questions: questions.map((q) => ({ ...q, correctKeys: (q.correctKeys || []).slice(0, n) })),
                })
              }
            />
          </div>
        )}

        {group.type === 'GAP_FILL' && (
          <div className="flex items-center gap-2 flex-wrap">
            <Segmented
              value={group.layout || 'SENTENCES'}
              options={[
                { value: 'SENTENCES', label: 'Từng câu' },
                { value: 'SUMMARY', label: 'Đoạn văn' },
              ]}
              onChange={(layout) => set({ layout })}
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              Tối đa
              <input
                type="number"
                min={1}
                max={LIMITS.MAX_WORD_LIMIT}
                value={group.wordLimit ?? ''}
                onChange={(e) => set({ wordLimit: e.target.value === '' ? null : Number(e.target.value) })}
                placeholder="–"
                className={`${inputCls} !w-12 text-center`}
              />
              từ
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(group.allowNumber)}
                onChange={(e) => set({ allowNumber: e.target.checked })}
                className="accent-crimson-primary w-4 h-4"
              />
              và/hoặc một số
            </label>
          </div>
        )}

        {group.type === 'MATCHING' && (
          <div className="flex items-center gap-2 flex-wrap">
            <Segmented
              value={group.keyStyle || 'LETTER'}
              options={[
                { value: 'LETTER', label: 'A, B, C' },
                { value: 'ROMAN', label: 'i, ii, iii' },
              ]}
              onChange={(style) => onChange(rekeySharedOptions(group, sharedOptions, style))}
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(group.allowReuse)}
                onChange={(e) => set({ allowReuse: e.target.checked })}
                className="accent-crimson-primary w-4 h-4"
              />
              Cho dùng một lựa chọn nhiều lần
            </label>
          </div>
        )}

        {group.type === 'TRUE_FALSE_NOT_GIVEN' && (
          <Segmented
            value={group.variant || 'TFNG'}
            options={[
              { value: 'TFNG', label: 'True / False' },
              { value: 'YNNG', label: 'Yes / No' },
            ]}
            onChange={(variant) => {
              const patch = { variant };
              if (isDefaultTfngInstruction(group.instruction)) {
                patch.instruction = defaultTfngInstruction(variant);
              }
              set(patch);
            }}
          />
        )}

        <input
          type="text"
          value={group.title || ''}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={`Tiêu đề nhóm (để trống: Questions ${numberLabel(groupRange, true)})`}
          maxLength={200}
          aria-label="Tiêu đề nhóm"
          className={inputCls}
        />
        <div className="flex flex-col gap-1">
          <AutoTextarea
            allowNewline
            rows={group.type === 'TRUE_FALSE_NOT_GIVEN' ? 4 : 2}
            value={group.instruction || ''}
            onChange={(e) => set({ instruction: e.target.value })}
            placeholder={
              group.type === 'TRUE_FALSE_NOT_GIVEN'
                ? defaultTfngInstruction(group.variant)
                : 'Hướng dẫn của nhóm'
            }
            maxLength={1000}
            aria-label="Hướng dẫn của nhóm"
            className={`${areaCls} overflow-hidden`}
          />
          {group.type === 'TRUE_FALSE_NOT_GIVEN' &&
            String(group.instruction || '').trim() !== defaultTfngInstruction(group.variant) && (
              <button
                type="button"
                onClick={() => set({ instruction: defaultTfngInstruction(group.variant) })}
                className="self-start text-[11px] font-semibold text-slate-500 hover:text-crimson-primary cursor-pointer"
              >
                Điền mẫu hướng dẫn chuẩn ({group.variant === 'YNNG' ? 'Yes / No' : 'True / False'})
              </button>
            )}
        </div>

        {group.type === 'GAP_FILL' && group.layout === 'SUMMARY' && (
          <div className="flex flex-col gap-1.5">
            <textarea
              rows={5}
              value={group.content || ''}
              onChange={(e) => set({ content: e.target.value })}
              placeholder="The project began in [[1]] and was funded by [[2]] ..."
              maxLength={5000}
              aria-label="Đoạn văn có chỗ trống"
              className={areaCls}
            />
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">[[1]], [[2]]… là chỗ trống ứng với câu 1, 2… của nhóm.</p>
              <button
                type="button"
                onClick={() => {
                  const next = (String(group.content || '').match(/\[\[\d{1,2}\]\]/g) || []).length + 1;
                  set({ content: `${(group.content || '').trimEnd()} [[${next}]]`.trimStart() });
                }}
                className="shrink-0 h-7 max-sm:h-10 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Chèn chỗ trống
              </button>
            </div>
          </div>
        )}

        {group.type === 'MATCHING' && (
          <div className="rounded-xl border border-slate-200 p-2.5 flex flex-col gap-2">
            <input
              type="text"
              value={group.optionsTitle || ''}
              onChange={(e) => set({ optionsTitle: e.target.value })}
              placeholder="Tên danh sách, ví dụ: List of Headings"
              maxLength={200}
              aria-label="Tên danh sách lựa chọn"
              className={inputCls}
            />
            <OptionRows
              items={sharedOptions}
              min={LIMITS.MIN_OPTIONS}
              max={LIMITS.MAX_SHARED_OPTIONS}
              addLabel="Thêm lựa chọn"
              placeholder="Nội dung lựa chọn"
              onChange={(i, text) => set({ sharedOptions: sharedOptions.map((o, k) => (k === i ? { ...o, text } : o)) })}
              onRemove={(i) => onChange(rekeySharedOptions(group, sharedOptions.filter((_, k) => k !== i)))}
              onAdd={() => set({ sharedOptions: [...sharedOptions, { key: keyAt(sharedOptions.length, group.keyStyle), text: '' }] })}
              renderKey={(o) => <span className="w-7 text-xs font-bold text-slate-900 text-center shrink-0">{o.key}</span>}
            />
          </div>
        )}

        {/* [READING] Nhắc khi số lựa chọn không đủ cho số câu (đề ghép không cho dùng lại) */}
        {group.type === 'MATCHING' && matchingShortage(group) > 0 && (
          <p className="text-[11.5px] font-semibold text-amber-700">
            Danh sách có {sharedOptions.length} lựa chọn cho {questions.length} câu mà không cho dùng lại — thêm ít nhất{' '}
            {matchingShortage(group)} lựa chọn (đề ghép tiêu đề thường có nhiều tiêu đề hơn số đoạn).
          </p>
        )}

        {/* [READING] Tạo nhanh các câu "Paragraph A, B, …" theo số đoạn của bài đọc */}
        {group.type === 'MATCHING' && paragraphCount > 0 && (
          <button
            type="button"
            onClick={() => {
              const examples = questions.filter((x) => x.example === true);
              set({ questions: [...examples, ...paragraphQuestions(group, paragraphCount).slice(examples.length)] });
            }}
            className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-crimson-primary cursor-pointer"
            title="Thay các câu hiện có bằng Paragraph A, B, … theo số đoạn của bài đọc"
          >
            <IconPlus />
            Tạo câu Paragraph A–{String.fromCharCode(64 + Math.min(paragraphCount, 26))} theo {paragraphCount} đoạn của bài đọc
          </button>
        )}

        {groupError && <p className="text-[11.5px] font-semibold text-red-700">{groupError}</p>}

        {questions.map((q, i) => (
          <QuestionRow
            key={q.id}
            question={q}
            index={i}
            count={questions.length}
            range={numbering[q.id]}
            error={errors.questionErrors[q.id]}
            onChangeField={(field, value) => setQuestion(q.id, { [field]: value })}
            onMove={(dir) => moveQuestion(i, dir)}
            onRemove={() => removeQuestion(q.id)}
            promptInput={promptInputFor(q)}
          >
            {renderAnswer(q)}
          </QuestionRow>
        ))}

        {questions.length < LIMITS.MAX_QUESTIONS_PER_GROUP && (
          <button
            type="button"
            onClick={addQuestion}
            className="h-9 max-sm:h-11 rounded-[10px] border border-dashed border-slate-300 bg-white text-xs font-bold text-slate-600 hover:text-crimson-primary hover:border-crimson-primary/40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <IconPlus className="w-3.5 h-3.5" />
            Thêm câu
          </button>
        )}
      </div>
    </section>
  );
}
