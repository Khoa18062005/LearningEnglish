// [READING] Chạy: cd client && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNumbering,
  countWords,
  gradePassage,
  gradeQuestion,
  hasAnswerKey,
  normalizeGapAnswer,
  numberLabel,
  tfngLabel,
} from '../readingGrader.js';

const mc = { id: 'g1', type: 'MULTIPLE_CHOICE', choiceCount: 1, questions: [{ id: 'q1', correctKeys: ['B'] }] };
const mc2 = { id: 'g2', type: 'MULTIPLE_CHOICE', choiceCount: 2, questions: [{ id: 'q2', correctKeys: ['A', 'D'] }] };
const gap = {
  id: 'g3',
  type: 'GAP_FILL',
  wordLimit: 2,
  questions: [{ id: 'q3', acceptedAnswers: ['ten percent', '10%'] }, { id: 'q4', acceptedAnswers: ["children’s books"] }],
};
const match = { id: 'g4', type: 'MATCHING', questions: [{ id: 'q5', correctKey: 'iii' }] };
const tfng = { id: 'g5', type: 'TRUE_FALSE_NOT_GIVEN', variant: 'YNNG', questions: [{ id: 'q6', correctValue: 'NOT_GIVEN' }] };

test('chuẩn hóa điền từ: hoa/thường, khoảng trắng, dấu chấm cuối, nháy cong', () => {
  assert.equal(normalizeGapAnswer('  Ten   Percent. '), 'ten percent');
  assert.equal(normalizeGapAnswer('Children’s Books'), "children's books");
  assert.equal(normalizeGapAnswer(null), '');
});

test('chấm điền từ theo danh sách đáp án chấp nhận', () => {
  assert.equal(gradeQuestion(gap, gap.questions[0], '10%').correct, true);
  assert.equal(gradeQuestion(gap, gap.questions[0], 'TEN PERCENT.').correct, true);
  assert.equal(gradeQuestion(gap, gap.questions[0], 'ten percents').correct, false);
  assert.equal(gradeQuestion(gap, gap.questions[1], "children's books").correct, true);
  assert.equal(gradeQuestion(gap, gap.questions[0], '   ').correct, false);
});

test('trắc nghiệm một đáp án và chọn nhiều đáp án', () => {
  assert.deepEqual(gradeQuestion(mc, mc.questions[0], ['B']), { correct: true, points: 1, maxPoints: 1 });
  assert.deepEqual(gradeQuestion(mc, mc.questions[0], ['A']), { correct: false, points: 0, maxPoints: 1 });
  assert.deepEqual(gradeQuestion(mc2, mc2.questions[0], ['A', 'C']), { correct: false, points: 1, maxPoints: 2 });
  assert.deepEqual(gradeQuestion(mc2, mc2.questions[0], ['D', 'A']), { correct: true, points: 2, maxPoints: 2 });
  // Chọn quá số lượng chỉ tính số đầu tiên
  assert.equal(gradeQuestion(mc2, mc2.questions[0], ['B', 'C', 'A', 'D']).points, 0);
});

test('matching và T/F/NG', () => {
  assert.equal(gradeQuestion(match, match.questions[0], 'iii').correct, true);
  assert.equal(gradeQuestion(match, match.questions[0], 'ii').correct, false);
  assert.equal(gradeQuestion(tfng, tfng.questions[0], 'NOT_GIVEN').correct, true);
  assert.equal(gradeQuestion(tfng, tfng.questions[0], 'FALSE').correct, false);
  assert.equal(tfngLabel('TRUE', 'YNNG'), 'YES');
  assert.equal(tfngLabel('FALSE', 'TFNG'), 'FALSE');
  assert.equal(tfngLabel('NOT_GIVEN', 'YNNG'), 'NOT GIVEN');
});

test('đếm từ, số không tính khi allowNumber', () => {
  assert.equal(countWords('the 1990 census'), 3);
  assert.equal(countWords('the 1990 census', true), 2);
  assert.equal(countWords('  '), 0);
});

test('đánh số câu: số bắt đầu, câu chọn 2 đáp án chiếm 2 số', () => {
  const passage = { questionStartNumber: 10, questionGroups: [mc, mc2, tfng] };
  const { byQuestion, byGroup, total } = computeNumbering(passage);
  assert.deepEqual(byQuestion.q1, { from: 10, to: 10 });
  assert.deepEqual(byQuestion.q2, { from: 11, to: 12 });
  assert.deepEqual(byQuestion.q6, { from: 13, to: 13 });
  assert.deepEqual(byGroup.g2, { from: 11, to: 12 });
  assert.equal(total, 4);
  assert.equal(numberLabel(byQuestion.q2), '11–12');
});

test('câu chưa có đáp án đúng không tính điểm', () => {
  const draft = { id: 'g9', type: 'TRUE_FALSE_NOT_GIVEN', questions: [{ id: 'q9', correctValue: null }] };
  assert.deepEqual(gradeQuestion(draft, draft.questions[0], 'TRUE'), { correct: false, points: 0, maxPoints: 0, noKey: true });
  assert.equal(hasAnswerKey(gap, gap.questions[0]), true);
  assert.equal(hasAnswerKey({ type: 'GAP_FILL' }, { acceptedAnswers: ['  '] }), false);
});

test('chấm cả bài', () => {
  const passage = { questionGroups: [mc, mc2, gap, match, tfng] };
  const r = gradePassage(passage, { q1: ['B'], q2: ['A', 'D'], q3: '10%', q5: 'i', q6: 'NOT_GIVEN' });
  assert.equal(r.points, 5);
  assert.equal(r.maxPoints, 7);
  assert.equal(r.answered, 5);
});

test('đếm đoạn: ưu tiên nhãn A., B. có sẵn, các dòng giữa hai nhãn cùng một đoạn', async () => {
  const { countParagraphs, countLabelledParagraphs } = await import('../readingGrader.js');
  const html = '<p>A.First</p><p>more</p><p>B. Second</p><p>x</p><p>y</p><p>C) Third</p><p></p>';
  assert.equal(countLabelledParagraphs(html), 3);
  assert.equal(countParagraphs(html), 3);
  assert.equal(countParagraphs('<p>One</p><p>Two</p><p> </p>'), 2);
  assert.equal(countLabelledParagraphs('<p>A lovely day</p><p>B</p>'), 0);
});
