// [READING] Hiển thị một nhóm câu hỏi ở chế độ làm bài (Luyện tập) — zdocument/reading.md mục 4, 7.2
// Giao diện theo bản thiết kế đã chốt 06/12/2026 (canvas "Lexicon - Thiết kế lại cột câu hỏi Reading")
import React from 'react';
import {
  choiceCountOf,
  countWords,
  hasAnswerKey,
  numberLabel,
  tfngLabel,
  TFNG_VALUES,
} from '../../utils/readingGrader';
import { BLANK_TOKEN } from './questionModel';

const NUMBER_WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN'];

/** Ô số câu: nền đen giống chế độ soạn; sau khi kiểm tra tô xanh lá (đúng) hoặc đỏ (sai) */
function QuestionNumber({ range, result }) {
  const tone = result
    ? result.correct
      ? 'border border-emerald-700 bg-emerald-700 text-white'
      : 'border border-red-700 bg-red-700 text-white'
    : 'border border-slate-900 bg-slate-900 text-white';
  return (
    <span
      className={`min-w-[26px] h-[26px] px-1.5 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${tone}`}
    >
      {numberLabel(range)}
    </span>
  );
}

const IconCheck = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const IconX = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

/** Kết quả + đáp án đúng + giải thích, ngăn với phần trên bằng đường nét đứt */
function Feedback({ result, correctText, question }) {
  if (!result) return null;
  const partial = !result.correct && result.maxPoints > 1 && result.points > 0;
  return (
    <div className="flex gap-2 items-start pt-2 border-t border-dashed border-slate-200">
      {result.correct ? (
        <IconCheck className="w-4 h-4 mt-px shrink-0 text-emerald-700" />
      ) : (
        <IconX className="w-4 h-4 mt-px shrink-0 text-red-700" />
      )}
      <div className="text-xs leading-relaxed text-slate-600 space-y-1 min-w-0">
        <p>
          <span className={`font-bold ${result.correct ? 'text-emerald-700' : 'text-red-700'}`}>
            {result.correct ? 'Đúng.' : partial ? `Đúng ${result.points}/${result.maxPoints}.` : 'Sai'}
            {!result.correct && correctText ? ` — đáp án ${correctText}.` : ''}
          </span>
          {question.explanation ? <span className="whitespace-pre-line"> {question.explanation}</span> : null}
        </p>
        {question.evidenceQuote && <p className="italic text-slate-500">“{question.evidenceQuote}”</p>}
      </div>
    </div>
  );
}

/** Nút đánh dấu / xem lại dẫn chứng trong bài đọc của từng câu hỏi */
function EvidenceControl({
  label,
  hasEvidence = false,
  isArmed = false,
  isFocused = false,
  onArm,
  onReview,
  onClear,
  compact = false,
}) {
  if (isArmed) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onArm?.();
        }}
        title="Đang ở chế độ đánh dấu dẫn chứng — bấm để kết thúc"
        className="h-[30px] max-sm:h-9 px-2.5 rounded-[9px] border border-crimson-primary bg-crimson-primary text-white text-[11.5px] font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
      >
        <span className="material-symbols-outlined text-[15px]">ink_highlighter</span>
        <span>{compact ? `Câu ${label} · Xong` : 'Đang chọn · Xong'}</span>
      </button>
    );
  }

  if (hasEvidence) {
    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClear?.();
          }}
          title="Xóa dẫn chứng câu này"
          aria-label="Xóa dẫn chứng câu này"
          className="w-6 h-6 max-sm:w-8 max-sm:h-8 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-surface-crimson-subtle flex items-center justify-center cursor-pointer transition-colors"
        >
          <span className="material-symbols-outlined text-[14px]">close</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReview?.();
          }}
          title={
            isFocused
              ? 'Đang hiện dẫn chứng (có thể bôi đen thêm đoạn mới) — bấm để ẩn'
              : 'Ấn để hiện và cuộn tới phần dẫn chứng trong bài đọc'
          }
          className={`h-[30px] max-sm:h-9 px-2.5 rounded-[9px] border text-[11.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors focus:outline-none ${
            isFocused
              ? 'border-crimson-primary bg-crimson-primary text-white shadow-2xs'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          <span className="material-symbols-outlined text-[15px]">
            {isFocused ? 'visibility_off' : 'ink_highlighter'}
          </span>
          <span>
            {compact ? (isFocused ? `Ẩn Câu ${label}` : `Câu ${label}`) : isFocused ? 'Ẩn dẫn chứng' : 'Xem dẫn chứng'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onArm?.();
      }}
      title="Đánh dấu đoạn văn làm dẫn chứng cho câu hỏi này"
      className="h-[30px] max-sm:h-9 px-2.5 rounded-[9px] border border-slate-200 bg-white text-[11.5px] font-bold text-slate-700 hover:border-slate-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
    >
      <span className="material-symbols-outlined text-[15px]">ink_highlighter</span>
      <span>{compact ? `Câu ${label}` : 'Dẫn chứng'}</span>
    </button>
  );
}

/** Khung chung của một câu: viền đậm khi đang làm */
function QuestionCard({ question, range, result, active, onFocus, children, leftMeta, evidenceControl, footer }) {
  const showActionRow = Boolean(leftMeta || evidenceControl);
  return (
    <div
      id={`rq-${question.id}`}
      onFocusCapture={onFocus}
      onPointerDown={onFocus}
      className={`rounded-[14px] p-3 flex flex-col gap-2.5 bg-white scroll-mt-4 transition-shadow ${
        active && !result ? 'border border-slate-900 shadow-[0_0_0_3px_rgba(15,23,42,0.06)]' : 'border border-slate-200'
      }`}
    >
      <div className="flex gap-2.5 items-start">
        <QuestionNumber range={range} result={result} />
        <div className="flex-1 min-w-0 pt-[3px] text-[13.5px] max-sm:text-sm leading-relaxed text-slate-900">{question.__prompt}</div>
      </div>
      {children}
      {showActionRow && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {leftMeta ? <div className="flex items-center gap-2 min-w-0">{leftMeta}</div> : <span />}
          {evidenceControl ? <div className="flex items-center gap-2 ml-auto">{evidenceControl}</div> : null}
        </div>
      )}
      {footer}
    </div>
  );
}

function MultipleChoice({ group, question, answer, result, onAnswer, cardProps, evidenceControl }) {
  const choiceCount = choiceCountOf(group);
  const selected = Array.isArray(answer) ? answer : [];
  const correctKeys = question.correctKeys || [];
  const toggle = (key) => {
    if (result) return;
    if (choiceCount === 1) return onAnswer([key]);
    if (selected.includes(key)) return onAnswer(selected.filter((k) => k !== key));
    if (selected.length >= choiceCount) return undefined; // chặn chọn quá số lượng
    return onAnswer([...selected, key]);
  };
  return (
    <QuestionCard
      {...cardProps}
      question={{ ...question, __prompt: <span className="whitespace-pre-line">{question.prompt}</span> }}
      result={result}
      leftMeta={
        !result && choiceCount > 1 ? (
          <span className="text-[11px] text-slate-500">
            Chọn {choiceCount} ({selected.length}/{choiceCount})
          </span>
        ) : null
      }
      evidenceControl={evidenceControl}
      footer={result ? <Feedback result={result} correctText={correctKeys.join(', ')} question={question} /> : null}
    >
      <div className="flex flex-col gap-1.5">
        {(question.options || []).map((o) => {
          const isSelected = selected.includes(o.key);
          const isCorrect = correctKeys.includes(o.key);
          // Bố cục giống chế độ soạn: vòng tròn ký hiệu bên trái (thẳng hàng ô số câu), nội dung trong ô viền bên phải
          let box = isSelected ? 'border-[1.5px] border-crimson-primary text-slate-900' : 'border border-slate-200 text-slate-700 group-hover:border-slate-300';
          let badge = isSelected ? 'border border-crimson-primary bg-crimson-primary text-white' : 'border border-slate-300 bg-white text-slate-500 group-hover:border-slate-400';
          if (result) {
            if (isCorrect) {
              box = 'border-[1.5px] border-emerald-700 text-slate-900';
              badge = 'border border-emerald-700 bg-emerald-700 text-white';
            } else if (isSelected) {
              box = 'border-[1.5px] border-red-700 text-slate-700';
              badge = 'border border-red-700 bg-red-700 text-white';
            } else {
              box = 'border border-slate-200 text-slate-400';
              badge = 'border border-slate-200 bg-white text-slate-400';
            }
          }
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => toggle(o.key)}
              aria-pressed={isSelected}
              className={`group w-full flex items-center gap-2 text-left ${result ? 'cursor-default' : 'cursor-pointer'}`}
            >
              <span
                className={`w-7 h-7 max-sm:w-9 max-sm:h-9 shrink-0 flex items-center justify-center text-[10.5px] font-bold transition-colors ${
                  choiceCount === 1 ? 'rounded-full' : 'rounded-lg'
                } ${badge}`}
              >
                {o.key}
              </span>
              <span
                className={`flex-1 min-w-0 min-h-[34px] max-sm:min-h-11 flex items-center px-2.5 py-1.5 rounded-[9px] bg-white text-[13px] leading-snug transition-colors ${box}`}
              >
                {o.text}
              </span>
            </button>
          );
        })}
      </div>
    </QuestionCard>
  );
}

function GapInput({ group, range, answer, result, onAnswer, compact = false }) {
  const limit = Number(group.wordLimit) || null;
  const over = limit && countWords(answer, group.allowNumber) > limit;
  const tone = result
    ? result.correct
      ? 'border-[1.5px] border-emerald-700 text-emerald-800'
      : 'border-[1.5px] border-red-700 text-red-700'
    : over
    ? 'border-[1.5px] border-amber-600'
    : 'border border-slate-300 focus:border-crimson-primary';
  return (
    <span className="inline-flex flex-col align-middle mx-0.5 my-0.5">
      <span className="inline-flex items-center gap-1">
        {compact && <span className="text-[11px] font-bold text-slate-500 tabular-nums">{numberLabel(range)}</span>}
        <input
          type="text"
          value={answer || ''}
          disabled={!!result}
          onChange={(e) => onAnswer(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={`Câu ${numberLabel(range)}`}
          className={`w-36 max-sm:w-32 h-8 max-sm:h-10 px-2 rounded-lg bg-white text-sm focus:outline-none disabled:bg-white ${tone}`}
        />
      </span>
      {over && !result && <span className="text-[10px] text-amber-700 font-semibold">Tối đa {limit} từ</span>}
    </span>
  );
}

function GapSentence({ group, question, range, answer, result, onAnswer, cardProps, evidenceControl }) {
  const prompt = question.prompt || '';
  const parts = prompt.includes(BLANK_TOKEN) ? prompt.split(BLANK_TOKEN) : [prompt, ''];
  return (
    <QuestionCard
      {...cardProps}
      result={result}
      question={{
        ...question,
        __prompt: (
          <span className="leading-loose">
            {parts[0]}
            <GapInput group={group} range={range} answer={answer} result={result} onAnswer={onAnswer} />
            {parts.slice(1).join('')}
          </span>
        ),
      }}
      evidenceControl={evidenceControl}
      footer={result ? <Feedback result={result} correctText={(question.acceptedAnswers || []).join(' / ')} question={question} /> : null}
    />
  );
}

function GapSummary({ group, numbering, answers, results, onAnswer, renderEvidenceControl }) {
  const questions = group.questions || [];
  const segments = String(group.content || '').split(/\[\[(\d{1,2})\]\]/);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-[13.5px] text-slate-900 leading-loose whitespace-pre-line rounded-[14px] border border-slate-200 p-3">
        {segments.map((seg, i) => {
          if (i % 2 === 0) return <React.Fragment key={i}>{seg}</React.Fragment>;
          const q = questions[Number(seg) - 1];
          if (!q) return <React.Fragment key={i}>[{seg}]</React.Fragment>;
          return (
            <GapInput
              key={i}
              compact
              group={group}
              range={numbering[q.id]}
              answer={answers[q.id]}
              result={results[q.id]}
              onAnswer={(v) => onAnswer(q.id, v)}
            />
          );
        })}
      </div>
      {renderEvidenceControl && questions.length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-500 mr-0.5">Dẫn chứng:</span>
          {questions.map((q) => renderEvidenceControl(q, true))}
        </div>
      )}
      {questions.map((q) =>
        results[q.id] ? (
          <div key={q.id} className="flex gap-2.5 items-start">
            <QuestionNumber range={numbering[q.id]} result={results[q.id]} />
            <div className="flex-1 min-w-0">
              <Feedback result={results[q.id]} correctText={(q.acceptedAnswers || []).join(' / ')} question={q} />
            </div>
          </div>
        ) : null
      )}
    </div>
  );
}

/** Danh sách lựa chọn dùng chung; không cho dùng lại thì lựa chọn đã dùng hiện mờ kèm câu đang dùng */
function MatchingOptions({ group, usedBy }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2.5 flex flex-col gap-1.5">
      {group.optionsTitle && (
        <span className="text-[11px] font-bold tracking-wide uppercase text-slate-500">{group.optionsTitle}</span>
      )}
      {(group.sharedOptions || []).map((o) => {
        const owner = !group.allowReuse ? usedBy[o.key] : null;
        return (
          <p key={o.key} className={`text-[12.5px] leading-relaxed flex gap-2 ${owner ? 'text-slate-400' : 'text-slate-700'}`}>
            <span className={`font-bold w-6 shrink-0 ${owner ? 'text-slate-400' : 'text-slate-900'}`}>{o.key}</span>
            <span className="flex-1">{o.text}</span>
            {owner && (
              <span className="shrink-0 self-start mt-0.5 text-[10px] font-bold text-slate-500 border border-slate-200 rounded px-1">
                {owner.label}
              </span>
            )}
          </p>
        );
      })}
    </div>
  );
}

/** Câu ví dụ (Example): hiện sẵn đáp án, không đánh số, không chấm */
function MatchingExample({ group, question }) {
  const option = (group.sharedOptions || []).find((o) => o.key === question.correctKey);
  return (
    <div className="rounded-[14px] border border-dashed border-slate-300 px-3 py-2.5 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold tracking-wide uppercase text-slate-500 border border-slate-300 rounded-md px-1.5 py-0.5">
          Ví dụ
        </span>
        <span className="text-[13px] text-slate-900">{question.prompt}</span>
      </div>
      <p className="text-[12.5px] leading-relaxed text-slate-600">
        <span className="font-bold text-slate-900">{question.correctKey}</span>
        {option?.text ? ` — ${option.text}` : ''}
      </p>
    </div>
  );
}

/**
 * Chọn đáp án ghép: bấm để mở danh sách đầy đủ ngay trong thẻ câu hỏi (không cắt chữ như ô chọn thả xuống,
 * dùng tốt cả trên điện thoại). Lựa chọn của câu ví dụ bị khóa khi không cho dùng lại.
 */
function Matching({ group, question, range, answer, result, onAnswer, usedBy, cardProps, evidenceControl }) {
  const [open, setOpen] = React.useState(false);
  const [dropUp, setDropUp] = React.useState(false);
  const pickerRef = React.useRef(null);
  React.useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const togglePicker = () => {
    if (!open && pickerRef.current) {
      const rect = pickerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 300 && rect.top > spaceBelow);
    }
    setOpen((v) => !v);
  };
  const options = group.sharedOptions || [];
  const chosen = options.find((o) => o.key === answer);
  const tone = result
    ? result.correct
      ? 'border-[1.5px] border-emerald-700'
      : 'border-[1.5px] border-red-700'
    : open
    ? 'border border-crimson-primary'
    : answer
    ? 'border border-slate-900'
    : 'border border-slate-300 hover:border-slate-400';
  const correctOption = options.find((o) => o.key === question.correctKey);
  return (
    <QuestionCard
      {...cardProps}
      result={result}
      question={{ ...question, __prompt: question.prompt }}
      evidenceControl={evidenceControl}
      footer={
        result ? (
          <Feedback
            result={result}
            correctText={correctOption ? `${correctOption.key} (${correctOption.text})` : question.correctKey}
            question={question}
          />
        ) : null
      }
    >
      <div ref={pickerRef} className="relative">
      <button
        type="button"
        disabled={!!result}
        onClick={togglePicker}
        aria-expanded={open}
        aria-label={`Câu ${numberLabel(range)}: ${chosen ? `đã chọn ${chosen.key}` : 'chọn đáp án'}`}
        className={`w-full min-h-9 max-sm:min-h-11 px-2.5 py-1.5 rounded-[10px] bg-white text-left text-[13px] flex items-center gap-2 cursor-pointer disabled:cursor-default transition-colors ${tone}`}
      >
        {chosen ? (
          <>
            <span className={`font-bold shrink-0 ${result ? (result.correct ? 'text-emerald-700' : 'text-red-700') : 'text-slate-900'}`}>
              {chosen.key}
            </span>
            <span className={`flex-1 min-w-0 leading-snug ${result && !result.correct ? 'text-red-700 line-through' : 'text-slate-800'}`}>
              {chosen.text}
            </span>
          </>
        ) : (
          <span className="flex-1 text-slate-500">Chọn đáp án</span>
        )}
        {!result && <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">{open ? 'expand_less' : 'expand_more'}</span>}
      </button>
      {open && !result && (
        // Danh sách nổi đè lên nội dung bên dưới, không đẩy các câu khác xuống
        <div
          className={`absolute left-0 right-0 z-30 max-h-72 overflow-y-auto overscroll-contain flex flex-col gap-1 rounded-[10px] border border-slate-200 bg-white p-1 shadow-lg ${
            dropUp ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {options.map((o) => {
            const owner = usedBy[o.key];
            const takenElsewhere = !group.allowReuse && owner && owner.questionId !== question.id;
            const lockedByExample = takenElsewhere && owner.example;
            const selected = o.key === answer;
            return (
              <button
                key={o.key}
                type="button"
                disabled={lockedByExample}
                onClick={() => {
                  onAnswer(selected ? null : o.key);
                  setOpen(false);
                }}
                className={`w-full min-h-9 max-sm:min-h-11 px-2 py-1.5 rounded-lg text-left text-[12.5px] leading-snug flex items-start gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors ${
                  selected ? 'bg-slate-900 text-white' : takenElsewhere ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="font-bold w-7 shrink-0">{o.key}</span>
                <span className="flex-1 min-w-0">{o.text}</span>
                {takenElsewhere && (
                  <span className="shrink-0 text-[10px] font-bold border border-slate-200 rounded px-1 mt-px">
                    {owner.example ? 'Ví dụ' : `câu ${owner.label}`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      </div>
    </QuestionCard>
  );
}

function Tfng({ group, question, answer, result, onAnswer, cardProps, evidenceControl }) {
  return (
    <QuestionCard
      {...cardProps}
      result={result}
      question={{ ...question, __prompt: question.prompt }}
      evidenceControl={evidenceControl}
      footer={result ? <Feedback result={result} correctText={tfngLabel(question.correctValue, group.variant)} question={question} /> : null}
    >
      <div className="grid grid-cols-3 gap-1.5">
        {TFNG_VALUES.map((v) => {
          const isSelected = answer === v;
          let tone = isSelected
            ? 'border border-slate-900 bg-slate-900 text-white'
            : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300';
          if (result) {
            if (v === question.correctValue) tone = 'border border-emerald-700 bg-emerald-700 text-white';
            else if (isSelected) tone = 'border-[1.5px] border-red-700 bg-white text-red-700 line-through';
            else tone = 'border border-slate-200 bg-white text-slate-400';
          }
          return (
            <button
              key={v}
              type="button"
              onClick={() => !result && onAnswer(v)}
              aria-pressed={isSelected}
              className={`h-[34px] max-sm:h-11 rounded-[9px] text-[11px] max-sm:text-[11.5px] font-bold tracking-wide transition-colors ${
                result ? 'cursor-default' : 'cursor-pointer'
              } ${tone}`}
            >
              {tfngLabel(v, group.variant)}
            </button>
          );
        })}
      </div>
    </QuestionCard>
  );
}

/** Dòng nhắc giới hạn từ kiểu IELTS */
const wordLimitText = (group) => {
  if (group.type !== 'GAP_FILL' || !group.wordLimit) return null;
  const n = Number(group.wordLimit);
  const word = NUMBER_WORDS[n - 1] || String(n);
  return `NO MORE THAN ${word} WORD${n > 1 ? 'S' : ''}${group.allowNumber ? ' AND/OR A NUMBER' : ''}`;
};

export default function QuestionGroupView({
  group,
  groupRange,
  numbering,
  answers,
  results,
  activeQuestionId,
  onActivate,
  onAnswer,
  onCheckGroup,
  evidenceByQuestion = {},
  armedEvidence = null,
  focusedEvidence = null,
  onToggleEvidenceMode,
  onReviewEvidence,
  onClearEvidence,
}) {
  const questions = React.useMemo(() => group.questions || [], [group.questions]);
  const title = group.title || `Questions ${numberLabel(groupRange, true)}`;
  const limitText = wordLimitText(group);
  const hasDescription = Boolean(group.instruction || limitText);
  const [showDescription, setShowDescription] = React.useState(true);

  // Matching: lựa chọn nào đang được câu nào dùng
  const usedBy = React.useMemo(() => {
    const map = {};
    if (group.type !== 'MATCHING') return map;
    for (const q of questions) {
      // Lựa chọn của câu ví dụ luôn được tính là đã dùng
      if (q.example === true) {
        if (q.correctKey && !map[q.correctKey]) map[q.correctKey] = { questionId: q.id, label: 'Ví dụ', example: true };
        continue;
      }
      const a = answers[q.id];
      if (a && !map[a]) map[a] = { questionId: q.id, label: numberLabel(numbering[q.id]) };
    }
    return map;
  }, [group.type, questions, answers, numbering]);

  // Thông báo ngắn khi một lựa chọn bị gỡ khỏi câu khác
  const [movedNotice, setMovedNotice] = React.useState('');
  const noticeTimer = React.useRef(null);
  React.useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const handleMatchingAnswer = (questionId, key) => {
    // Không cho dùng lại: chọn lựa chọn đang dùng ở câu khác thì gỡ khỏi câu cũ (mục 4.3)
    if (key && !group.allowReuse) {
      const owner = usedBy[key];
      if (owner?.example) return; // lựa chọn của câu ví dụ không dùng được
      if (owner && owner.questionId !== questionId && !results[owner.questionId]) {
        onAnswer(owner.questionId, null);
        clearTimeout(noticeTimer.current);
        setMovedNotice(`Đã gỡ ${key} khỏi câu ${owner.label}.`);
        noticeTimer.current = setTimeout(() => setMovedNotice(''), 3000);
      }
    }
    onAnswer(questionId, key);
  };

  const pending = questions.filter((q) => !results[q.id] && hasAnswerKey(group, q)).length;
  const isSummary = group.type === 'GAP_FILL' && group.layout === 'SUMMARY';

  const renderEvidenceControl = onToggleEvidenceMode
    ? (q, compact = false) => {
        const label = numberLabel(numbering[q.id]);
        const spans = evidenceByQuestion?.[q.id] || [];
        return (
          <EvidenceControl
            key={`ev-${q.id}`}
            compact={compact}
            label={label}
            hasEvidence={spans.length > 0}
            isArmed={armedEvidence?.questionId === q.id}
            isFocused={focusedEvidence?.questionId === q.id}
            onArm={() => {
              onActivate(q.id);
              onToggleEvidenceMode(q.id, label);
            }}
            onReview={() => {
              onActivate(q.id);
              onReviewEvidence?.(q.id, label);
            }}
            onClear={() => onClearEvidence?.(q.id)}
          />
        );
      }
    : null;

  return (
    <section className="flex flex-col gap-3">
      <header className="rounded-xl border border-slate-200/90 bg-slate-50/85 px-3 py-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1 h-4 rounded-full bg-crimson-primary shrink-0" aria-hidden="true" />
            <h4 className="font-headline font-extrabold text-[13.5px] text-slate-900 truncate">{title}</h4>
          </div>
          {hasDescription && (
            <button
              type="button"
              onClick={() => setShowDescription((v) => !v)}
              aria-expanded={showDescription}
              aria-label={showDescription ? 'Ẩn mô tả đề' : 'Hiện mô tả đề'}
              title={showDescription ? 'Ẩn mô tả đề' : 'Hiện mô tả đề'}
              className="w-7 h-7 max-sm:w-9 max-sm:h-9 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-500 hover:text-crimson-primary hover:border-crimson-primary/40 shadow-2xs cursor-pointer shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">
                {showDescription ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          )}
        </div>
        {showDescription && hasDescription && (
          <div className="pt-2 border-t border-slate-200/75 flex flex-col gap-1">
            {group.instruction && (
              <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-line">{group.instruction}</p>
            )}
            {limitText && (
              <p className="text-xs text-slate-600">
                Write <span className="font-bold text-slate-900">{limitText}</span> for each answer.
              </p>
            )}
          </div>
        )}
      </header>

      {group.type === 'MATCHING' && <MatchingOptions group={group} usedBy={usedBy} />}
      {movedNotice && (
        <p role="status" className="text-[11.5px] font-semibold text-slate-600">
          {movedNotice}
        </p>
      )}

      {isSummary ? (
        <GapSummary
          group={group}
          numbering={numbering}
          answers={answers}
          results={results}
          onAnswer={onAnswer}
          renderEvidenceControl={renderEvidenceControl}
        />
      ) : (
        questions.map((q) => {
          if (group.type === 'MATCHING' && q.example === true) return <MatchingExample key={q.id} group={group} question={q} />;
          const common = {
            group,
            question: q,
            range: numbering[q.id],
            answer: answers[q.id],
            result: results[q.id],
            cardProps: { range: numbering[q.id], active: activeQuestionId === q.id, onFocus: () => onActivate(q.id) },
            evidenceControl: renderEvidenceControl ? renderEvidenceControl(q, false) : null,
          };
          if (group.type === 'MULTIPLE_CHOICE') return <MultipleChoice key={q.id} {...common} onAnswer={(v) => onAnswer(q.id, v)} />;
          if (group.type === 'GAP_FILL') return <GapSentence key={q.id} {...common} onAnswer={(v) => onAnswer(q.id, v)} />;
          if (group.type === 'MATCHING')
            return <Matching key={q.id} {...common} usedBy={usedBy} onAnswer={(v) => handleMatchingAnswer(q.id, v)} />;
          if (group.type === 'TRUE_FALSE_NOT_GIVEN') return <Tfng key={q.id} {...common} onAnswer={(v) => onAnswer(q.id, v)} />;
          return null;
        })
      )}

      {/* Đoạn văn điền từ không có nút kiểm tra từng câu nên luôn có nút kiểm tra cả nhóm */}
      {pending > 0 && (isSummary || questions.length > 1) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCheckGroup}
            className="h-[30px] max-sm:h-10 px-3 rounded-[9px] text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            Kiểm tra cả nhóm
          </button>
        </div>
      )}
    </section>
  );
}
