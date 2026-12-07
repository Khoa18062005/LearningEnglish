import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  DEFAULT_EXAM_CATEGORIES,
  MAX_EXAM_CATEGORY_LENGTH,
  MAX_TOPICS_PER_PASSAGE,
  MAX_TOPIC_LENGTH,
  normalizeExamCategory,
  normalizeTopics,
} from '../utils/passageTaxonomy';

/**
 * Hàng nhập Phạm trù (examCategory) & Chủ đề (topics) cho từng bài đọc.
 * - Hỗ trợ dropdownDirection: 'down' (mặc định trong editor) | 'up' (mở lên trên trong modal để không làm tràn khung cuộn).
 * - Chủ đề hiển thị dạng menu dropdown chọn từ các chủ đề đã có, kèm nút "+ Tạo mới chủ đề" khi nhập chủ đề mới.
 */
export default function PassageTaxonomyFields({
  examCategory = '',
  onChangeExamCategory,
  topics = [],
  onChangeTopics,
  examOptions = DEFAULT_EXAM_CATEGORIES,
  topicSuggestions = [],
  dropdownDirection = 'down', // 'down' | 'up'
  variant = 'compact', // 'compact' (trong editor) | 'modal' (2 cột bằng nhau h-11 khớp SearchableSelect)
}) {
  const [showExamMenu, setShowExamMenu] = useState(false);
  const [topicInput, setTopicInput] = useState('');
  const [showTopicMenu, setShowTopicMenu] = useState(false);

  const examBoxRef = useRef(null);
  const topicBoxRef = useRef(null);
  const topicInputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (examBoxRef.current && !examBoxRef.current.contains(e.target)) {
        setShowExamMenu(false);
      }
      if (topicBoxRef.current && !topicBoxRef.current.contains(e.target)) {
        setShowTopicMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filteredExamOptions = useMemo(() => {
    const q = (examCategory || '').trim().toLowerCase();
    if (!q) return examOptions;
    const matched = examOptions.filter((opt) => opt.toLowerCase().includes(q));
    return matched.length > 0 ? matched : examOptions;
  }, [examCategory, examOptions]);

  const normalizedTopics = useMemo(() => normalizeTopics(topics), [topics]);

  // Hợp nhất các chủ đề đã có + chủ đề hiện đang chọn để hiển thị đầy đủ trong dropdown
  const allTopicChoices = useMemo(() => {
    const seen = new Set();
    const list = [];
    [...(topicSuggestions || []), ...normalizedTopics].forEach((t) => {
      const cleaned = typeof t === 'string' ? t.trim() : '';
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(cleaned);
      }
    });
    return list;
  }, [topicSuggestions, normalizedTopics]);

  const filteredTopicChoices = useMemo(() => {
    const q = topicInput.trim().toLowerCase();
    if (!q) return allTopicChoices;
    return allTopicChoices.filter((t) => t.toLowerCase().includes(q));
  }, [allTopicChoices, topicInput]);

  const trimmedTopicInput = topicInput.trim();
  const exactTopicExists = useMemo(() => {
    if (!trimmedTopicInput) return false;
    const lower = trimmedTopicInput.toLowerCase();
    return allTopicChoices.some((t) => t.toLowerCase() === lower);
  }, [trimmedTopicInput, allTopicChoices]);

  const addTopic = (raw) => {
    if (normalizedTopics.length >= MAX_TOPICS_PER_PASSAGE) return;
    const next = normalizeTopics([...normalizedTopics, raw]);
    if (next.length !== normalizedTopics.length) {
      onChangeTopics?.(next);
    }
    setTopicInput('');
  };

  const removeTopic = (target) => {
    onChangeTopics?.(normalizedTopics.filter((t) => t !== target));
  };

  const toggleTopic = (topic) => {
    const exists = normalizedTopics.some((t) => t.toLowerCase() === topic.toLowerCase());
    if (exists) {
      onChangeTopics?.(normalizedTopics.filter((t) => t.toLowerCase() !== topic.toLowerCase()));
    } else if (normalizedTopics.length < MAX_TOPICS_PER_PASSAGE) {
      onChangeTopics?.(normalizeTopics([...normalizedTopics, topic]));
    }
    setTopicInput('');
  };

  const canAddMoreTopics = normalizedTopics.length < MAX_TOPICS_PER_PASSAGE;
  const menuPositionCls =
    dropdownDirection === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5';
  const isModalVariant = variant === 'modal';

  return (
    <div
      className={
        isModalVariant
          ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start'
          : 'flex flex-col sm:flex-row items-stretch sm:items-start gap-2'
      }
    >
      {/* Phạm trù (1 giá trị, gợi ý chuẩn + cho gõ tự do) */}
      <div className={isModalVariant ? 'relative w-full' : 'relative sm:w-44 shrink-0'} ref={examBoxRef}>
        <div className="relative flex items-center">
          <span
            className={`material-symbols-outlined absolute text-slate-400 pointer-events-none ${
              isModalVariant ? 'left-3.5 text-[18px]' : 'left-2.5 text-[15px]'
            }`}
          >
            school
          </span>
          <input
            type="text"
            value={examCategory}
            maxLength={MAX_EXAM_CATEGORY_LENGTH}
            onFocus={() => setShowExamMenu(true)}
            onChange={(e) => {
              onChangeExamCategory?.(e.target.value);
              setShowExamMenu(true);
            }}
            onBlur={() => {
              const norm = normalizeExamCategory(examCategory);
              if (norm !== examCategory) onChangeExamCategory?.(norm);
            }}
            placeholder="Phạm trù (IELTS, TOEIC, PTE...)"
            className={`w-full rounded-xl border border-slate-200 bg-white font-medium text-slate-800 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-crimson-primary transition-colors ${
              isModalVariant ? 'h-11 pl-10 pr-9 text-sm' : 'h-9 pl-8 pr-7 text-xs font-semibold'
            }`}
          />
          {examCategory ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChangeExamCategory?.('');
                setShowExamMenu(false);
              }}
              title="Xóa phạm trù"
              className={`absolute rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer ${
                isModalVariant ? 'right-2.5 w-6 h-6' : 'right-1.5 w-5 h-5'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
            </button>
          ) : (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowExamMenu((prev) => !prev)}
              title="Chọn phạm trù"
              className={`absolute rounded-md text-slate-400 hover:text-slate-800 flex items-center justify-center cursor-pointer ${
                isModalVariant ? 'right-2.5 w-6 h-6' : 'right-1.5 w-5 h-5'
              }`}
            >
              <span
                className={`material-symbols-outlined transition-transform ${
                  isModalVariant ? 'text-[20px]' : 'text-[16px]'
                } ${showExamMenu ? 'rotate-180 text-crimson-primary' : ''}`}
              >
                expand_more
              </span>
            </button>
          )}
        </div>

        {showExamMenu && (
          <div
            className={`absolute left-0 ${menuPositionCls} w-full bg-white rounded-xl border border-slate-200 shadow-xl p-1 z-50 max-h-48 overflow-y-auto custom-scrollbar`}
          >
            {filteredExamOptions.map((opt) => {
              const active =
                normalizeExamCategory(examCategory).toLowerCase() === opt.toLowerCase();
              return (
                <button
                  key={opt}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChangeExamCategory?.(opt);
                    setShowExamMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-crimson-primary text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {active && <span className="material-symbols-outlined text-[14px]">check</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Chủ đề (menu dropdown chọn từ danh sách có sẵn + nhập để tạo mới chủ đề) */}
      <div className={isModalVariant ? 'relative w-full min-w-0' : 'relative flex-1 min-w-0'} ref={topicBoxRef}>
        <div
          onClick={() => {
            setShowTopicMenu(true);
            topicInputRef.current?.focus();
          }}
          className={`rounded-xl border bg-white transition-colors flex flex-wrap items-center gap-1.5 cursor-text relative ${
            isModalVariant ? 'min-h-11 pl-3.5 pr-9 py-1.5' : 'min-h-9 pl-2.5 pr-8 py-1'
          } ${showTopicMenu ? 'border-crimson-primary' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <span
            className={`material-symbols-outlined text-slate-400 shrink-0 ${
              isModalVariant ? 'text-[18px]' : 'text-[15px]'
            }`}
          >
            sell
          </span>

          {normalizedTopics.map((topic) => (
            <span
              key={topic}
              className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-semibold max-w-full"
            >
              <span className="truncate max-w-[160px]">{topic}</span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  removeTopic(topic);
                }}
                title={`Gỡ chủ đề "${topic}"`}
                className="w-4 h-4 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-200/80 flex items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[12px]">close</span>
              </button>
            </span>
          ))}

          {canAddMoreTopics ? (
            <input
              ref={topicInputRef}
              type="text"
              value={topicInput}
              maxLength={MAX_TOPIC_LENGTH}
              onFocus={() => setShowTopicMenu(true)}
              onChange={(e) => {
                setTopicInput(e.target.value);
                setShowTopicMenu(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  if (trimmedTopicInput) {
                    e.preventDefault();
                    addTopic(trimmedTopicInput);
                  }
                } else if (e.key === 'Backspace' && !topicInput && normalizedTopics.length > 0) {
                  removeTopic(normalizedTopics[normalizedTopics.length - 1]);
                } else if (e.key === 'Escape') {
                  setShowTopicMenu(false);
                }
              }}
              placeholder={
                normalizedTopics.length === 0
                  ? 'Chọn chủ đề hoặc nhập tên để tạo mới...'
                  : `Chọn / thêm chủ đề (${normalizedTopics.length}/${MAX_TOPICS_PER_PASSAGE})...`
              }
              className={`flex-1 min-w-[140px] bg-transparent text-slate-800 placeholder:text-slate-400 focus:outline-none ${
                isModalVariant ? 'h-7 text-sm' : 'h-6 text-xs'
              }`}
            />
          ) : (
            <span className="text-[11px] text-slate-400 font-medium px-1">
              Đã đạt tối đa {MAX_TOPICS_PER_PASSAGE} chủ đề
            </span>
          )}

          {/* Nút mũi tên mở/đóng menu dropdown chủ đề */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              setShowTopicMenu((prev) => !prev);
            }}
            title={showTopicMenu ? 'Đóng danh sách chủ đề' : 'Mở danh sách chủ đề'}
            className={`absolute top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-slate-400 hover:text-slate-800 flex items-center justify-center cursor-pointer ${
              isModalVariant ? 'right-2.5' : 'right-1.5'
            }`}
          >
            <span
              className={`material-symbols-outlined transition-transform ${
                isModalVariant ? 'text-[20px]' : 'text-[16px]'
              } ${showTopicMenu ? 'rotate-180 text-crimson-primary' : ''}`}
            >
              expand_more
            </span>
          </button>
        </div>

        {/* Dropdown danh sách chủ đề có sẵn + nút Tạo mới chủ đề */}
        {showTopicMenu && (
          <div
            className={`absolute left-0 ${menuPositionCls} w-full bg-white rounded-xl border border-slate-200 shadow-xl p-1.5 z-50 max-h-52 overflow-y-auto custom-scrollbar space-y-0.5`}
          >
            {/* Nút Tạo mới chủ đề khi gõ tên chưa có trong danh sách */}
            {canAddMoreTopics && trimmedTopicInput && !exactTopicExists && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addTopic(trimmedTopicInput);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-bold bg-crimson-primary text-white hover:bg-crimson-dark flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">add_circle</span>
                <span className="truncate">Tạo mới chủ đề &ldquo;{trimmedTopicInput}&rdquo;</span>
              </button>
            )}

            {filteredTopicChoices.length > 0 ? (
              filteredTopicChoices.map((choice) => {
                const isSelected = normalizedTopics.some(
                  (t) => t.toLowerCase() === choice.toLowerCase()
                );
                const disabledAdd = !isSelected && !canAddMoreTopics;
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={disabledAdd}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (!disabledAdd) toggleTopic(choice);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[14px] shrink-0 ${
                          isSelected ? 'text-crimson-primary' : 'text-slate-400'
                        }`}
                      >
                        sell
                      </span>
                      <span className="truncate">{choice}</span>
                    </span>
                    {isSelected && (
                      <span className="material-symbols-outlined text-[15px] text-crimson-primary shrink-0">
                        check
                      </span>
                    )}
                  </button>
                );
              })
            ) : !trimmedTopicInput ? (
              <div className="px-2.5 py-3 text-center text-[11.5px] text-slate-400">
                Chưa có chủ đề nào — nhập tên vào ô trên rồi bấm <strong>Tạo mới</strong>.
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
