// [READING] Chấm điểm câu hỏi đọc hiểu phía client — hàm thuần, test bằng `npm test` (zdocument/reading.md mục 4, 9)

export const QUESTION_TYPES = ['MULTIPLE_CHOICE', 'GAP_FILL', 'MATCHING', 'TRUE_FALSE_NOT_GIVEN'];

export const QUESTION_TYPE_LABELS = {
  MULTIPLE_CHOICE: 'Trắc nghiệm',
  GAP_FILL: 'Điền từ',
  MATCHING: 'Ghép đáp án',
  TRUE_FALSE_NOT_GIVEN: 'True / False / Not Given',
};

export const TFNG_VALUES = ['TRUE', 'FALSE', 'NOT_GIVEN'];

/** Chữ hiển thị cho đáp án T/F/NG theo biến thể nhóm */
export const tfngLabel = (value, variant) => {
  if (value === 'NOT_GIVEN') return 'NOT GIVEN';
  if (variant === 'YNNG') return value === 'TRUE' ? 'YES' : 'NO';
  return value;
};

/** Số đáp án cần chọn của nhóm trắc nghiệm (mặc định 1) */
export const choiceCountOf = (group) =>
  group?.type === 'MULTIPLE_CHOICE' ? Math.max(1, Number(group.choiceCount) || 1) : 1;

/**
 * Đánh số câu: trả về { byQuestion: { [questionId]: { from, to } }, byGroup: { [groupId]: { from, to } }, total }.
 * Câu trắc nghiệm chọn N đáp án chiếm N số (mục 3.2, 4.1).
 */
/** Câu ví dụ của đề ghép: hiện sẵn đáp án, không đánh số, không tính điểm */
export const isExampleQuestion = (question) => question?.example === true;

export const computeNumbering = (passage) => {
  const byQuestion = {};
  const byGroup = {};
  let n = Math.max(1, Number(passage?.questionStartNumber) || 1);
  const first = n;
  for (const group of passage?.questionGroups || []) {
    const span = choiceCountOf(group);
    const groupFrom = n;
    for (const q of group.questions || []) {
      // Câu ví dụ của đề ghép không đánh số (mục 4.3.1)
      if (isExampleQuestion(q)) continue;
      byQuestion[q.id] = { from: n, to: n + span - 1 };
      n += span;
    }
    byGroup[group.id] = { from: groupFrom, to: n - 1 };
  }
  return { byQuestion, byGroup, total: n - first };
};

/** "14" hoặc "11–12" (hoặc "9 - 13" khi spaced = true cho tiêu đề nhóm) */
export const numberLabel = (range, spaced = false) =>
  !range ? '' : range.from === range.to ? String(range.from) : `${range.from}${spaced ? ' - ' : '–'}${range.to}`;

/** Chuẩn hóa đáp án điền từ: khoảng trắng, hoa/thường, dấu câu cuối, nháy cong (mục 4.2) */
export const normalizeGapAnswer = (text) =>
  String(text ?? '')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[.,;]+$/, '')
    .trim();

const NUMBER_TOKEN = /^[\d.,:%/-]+$/;

/** Đếm từ; allowNumber = true thì các số không tính vào giới hạn ("AND/OR A NUMBER") */
export const countWords = (text, allowNumber = false) => {
  const tokens = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  return allowNumber ? tokens.filter((t) => !NUMBER_TOKEN.test(t)).length : tokens.length;
};

/** Câu trả lời đã có nội dung chưa */
export const isAnswered = (group, answer) => {
  if (group?.type === 'MULTIPLE_CHOICE') return Array.isArray(answer) && answer.length > 0;
  if (group?.type === 'GAP_FILL') return normalizeGapAnswer(answer) !== '';
  return answer != null && answer !== '';
};

/** Câu đã có đáp án đúng chưa (khi soạn đề được phép để trống, chọn đáp án sau) */
export const hasAnswerKey = (group, question) => {
  if (question?.example === true) return false; // câu ví dụ không chấm
  switch (group?.type) {
    case 'MULTIPLE_CHOICE':
      return (question?.correctKeys || []).length > 0;
    case 'GAP_FILL':
      return (question?.acceptedAnswers || []).some((a) => String(a ?? '').trim() !== '');
    case 'MATCHING':
      return Boolean(question?.correctKey);
    case 'TRUE_FALSE_NOT_GIVEN':
      return Boolean(question?.correctValue);
    default:
      return false;
  }
};

/**
 * Chấm một câu. answer: MULTIPLE_CHOICE = mảng key; GAP_FILL = chuỗi; MATCHING = key; TRUE_FALSE_NOT_GIVEN = TRUE|FALSE|NOT_GIVEN.
 * Trả { correct, points, maxPoints }.
 */
export const gradeQuestion = (group, question, answer) => {
  const type = group?.type;
  // Câu chưa có đáp án đúng: không tính điểm
  if (!hasAnswerKey(group, question)) return { correct: false, points: 0, maxPoints: 0, noKey: true };
  if (type === 'MULTIPLE_CHOICE') {
    const maxPoints = choiceCountOf(group);
    const correctKeys = question?.correctKeys || [];
    const selected = Array.isArray(answer) ? [...new Set(answer)].slice(0, maxPoints) : [];
    const points = selected.filter((k) => correctKeys.includes(k)).length;
    return { correct: points === maxPoints, points, maxPoints };
  }
  if (type === 'GAP_FILL') {
    const given = normalizeGapAnswer(answer);
    const ok = given !== '' && (question?.acceptedAnswers || []).some((a) => normalizeGapAnswer(a) === given);
    return { correct: ok, points: ok ? 1 : 0, maxPoints: 1 };
  }
  if (type === 'MATCHING') {
    const ok = answer != null && answer !== '' && answer === question?.correctKey;
    return { correct: ok, points: ok ? 1 : 0, maxPoints: 1 };
  }
  if (type === 'TRUE_FALSE_NOT_GIVEN') {
    const ok = answer != null && answer === question?.correctValue;
    return { correct: ok, points: ok ? 1 : 0, maxPoints: 1 };
  }
  return { correct: false, points: 0, maxPoints: 0 };
};

/** Chấm cả bài đọc: { points, maxPoints, answered, byQuestion: { [id]: result } } */
export const gradePassage = (passage, answersByQuestionId = {}) => {
  let points = 0;
  let maxPoints = 0;
  let answered = 0;
  const byQuestion = {};
  for (const group of passage?.questionGroups || []) {
    for (const q of group.questions || []) {
      if (isExampleQuestion(q)) continue;
      const answer = answersByQuestionId[q.id];
      const result = gradeQuestion(group, q, answer);
      byQuestion[q.id] = result;
      points += result.points;
      maxPoints += result.maxPoints;
      if (isAnswered(group, answer)) answered += 1;
    }
  }
  return { points, maxPoints, answered, byQuestion };
};

/** Tổng số câu (đơn vị câu hỏi, không phải số điểm) */
export const countQuestions = (passage) =>
  (passage?.questionGroups || []).reduce((sum, g) => sum + (g.questions || []).filter((q) => !isExampleQuestion(q)).length, 0);

/** Đếm đoạn văn có chữ trong nội dung HTML bài đọc (dùng cho nhãn đoạn A, B, C và mẫu ghép tiêu đề) */
const paragraphTexts = (html) =>
  (String(html || '').match(/<p\b[^>]*>([\s\S]*?)<\/p>/gi) || [])
    .map((p) => p.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim())
    .filter((t) => t !== '');

/**
 * Số đoạn có nhãn sẵn trong bài ("A.", "B)" ở đầu đoạn, chạy liên tiếp từ A) — đề chép từ web thường có.
 * Trả 0 nếu bài không có nhãn sẵn. Các dòng giữa hai nhãn thuộc cùng một đoạn lớn.
 */
export const countLabelledParagraphs = (html) => {
  let expected = 0;
  for (const t of paragraphTexts(html)) {
    const m = t.match(/^([A-Z])\s*[.)]/);
    if (m && m[1] === String.fromCharCode(65 + expected)) expected += 1;
  }
  return expected >= 2 ? expected : 0;
};

/** Số đoạn của bài: ưu tiên nhãn có sẵn A., B.…; không có thì mỗi dòng có chữ là một đoạn */
export const countParagraphs = (html) => countLabelledParagraphs(html) || paragraphTexts(html).length;

/** Nhãn đoạn thứ index (0 -> A) */
export const paragraphLabel = (index) => String.fromCharCode(65 + index);
