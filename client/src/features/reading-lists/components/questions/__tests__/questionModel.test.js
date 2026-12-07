// [READING] Chạy: cd client && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countMissingAnswers,
  createGroup,
  DEFAULT_TFNG_INSTRUCTIONS,
  defaultTfngInstruction,
  hydrateParsedGroup,
  isDefaultTfngInstruction,
  keyAt,
  newObjectId,
  rekeySharedOptions,
  toQuestionSetPayload,
  validateGroups,
} from '../questionModel.js';

test('id client có dạng ObjectId để server giữ nguyên', () => {
  assert.match(newObjectId(), /^[a-f0-9]{24}$/);
});

test('ký hiệu La Mã và chữ cái', () => {
  assert.equal(keyAt(3, 'ROMAN'), 'iv');
  assert.equal(keyAt(2), 'C');
});

test('nhóm mới chưa điền thì báo lỗi đúng câu', () => {
  const g = createGroup('TRUE_FALSE_NOT_GIVEN');
  const r = validateGroups([g]);
  assert.equal(r.first, 'Nhóm 1, câu 1: đề bài không được để trống.');
  g.questions[0].prompt = 'X';
  // Soạn dở: chưa chọn đáp án vẫn lưu được, chia sẻ thì bắt buộc
  assert.equal(validateGroups([g]).first, null);
  assert.equal(countMissingAnswers([g]), 1);
  assert.equal(validateGroups([g], { requireAnswers: true }).first, 'Nhóm 1, câu 1: chưa chọn đáp án đúng.');
  g.questions[0].correctValue = 'NOT_GIVEN';
  assert.equal(validateGroups([g], { requireAnswers: true }).first, null);
  assert.equal(countMissingAnswers([g]), 0);
});

test('matching trùng đáp án khi không cho dùng lại', () => {
  const g = createGroup('MATCHING');
  g.sharedOptions = g.sharedOptions.map((o) => ({ ...o, text: 'x' }));
  g.questions = [
    { id: 'a', prompt: 'P1', correctKey: 'A' },
    { id: 'b', prompt: 'P2', correctKey: 'A' },
  ];
  assert.match(validateGroups([g]).first, /câu 2: lựa chọn A đã là đáp án của câu 1/);
  g.allowReuse = true;
  assert.equal(validateGroups([g]).first, null);
});

test('đổi kiểu ký hiệu giữ đáp án đúng', () => {
  const g = createGroup('MATCHING');
  g.questions[0].correctKey = 'B';
  const next = rekeySharedOptions(g, g.sharedOptions, 'ROMAN');
  assert.deepEqual(next.sharedOptions.map((o) => o.key), ['i', 'ii', 'iii']);
  assert.equal(next.questions[0].correctKey, 'ii');
});

test('summary lệch số chỗ trống', () => {
  const g = createGroup('GAP_FILL');
  g.layout = 'SUMMARY';
  g.content = 'In [[1]] the city ...';
  g.questions = [
    { id: 'a', acceptedAnswers: ['1990'] },
    { id: 'b', acceptedAnswers: ['x'] },
  ];
  assert.match(validateGroups([g]).first, /đang có 1 chỗ trống cho 2 câu/);
  g.content += ' [[2]]';
  assert.equal(validateGroups([g]).first, null);
});

test('payload chỉ giữ trường của đúng dạng', () => {
  const g = createGroup('MULTIPLE_CHOICE');
  const p = toQuestionSetPayload('0', [g]);
  assert.equal(p.questionStartNumber, 1);
  assert.equal(p.groups[0].layout, null);
  assert.equal(p.groups[0].questions[0].options.length, 4);
  assert.deepEqual(p.groups[0].questions[0].acceptedAnswers, []);
});

test('mẫu hướng dẫn mặc định cho TFNG và YNNG', () => {
  const g = createGroup('TRUE_FALSE_NOT_GIVEN');
  assert.equal(g.variant, 'TFNG');
  assert.equal(g.instruction, DEFAULT_TFNG_INSTRUCTIONS.TFNG);
  assert.match(defaultTfngInstruction('YNNG'), /YES - if the statement agrees with the views\/claims of the writer/);
  assert.equal(isDefaultTfngInstruction(g.instruction), true);
  assert.equal(isDefaultTfngInstruction('Custom instruction'), false);

  const parsedYnng = hydrateParsedGroup({ type: 'TRUE_FALSE_NOT_GIVEN', variant: 'YNNG', instruction: null, questions: [] });
  assert.equal(parsedYnng.instruction, DEFAULT_TFNG_INSTRUCTIONS.YNNG);
});
