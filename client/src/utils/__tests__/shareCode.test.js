// [READING] Chạy: cd client && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractShareCode, formatShareCode, formatShareCodeInput, normalizeShareCode } from '../shareCode.js';

test('chuẩn hóa mã: hoa/thường, dấu gạch, khoảng trắng, tiền tố', () => {
  assert.equal(normalizeShareCode('LXR-7K3M-9QPD-2HXA'), '7K3M9QPD2HXA');
  assert.equal(normalizeShareCode('lxr 7k3m 9qpd 2hxa'), '7K3M9QPD2HXA');
  assert.equal(normalizeShareCode('7K3M-9QPD-2HXA'), '7K3M9QPD2HXA');
});

test('sai định dạng trả null (độ dài, ký tự dễ nhầm)', () => {
  assert.equal(normalizeShareCode('LXR-7K3M-9QPD'), null);
  assert.equal(normalizeShareCode('7K3M9QPD2HX0'), null);
  assert.equal(normalizeShareCode('7K3M9QPD2HXO'), null);
  assert.equal(normalizeShareCode(''), null);
});

test('định dạng hiển thị và định dạng khi gõ', () => {
  assert.equal(formatShareCode('7K3M9QPD2HXA'), 'LXR-7K3M-9QPD-2HXA');
  assert.equal(formatShareCodeInput('7k3m9q'), 'LXR-7K3M-9Q');
  assert.equal(formatShareCodeInput('LXR-7K3M-9QPD-2HXA-EXTRA'), 'LXR-7K3M-9QPD-2HXA');
  assert.equal(formatShareCodeInput(''), '');
});

test('tìm mã trong đoạn văn dán vào', () => {
  assert.equal(extractShareCode('Mã bài đọc: LXR-7K3M-9QPD-2HXA nhé bạn'), '7K3M9QPD2HXA');
  assert.equal(extractShareCode('không có mã'), null);
});
