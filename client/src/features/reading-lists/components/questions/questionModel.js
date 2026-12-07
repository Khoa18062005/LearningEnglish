// [READING] Mô hình dữ liệu bộ câu hỏi phía client: tạo mới, sinh ký hiệu, kiểm tra trước khi lưu (cùng quy tắc ReadingQuestionValidator.java)
// zdocument/reading.md mục 3.3, 4, 6.2, 7.3

export const LIMITS = {
  MAX_GROUPS: 20,
  MAX_QUESTIONS_PER_GROUP: 40,
  MIN_OPTIONS: 2,
  MAX_MC_OPTIONS: 10,
  MAX_SHARED_OPTIONS: 26,
  MAX_ACCEPTED_ANSWERS: 10,
  MAX_WORD_LIMIT: 10,
};

export const BLANK_TOKEN = '[[blank]]';

const LEGACY_TFNG_INSTRUCTION = 'Do the following statements agree with the information given in the passage?';

export const DEFAULT_TFNG_INSTRUCTIONS = {
  TFNG: [
    'Do the following statements agree with the information given in the Reading Passage?',
    'TRUE - if the statement agrees with the information',
    'FALSE - if the statement contradicts the information',
    'NOT GIVEN - if there is no information on this',
  ].join('\n'),
  YNNG: [
    'Do the following statements agree with the views/claims of the writer in the Reading Passage?',
    'YES - if the statement agrees with the views/claims of the writer',
    'NO - if the statement contradicts the views/claims of the writer',
    'NOT GIVEN - if it is impossible to say what the writer thinks about this',
  ].join('\n'),
};

export const defaultTfngInstruction = (variant) =>
  variant === 'YNNG' ? DEFAULT_TFNG_INSTRUCTIONS.YNNG : DEFAULT_TFNG_INSTRUCTIONS.TFNG;

export const isDefaultTfngInstruction = (text) => {
  const normalized = String(text || '').trim();
  return (
    !normalized ||
    normalized === LEGACY_TFNG_INSTRUCTION ||
    normalized === DEFAULT_TFNG_INSTRUCTIONS.TFNG ||
    normalized === DEFAULT_TFNG_INSTRUCTIONS.YNNG
  );
};

const ROMAN = [
  'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii',
  'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx', 'xxi', 'xxii', 'xxiii', 'xxiv', 'xxv', 'xxvi',
];

/** Ký hiệu thứ index (0-based): LETTER -> A, B...; ROMAN -> i, ii... */
export const keyAt = (index, style = 'LETTER') =>
  style === 'ROMAN' ? ROMAN[index] || String(index + 1) : String.fromCharCode(65 + index);

/** id dạng ObjectId (24 hex) để server giữ nguyên, câu trả lời đang làm không bị mất sau khi lưu */
export const newObjectId = () => {
  const time = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  let rest = '';
  for (let i = 0; i < 16; i += 1) rest += Math.floor(Math.random() * 16).toString(16);
  return time + rest;
};

export const createQuestion = (group) => {
  const base = { id: newObjectId(), prompt: '', explanation: '', evidenceQuote: '' };
  switch (group?.type) {
    case 'MULTIPLE_CHOICE':
      return {
        ...base,
        options: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '' })),
        correctKeys: [],
      };
    case 'GAP_FILL':
      return { ...base, prompt: group.layout === 'SUMMARY' ? '' : '', acceptedAnswers: [''] };
    case 'MATCHING':
      return { ...base, correctKey: null };
    case 'TRUE_FALSE_NOT_GIVEN':
      return { ...base, correctValue: null };
    default:
      return base;
  }
};

export const createGroup = (type) => {
  const group = { id: newObjectId(), type, title: '', instruction: '', questions: [] };
  if (type === 'MULTIPLE_CHOICE') {
    group.choiceCount = 1;
    group.instruction = 'Choose the correct letter, A, B, C or D.';
  } else if (type === 'GAP_FILL') {
    group.layout = 'SENTENCES';
    group.wordLimit = null;
    group.allowNumber = false;
    group.content = '';
    group.instruction = 'Complete the sentences below.';
  } else if (type === 'MATCHING') {
    group.keyStyle = 'LETTER';
    group.optionsTitle = '';
    group.allowReuse = false;
    group.sharedOptions = [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
    ];
  } else if (type === 'TRUE_FALSE_NOT_GIVEN') {
    group.variant = 'TFNG';
    group.instruction = defaultTfngInstruction('TFNG');
  }
  group.questions = [createQuestion(group)];
  return group;
};

/**
 * [READING] Mẫu "Ghép tiêu đề" (Matching Headings, mục 4.3.1): ký hiệu La Mã, "List of Headings",
 * mỗi đoạn văn một câu "Paragraph A, B…", số tiêu đề = số đoạn + 2 (đề thật luôn thừa tiêu đề).
 */
export const createHeadingsGroup = (paragraphCount) => {
  const count = Math.max(2, Math.min(LIMITS.MAX_QUESTIONS_PER_GROUP, Number(paragraphCount) || 5));
  const group = createGroup('MATCHING');
  group.keyStyle = 'ROMAN';
  group.optionsTitle = 'List of Headings';
  group.instruction = `Choose the correct heading for each paragraph, A–${String.fromCharCode(64 + count)}, from the list of headings below.`;
  const headings = Math.min(LIMITS.MAX_SHARED_OPTIONS, count + 2);
  group.sharedOptions = Array.from({ length: headings }, (_, i) => ({ key: keyAt(i, 'ROMAN'), text: '' }));
  group.questions = paragraphQuestions(group, count);
  return group;
};

/** Câu "Paragraph A" … cho n đoạn văn */
export const paragraphQuestions = (group, count) =>
  Array.from({ length: count }, (_, i) => ({ ...createQuestion(group), prompt: `Paragraph ${String.fromCharCode(65 + i)}` }));

/** Đề ghép không cho dùng lại mà số lựa chọn ít hơn số câu thì không thể làm đúng hết */
export const matchingShortage = (group) => {
  if (group?.type !== 'MATCHING' || group.allowReuse) return 0;
  const n = (group.questions || []).length; // câu ví dụ cũng chiếm một lựa chọn
  const options = (group.sharedOptions || []).length;
  return options < n ? n - options : 0;
};

/** Sao chép sâu để chỉnh sửa mà không đụng dữ liệu gốc */
export const cloneGroups = (groups) => JSON.parse(JSON.stringify(groups || []));

/** Sinh lại ký hiệu lựa chọn dùng chung theo keyStyle; ánh xạ đáp án đúng theo ký hiệu cũ */
export const rekeySharedOptions = (group, nextOptions, nextStyle = group.keyStyle) => {
  const map = {};
  const sharedOptions = nextOptions.map((o, i) => {
    const key = keyAt(i, nextStyle);
    if (o.key) map[o.key] = key;
    return { ...o, key };
  });
  const questions = (group.questions || []).map((q) => ({
    ...q,
    correctKey: q.correctKey && map[q.correctKey] ? map[q.correctKey] : null,
  }));
  return { ...group, keyStyle: nextStyle, sharedOptions, questions };
};

/** Sinh lại ký hiệu A, B, C cho đáp án trắc nghiệm của một câu */
export const rekeyOptions = (question, nextOptions) => {
  const map = {};
  const options = nextOptions.map((o, i) => {
    const key = keyAt(i, 'LETTER');
    if (o.key) map[o.key] = key;
    return { ...o, key };
  });
  const correctKeys = (question.correctKeys || []).filter((k) => map[k]).map((k) => map[k]);
  return { ...question, options, correctKeys };
};

const blank = (s) => !s || !String(s).trim();
const countToken = (text, token) => String(text || '').split(token).length - 1;

/**
 * Kiểm tra trước khi lưu. Mặc định cho phép câu chưa có đáp án đúng (soạn đề trước, chọn đáp án sau);
 * requireAnswers = true thì bắt buộc như khi chia sẻ. Trả { groupErrors: { [groupId]: string }, questionErrors: { [questionId]: string }, first: string|null }.
 * Lời nhắn cùng nội dung với server để người dùng thấy một kiểu thông báo.
 */
export const validateGroups = (groups, { requireAnswers = false } = {}) => {
  const groupErrors = {};
  const questionErrors = {};
  let first = null;
  const fail = (groupNo, qNo, groupId, questionId, msg) => {
    const where = `Nhóm ${groupNo}${qNo ? `, câu ${qNo}` : ''}: ${msg}`;
    if (questionId) questionErrors[questionId] = questionErrors[questionId] || msg;
    else groupErrors[groupId] = groupErrors[groupId] || msg;
    if (!first) first = where;
  };

  if ((groups || []).length > LIMITS.MAX_GROUPS) {
    first = `Mỗi bài đọc tối đa ${LIMITS.MAX_GROUPS} nhóm câu hỏi.`;
  }

  (groups || []).forEach((g, gi) => {
    const gNo = gi + 1;
    const qs = g.questions || [];
    if (qs.length === 0) fail(gNo, null, g.id, null, 'cần ít nhất 1 câu hỏi.');
    if (qs.length > LIMITS.MAX_QUESTIONS_PER_GROUP) fail(gNo, null, g.id, null, `tối đa ${LIMITS.MAX_QUESTIONS_PER_GROUP} câu hỏi.`);

    if (g.type === 'MULTIPLE_CHOICE') {
      const choiceCount = Number(g.choiceCount) || 1;
      qs.forEach((q, qi) => {
        const opts = q.options || [];
        if (blank(q.prompt)) return fail(gNo, qi + 1, g.id, q.id, 'đề bài không được để trống.');
        if (opts.length < LIMITS.MIN_OPTIONS || opts.length > LIMITS.MAX_MC_OPTIONS) {
          return fail(gNo, qi + 1, g.id, q.id, `cần từ ${LIMITS.MIN_OPTIONS} đến ${LIMITS.MAX_MC_OPTIONS} đáp án.`);
        }
        const empty = opts.find((o) => blank(o.text));
        if (empty) return fail(gNo, qi + 1, g.id, q.id, `đáp án ${empty.key} chưa có nội dung.`);
        if (choiceCount < 1 || choiceCount >= opts.length) {
          return fail(gNo, qi + 1, g.id, q.id, `số đáp án cần chọn phải từ 1 đến ${opts.length - 1}.`);
        }
        const correct = q.correctKeys || [];
        if (correct.length === 0 && !requireAnswers) return undefined;
        if (correct.length !== choiceCount || new Set(correct).size !== correct.length) {
          return fail(gNo, qi + 1, g.id, q.id, `cần chọn đúng ${choiceCount} đáp án đúng.`);
        }
        return undefined;
      });
    } else if (g.type === 'GAP_FILL') {
      const limit = g.wordLimit;
      if (limit != null && limit !== '' && (Number(limit) < 1 || Number(limit) > LIMITS.MAX_WORD_LIMIT)) {
        fail(gNo, null, g.id, null, `số từ tối đa phải từ 1 đến ${LIMITS.MAX_WORD_LIMIT}.`);
      }
      const summary = g.layout === 'SUMMARY';
      if (summary) {
        if (blank(g.content)) {
          fail(gNo, null, g.id, null, 'đoạn văn có chỗ trống không được để trống.');
        } else {
          const found = [...String(g.content).matchAll(/\[\[(\d{1,2})\]\]/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
          const expected = qs.map((_, i) => i + 1);
          if (found.join(',') !== expected.join(',')) {
            fail(
              gNo,
              null,
              g.id,
              null,
              `đoạn văn phải có đúng các chỗ trống [[1]] đến [[${qs.length}]], mỗi chỗ một lần (đang có ${found.length} chỗ trống cho ${qs.length} câu).`
            );
          }
        }
      }
      qs.forEach((q, qi) => {
        if (!summary) {
          if (blank(q.prompt)) return fail(gNo, qi + 1, g.id, q.id, 'đề bài không được để trống.');
          if (countToken(q.prompt, BLANK_TOKEN) > 1) {
            return fail(gNo, qi + 1, g.id, q.id, `mỗi câu chỉ có tối đa 1 chỗ trống ${BLANK_TOKEN}.`);
          }
        }
        const accepted = (q.acceptedAnswers || []).filter((a) => !blank(a));
        if (accepted.length === 0 && !requireAnswers) return undefined;
        if (accepted.length === 0 || accepted.length > LIMITS.MAX_ACCEPTED_ANSWERS) {
          return fail(gNo, qi + 1, g.id, q.id, `cần từ 1 đến ${LIMITS.MAX_ACCEPTED_ANSWERS} đáp án được chấp nhận.`);
        }
        return undefined;
      });
    } else if (g.type === 'MATCHING') {
      const shared = g.sharedOptions || [];
      if (shared.length < LIMITS.MIN_OPTIONS || shared.length > LIMITS.MAX_SHARED_OPTIONS) {
        fail(gNo, null, g.id, null, `danh sách lựa chọn cần từ ${LIMITS.MIN_OPTIONS} đến ${LIMITS.MAX_SHARED_OPTIONS} mục.`);
      }
      const emptyOpt = shared.find((o) => blank(o.text));
      if (emptyOpt) fail(gNo, null, g.id, null, `lựa chọn ${emptyOpt.key} chưa có nội dung.`);
      const keys = new Set(shared.map((o) => o.key));
      const used = {};
      if (qs.length > 0 && qs.every((q) => q.example === true)) {
        fail(gNo, null, g.id, null, 'cần ít nhất 1 câu không phải câu ví dụ.');
      }
      qs.forEach((q, qi) => {
        if (blank(q.prompt)) return fail(gNo, qi + 1, g.id, q.id, 'đề bài không được để trống.');
        // Câu ví dụ luôn phải có đáp án (người làm bài nhìn thấy đáp án này)
        if (q.example === true && !q.correctKey) return fail(gNo, qi + 1, g.id, q.id, 'câu ví dụ phải có đáp án.');
        if (!q.correctKey && !requireAnswers) return undefined;
        if (!q.correctKey || !keys.has(q.correctKey)) {
          return fail(gNo, qi + 1, g.id, q.id, 'đáp án đúng phải là một lựa chọn trong danh sách.');
        }
        if (!g.allowReuse) {
          if (used[q.correctKey]) {
            return fail(
              gNo,
              qi + 1,
              g.id,
              q.id,
              `lựa chọn ${q.correctKey} đã là đáp án của câu ${used[q.correctKey]}; bật "Cho dùng một lựa chọn nhiều lần" nếu đề cho phép.`
            );
          }
          used[q.correctKey] = qi + 1;
        }
        return undefined;
      });
    } else if (g.type === 'TRUE_FALSE_NOT_GIVEN') {
      qs.forEach((q, qi) => {
        if (blank(q.prompt)) return fail(gNo, qi + 1, g.id, q.id, 'đề bài không được để trống.');
        if (!q.correctValue && !requireAnswers) return undefined;
        if (!['TRUE', 'FALSE', 'NOT_GIVEN'].includes(q.correctValue)) {
          return fail(gNo, qi + 1, g.id, q.id, 'chưa chọn đáp án đúng.');
        }
        return undefined;
      });
    }
  });

  return { groupErrors, questionErrors, first };
};

/** Số câu chưa có đáp án đúng (nhắc nhẹ khi soạn, không chặn lưu) */
export const countMissingAnswers = (groups) =>
  (groups || []).reduce(
    (sum, g) =>
      sum +
      (g.questions || []).filter((q) => {
        if (g.type === 'MULTIPLE_CHOICE') return !(q.correctKeys || []).length;
        if (g.type === 'GAP_FILL') return !(q.acceptedAnswers || []).some((a) => !blank(a));
        if (g.type === 'MATCHING') return !q.example && !q.correctKey;
        if (g.type === 'TRUE_FALSE_NOT_GIVEN') return !q.correctValue;
        return false;
      }).length,
    0
  );

/** Dữ liệu gửi lên PUT .../questions (bỏ trường rỗng của dạng khác) */
export const toQuestionSetPayload = (questionStartNumber, groups, paragraphLabels = false) => ({
  questionStartNumber: Math.max(1, Math.min(999, Number(questionStartNumber) || 1)),
  paragraphLabels: Boolean(paragraphLabels),
  groups: (groups || []).map((g) => ({
    id: g.id,
    type: g.type,
    title: g.title || null,
    instruction: g.instruction || null,
    choiceCount: g.type === 'MULTIPLE_CHOICE' ? Number(g.choiceCount) || 1 : null,
    layout: g.type === 'GAP_FILL' ? g.layout || 'SENTENCES' : null,
    wordLimit: g.type === 'GAP_FILL' && g.wordLimit !== '' && g.wordLimit != null ? Number(g.wordLimit) : null,
    allowNumber: g.type === 'GAP_FILL' ? Boolean(g.allowNumber) : null,
    content: g.type === 'GAP_FILL' && g.layout === 'SUMMARY' ? g.content || '' : null,
    keyStyle: g.type === 'MATCHING' ? g.keyStyle || 'LETTER' : null,
    optionsTitle: g.type === 'MATCHING' ? g.optionsTitle || null : null,
    sharedOptions: g.type === 'MATCHING' ? (g.sharedOptions || []).map((o) => ({ key: o.key, text: o.text })) : [],
    allowReuse: g.type === 'MATCHING' ? Boolean(g.allowReuse) : null,
    variant: g.type === 'TRUE_FALSE_NOT_GIVEN' ? g.variant || 'TFNG' : null,
    questions: (g.questions || []).map((q) => ({
      id: q.id,
      prompt: q.prompt || null,
      options: g.type === 'MULTIPLE_CHOICE' ? (q.options || []).map((o) => ({ key: o.key, text: o.text })) : [],
      correctKeys: g.type === 'MULTIPLE_CHOICE' ? q.correctKeys || [] : [],
      acceptedAnswers: g.type === 'GAP_FILL' ? (q.acceptedAnswers || []).filter((a) => a && a.trim()) : [],
      correctKey: g.type === 'MATCHING' ? q.correctKey || null : null,
      correctValue: g.type === 'TRUE_FALSE_NOT_GIVEN' ? q.correctValue || null : null,
      explanation: q.explanation || null,
      evidenceQuote: q.evidenceQuote || null,
      example: g.type === 'MATCHING' && q.example === true ? true : null,
    })),
  })),
});

/** Nhóm trả về từ bộ dán nhanh chưa có id: gán id mới, điền mảng rỗng */
export const hydrateParsedGroup = (group) => {
  const base = createGroup(group.type);
  const g = { ...base, ...group, id: newObjectId() };
  if (!group.instruction) {
    g.instruction = g.type === 'TRUE_FALSE_NOT_GIVEN' ? defaultTfngInstruction(g.variant) : base.instruction;
  }
  g.title = '';
  g.questions = (group.questions || []).map((q) => ({
    ...createQuestion(g),
    ...q,
    id: newObjectId(),
    acceptedAnswers: g.type === 'GAP_FILL' ? (q.acceptedAnswers?.length ? q.acceptedAnswers : ['']) : q.acceptedAnswers,
  }));
  if (g.type === 'MATCHING') g.sharedOptions = group.sharedOptions || [];
  return g;
};
