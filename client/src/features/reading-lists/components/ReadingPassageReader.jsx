import React, { useEffect, useState, useRef } from 'react';
import { isTouchDevice } from '../../../hooks/useMediaQuery'; // [MOBILE]
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle, Color, FontSize } from '@tiptap/extension-text-style';
import { TableKit } from '@tiptap/extension-table';
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const HIGHLIGHT_SWATCHES = [
  { label: 'Vàng (Từ mới)', value: '#fef08a' },
  { label: 'Xanh lá (Bằng chứng)', value: '#bbf7d0' },
  { label: 'Xanh lam (Ngữ pháp)', value: '#bae6fd' },
  { label: 'Cam (Lưu ý)', value: '#fed7aa' },
  { label: 'Hồng (Cạm bẫy)', value: '#fecdd3' },
  { label: 'Tím (Collocation)', value: '#e9d5ff' },
];

const SENTENCE_ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc',
  'eg', 'ie', 'no', 'fig', 'inc', 'ltd', 'co', 'corp', 'jan', 'feb',
  'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
  'am', 'pm', 'us', 'uk',
]);

function isNonSentencePeriod(text, dotIdx) {
  const prevChar = dotIdx > 0 ? text[dotIdx - 1] : '';
  const nextChar = dotIdx + 1 < text.length ? text[dotIdx + 1] : '';
  // Số thập phân (vd: 3.5, $92.55)
  if (/\d/.test(prevChar) && /\d/.test(nextChar)) return true;
  // Viết tắt dạng e.g., i.e., a.m., p.m., U.S., U.K.
  const beforeSlice = text.slice(0, dotIdx);
  if (/(?:^|[\s([{"'“‘])[A-Za-z]\.[A-Za-z]$/i.test(beforeSlice)) return true;
  const wordMatch = beforeSlice.match(/([A-Za-z]+)$/);
  if (!wordMatch) return false;
  const word = wordMatch[1];
  // Ký tự viết tắt 1 chữ hoa (vd: J. K. Rowling)
  if (word.length === 1 && /^[A-Z]$/.test(word)) return true;
  return SENTENCE_ABBREVIATIONS.has(word.toLowerCase());
}

/**
 * Trích xuất trọn vẹn câu chứa từ/cụm từ đang bôi đen trong đoạn văn hiện tại,
 * tránh cắt nhầm ở các từ viết tắt phổ biến (Ms., Mr., Dr., e.g., số thập phân...).
 */
function extractSentenceContext(rawBefore, selectedText, rawAfter) {
  let startIdx = 0;
  for (let i = rawBefore.length - 1; i >= 0; i--) {
    const ch = rawBefore[i];
    if (ch === '\n' || ch === '\r') {
      startIdx = i + 1;
      break;
    }
    if ((ch === '.' || ch === '!' || ch === '?') && i + 1 < rawBefore.length && /[\s"”'’)\]]/.test(rawBefore[i + 1])) {
      if (ch === '.' && isNonSentencePeriod(rawBefore, i)) continue;
      // Bỏ qua dấu ngoặc kép/ngoặc đơn đóng liền sau dấu kết câu
      let boundary = i + 1;
      while (boundary < rawBefore.length && /["”'’)\]]/.test(rawBefore[boundary])) {
        boundary++;
      }
      if (boundary < rawBefore.length && /\s/.test(rawBefore[boundary])) {
        startIdx = boundary + 1;
        break;
      }
    }
  }

  const fullText = `${rawBefore}${selectedText}${rawAfter}`;
  const afterBaseOffset = rawBefore.length + selectedText.length;

  let endIdx = rawAfter.length;
  for (let i = 0; i < rawAfter.length; i++) {
    const ch = rawAfter[i];
    if (ch === '\n' || ch === '\r') {
      endIdx = i;
      break;
    }
    if (ch === '.' || ch === '!' || ch === '?') {
      if (ch === '.' && isNonSentencePeriod(fullText, afterBaseOffset + i)) continue;
      let boundary = i + 1;
      while (boundary < rawAfter.length && /["”'’)\]]/.test(rawAfter[boundary])) {
        boundary++;
      }
      if (boundary >= rawAfter.length || /\s/.test(rawAfter[boundary])) {
        endIdx = boundary;
        break;
      }
    }
  }

  const sentenceBefore = rawBefore.slice(startIdx);
  const sentenceAfter = rawAfter.slice(0, endIdx);
  const sentence = `${sentenceBefore}${selectedText}${sentenceAfter}`.replace(/\s+/g, ' ').trim();
  return {
    sentence,
    before: sentenceBefore.trim(),
    after: sentenceAfter.trim(),
  };
}

/**
 * Tự động cắt tỉa khoảng trắng thừa ở đầu và cuối selection
 * để tránh việc highlight bị dính khoảng trắng giữa các từ.
 */
export function trimSelectionRange(doc, from, to) {
  let start = from;
  let end = to;

  while (start < end) {
    const char = doc.textBetween(start, start + 1, '');
    if (char && /^\s$/.test(char)) {
      start++;
    } else {
      break;
    }
  }

  while (end > start) {
    const char = doc.textBetween(end - 1, end, '');
    if (char && /^\s$/.test(char)) {
      end--;
    } else {
      break;
    }
  }

  return { from: start, to: end, isValid: start < end };
}

/**
 * Tìm phạm vi [from, to] của khối highlight tại một vị trí doc pos.
 * Phục vụ tính năng double click để xóa nhanh toàn bộ khối highlight.
 */
export function getHighlightRangeAtPos(doc, pos) {
  if (!doc || pos < 0 || pos > doc.content.size) return null;

  let $pos = doc.resolve(pos);
  let mark = $pos.marks().find((m) => m.type.name === 'highlight');

  // Nếu vị trí rơi vào boundary ở cuối mark, thử lùi lại 1 vị trí
  if (!mark && pos > 0) {
    const $prev = doc.resolve(pos - 1);
    mark = $prev.marks().find((m) => m.type.name === 'highlight');
    if (mark) {
      $pos = $prev;
    }
  }

  if (!mark) return null;

  const parent = $pos.parent;
  const start = $pos.start();
  let from = null;
  let to = null;

  let currentPos = start;
  for (let i = 0; i < parent.childCount; i++) {
    const child = parent.child(i);
    const childStart = currentPos;
    const childEnd = currentPos + child.nodeSize;

    const hasMark = child.marks.some((m) => m.type.name === 'highlight');
    if (hasMark) {
      if (childStart <= $pos.pos && $pos.pos <= childEnd) {
        if (from === null) from = childStart;
        to = childEnd;
      } else if (from !== null && childStart === to) {
        to = childEnd;
      }
    } else {
      if (from !== null) break;
    }
    currentPos = childEnd;
  }

  // Mở rộng về phía trước nếu khối highlight trải dài qua nhiều node con liền kề
  if (from !== null) {
    let checkPos = start;
    let expandedFrom = from;
    for (let i = 0; i < parent.childCount; i++) {
      const child = parent.child(i);
      const childStart = checkPos;
      const childEnd = checkPos + child.nodeSize;
      if (child.marks.some((m) => m.type.name === 'highlight')) {
        if (childEnd === expandedFrom) {
          expandedFrom = childStart;
        }
      }
      checkPos = childEnd;
    }
    from = expandedFrom;
  }

  return from !== null && to !== null ? { from, to } : null;
}

export const autoVocabPluginKey = new PluginKey('autoVocabHighlight');
export const evidencePluginKey = new PluginKey('evidenceHighlight');

/**
 * Xác định vị trí [from, to] trong ProseMirror doc cho một đoạn dẫn chứng đã lưu.
 * Ưu tiên [from, to] gốc nếu text khớp; nếu văn bản bài đọc vừa được sửa thì dò lại theo text.
 */
export function resolveEvidenceRange(doc, span) {
  if (!doc || !span) return null;
  const max = doc.content.size;
  const text = typeof span.text === 'string' ? span.text : '';
  if (
    typeof span.from === 'number' &&
    typeof span.to === 'number' &&
    span.from >= 0 &&
    span.to <= max &&
    span.from < span.to
  ) {
    if (!text || doc.textBetween(span.from, span.to, ' ').trim() === text.trim()) {
      return { from: span.from, to: span.to };
    }
  }
  const needle = text.trim();
  if (!needle) return null;

  let matched = null;
  doc.descendants((node, pos) => {
    if (matched || !node.isTextblock) return;
    const blockText = node.textBetween(0, node.content.size, ' ');
    const idx = blockText.indexOf(needle);
    if (idx !== -1) {
      // Quy đổi offset textblock -> pos trong doc
      let offset = 0;
      let startPos = null;
      let endPos = null;
      node.forEach((child, childOffset) => {
        if (endPos !== null) return;
        const childLen = child.isText ? child.text.length : child.nodeSize;
        const childStartOffset = offset;
        const childEndOffset = offset + childLen;
        if (startPos === null && idx >= childStartOffset && idx < childEndOffset) {
          startPos = pos + 1 + childOffset + (idx - childStartOffset);
        }
        if (startPos !== null && idx + needle.length <= childEndOffset) {
          endPos = pos + 1 + childOffset + (idx + needle.length - childStartOffset);
        }
        offset = childEndOffset;
      });
      if (startPos !== null && endPos !== null && startPos < endPos) {
        matched = { from: startPos, to: endPos };
      }
    }
  });
  return matched;
}

/**
 * Tạo Decoration ProseMirror cho đoạn dẫn chứng của câu hỏi đang chọn/đang xem (nền đỏ #E31E24, chữ trắng).
 * Khi không có câu nào đang chọn hoặc đang xem thì trả về rỗng để giữ bài đọc sạch.
 */
export function buildEvidenceDecorations(
  doc,
  evidenceByQuestion = {},
  activeQuestionId = null,
  questionLabels = {}
) {
  if (!doc || !evidenceByQuestion || !activeQuestionId) return DecorationSet.empty;
  const spans = evidenceByQuestion[activeQuestionId];
  if (!Array.isArray(spans) || spans.length === 0) return DecorationSet.empty;

  const decorations = [];
  const label = questionLabels?.[activeQuestionId];
  const tooltip = label
    ? `Dẫn chứng Câu ${label} (nhấn đúp để xóa)`
    : 'Dẫn chứng câu hỏi (nhấn đúp để xóa)';

  for (const span of spans) {
    const range = resolveEvidenceRange(doc, span);
    if (!range || range.from >= range.to) continue;
    decorations.push(
      Decoration.inline(range.from, range.to, {
        class: 'evidence-highlight',
        'data-evidence-qid': String(activeQuestionId),
        'data-evidence-id': String(span.id || ''),
        title: tooltip,
      })
    );
  }

  return decorations.length ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

const NON_VERB_PHRASE_STARTERS = new Set([
  'a', 'an', 'the', 'as', 'in', 'on', 'at', 'of', 'for', 'to', 'by', 'with', 'from', 'into', 'out',
  'up', 'down', 'over', 'under', 'about', 'through', 'between', 'among', 'without', 'within', 'beyond',
  'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
]);

/**
 * Mở rộng biến thể cho cụm từ nhiều từ (collocation, phrasal verb, idiom):
 * - Tự loại bỏ placeholder cuối cụm kiểu "doing sth", "sth", "sb", "something", "somebody", "v-ing"...
 *   (VD: "as a means of doing sth" -> khớp được "as a means of" trong bài đọc)
 * - Mở rộng chia thì cơ bản cho động từ đầu cụm (VD: "settle down" -> "settled down", "settling down")
 */
function expandPhraseVariants(phrase, normalizedPos = '') {
  const clean = (phrase || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!clean) return [];
  const baseCandidates = new Set([clean]);

  // Bỏ phần trong ngoặc đơn: "as a means of (doing sth)" -> "as a means of"
  const noParens = clean.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (noParens && noParens.split(' ').length >= 2) {
    baseCandidates.add(noParens);
  }

  // Bỏ các placeholder học từ ở cuối cụm (giữ ít nhất 2 từ để tránh biến thành 1 từ quá phổ thông)
  const stripTrailingPlaceholders = (text) => {
    let cur = text;
    let prev = '';
    while (cur !== prev) {
      prev = cur;
      cur = cur
        .replace(/\s+(?:to\s+)?(?:do|doing)\s+(?:sth|something|sb|somebody|someone|it)$/i, '')
        .replace(/\s+(?:sth|sb|something|somebody|someone|oneself|one's|v-ing|v_ing|v0|v1|v2|v3|\.\.\.|…)$/i, '')
        .trim();
    }
    return cur;
  };

  for (const cand of Array.from(baseCandidates)) {
    const stripped = stripTrailingPlaceholders(cand);
    if (stripped && stripped.split(' ').length >= 2) {
      baseCandidates.add(stripped);
    }
  }

  const variants = new Set(baseCandidates);

  // Mở rộng thì chia cơ bản cho động từ đầu cụm (VD: "settle down" -> "settled down", "settling down")
  for (const cand of baseCandidates) {
    const parts = cand.split(' ');
    if (parts.length < 2) continue;
    const first = parts[0];
    const rest = parts.slice(1).join(' ');
    if (!first || first.length < 2 || NON_VERB_PHRASE_STARTERS.has(first)) continue;
    if (normalizedPos === 'phrasal_verb' || normalizedPos === 'collocation' || !normalizedPos) {
      variants.add(`${first}s ${rest}`);
      if (/(s|x|z|ch|sh)$/.test(first)) variants.add(`${first}es ${rest}`);
      if (first.endsWith('e')) {
        variants.add(`${first}d ${rest}`);
        variants.add(`${first.slice(0, -1)}ing ${rest}`);
      } else if (first.endsWith('y') && first.length > 2 && !/[aeiou]y$/.test(first)) {
        variants.add(`${first.slice(0, -1)}ies ${rest}`);
        variants.add(`${first.slice(0, -1)}ied ${rest}`);
        variants.add(`${first}ing ${rest}`);
      } else {
        variants.add(`${first}ed ${rest}`);
        variants.add(`${first}ing ${rest}`);
      }
    }
  }

  return Array.from(variants).filter((v) => v && v.length >= 2);
}

/**
 * Mở rộng các biến thể hình thái học của từ vựng tiếng Anh theo đúng từ loại (pos),
 * tránh việc danh từ đuôi -ing (vd: accounting, marketing) bị cắt thành động từ gốc (account, market)
 * hoặc tính từ/trạng từ bị tự thêm đuôi chia thì sai ngữ pháp.
 */
function expandWordVariants(word, pos = '') {
  const w = (word || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!w || w.length < 2) return [w];
  const normalizedPos = (pos || '').trim().toLowerCase();

  // Cụm nhiều từ (phrasal verb, collocation, idiom): xử lý placeholder & biến thể động từ đầu cụm
  if (w.includes(' ')) {
    return expandPhraseVariants(w, normalizedPos);
  }
  const variants = new Set([w]);
  if (normalizedPos === 'phrasal_verb' || normalizedPos === 'collocation' || normalizedPos === 'idiom') {
    return Array.from(variants);
  }

  // Tính từ / trạng từ: chỉ khớp chính xác từ gốc (không tự thêm -s/-ed/-ing)
  if (normalizedPos === 'adj' || normalizedPos === 'adjective' || normalizedPos === 'adv' || normalizedPos === 'adverb') {
    return Array.from(variants);
  }

  // Danh từ: chỉ mở rộng dạng số ít / số nhiều, KHÔNG cắt hoặc thêm đuôi -ing / -ed
  if (normalizedPos === 'n' || normalizedPos === 'noun') {
    if (w.endsWith('ies') && w.length > 4) {
      variants.add(w.slice(0, -3) + 'y');
    } else if (w.endsWith('es') && w.length > 3) {
      variants.add(w.slice(0, -2));
      variants.add(w.slice(0, -1));
    } else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
      variants.add(w.slice(0, -1));
    } else {
      variants.add(w + 's');
      if (/(s|x|z|ch|sh)$/.test(w)) {
        variants.add(w + 'es');
      }
      if (w.endsWith('y') && w.length > 2 && !/[aeiou]y$/.test(w)) {
        variants.add(w.slice(0, -1) + 'ies');
      }
    }
    return Array.from(variants).filter((v) => v && v.length >= 2);
  }

  // Động từ (hoặc chưa rõ từ loại): mở rộng các thì chia thông dụng
  // 1. Nếu từ đang lưu có đuôi -ed (VD: started -> start, starts, starting)
  if (w.endsWith('ed') && w.length > 3) {
    const base = w.slice(0, -2);
    variants.add(base);
    variants.add(base + 's');
    variants.add(base + 'ing');
    if (base.endsWith('i') && base.length > 2) {
      variants.add(base.slice(0, -1) + 'y'); // studied -> study
    }
    if (w.endsWith('ied') && w.length > 4) {
      variants.add(w.slice(0, -3) + 'y');
    }
  }

  // 2. Nếu từ đang lưu có đuôi -ing (chỉ áp dụng khi là động từ rõ ràng; nếu chưa rõ pos thì tránh cắt nhầm danh từ -ing)
  if (normalizedPos === 'v' || normalizedPos === 'verb') {
    if (w.endsWith('ing') && w.length > 4) {
      const base = w.slice(0, -3);
      variants.add(base);
      variants.add(base + 'ed');
      variants.add(base + 's');
      variants.add(base + 'e'); // making -> make
    }
  }

  // 3. Nếu từ đang lưu có đuôi -es hoặc -s (VD: watches -> watch)
  if (w.endsWith('es') && w.length > 3) {
    variants.add(w.slice(0, -2));
  } else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
    variants.add(w.slice(0, -1));
  }

  // 4. Mở rộng từ dạng nguyên mẫu sang các thì chia thông dụng
  variants.add(w + 's');
  variants.add(w + 'es');
  if (normalizedPos === 'v' || normalizedPos === 'verb' || !w.endsWith('ing')) {
    variants.add(w + 'ed');
    variants.add(w + 'ing');
  }

  // Đuôi -e: compete -> competed, competing
  if (w.endsWith('e')) {
    variants.add(w + 'd');
    variants.add(w.slice(0, -1) + 'ing');
  }

  // Đuôi -y: study -> studies, studied, studying
  if (w.endsWith('y') && w.length > 2 && !/[aeiou]y$/.test(w)) {
    variants.add(w.slice(0, -1) + 'ies');
    variants.add(w.slice(0, -1) + 'ied');
  }

  return Array.from(variants).filter((v) => v && v.length >= 2);
}

/**
 * Xây dựng tập hợp Decoration ProseMirror để tự động highlight màu đỏ
 * tất cả các từ vựng thuộc danh sách bài đọc đang có trong document.
 */
export function buildVocabDecorations(doc, vocabs = [], activeWord = '') {
  if (!doc || !vocabs || vocabs.length === 0) return DecorationSet.empty;

  const decorations = [];
  const vocabMap = new Map();
  const wordToPrimaryMap = new Map();

  for (const v of vocabs) {
    const rawWord = (typeof v === 'string' ? v : v?.word || '').trim();
    if (rawWord.length > 0) {
      const lower = rawWord.toLowerCase();
      vocabMap.set(lower, v);
      wordToPrimaryMap.set(lower, lower);

      const vocabPos = typeof v === 'object' ? (v?.pos || v?.partOfSpeech || '') : '';
      const variants = expandWordVariants(lower, vocabPos);
      for (const variant of variants) {
        if (!wordToPrimaryMap.has(variant)) {
          wordToPrimaryMap.set(variant, lower);
        }
      }
    }
  }

  const searchWords = Array.from(wordToPrimaryMap.keys()).sort((a, b) => b.length - a.length);
  if (searchWords.length === 0) return DecorationSet.empty;

  // Thoát các ký tự đặc biệt trong regex và cho phép khoảng trắng linh hoạt giữa các từ trong cụm
  const escaped = searchWords.map((w) =>
    w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  );
  const regex = new RegExp(`(?<![a-zA-Z0-9])(${escaped.join('|')})(?![a-zA-Z0-9])`, 'gi');
  const activeLower = (activeWord || '').trim().toLowerCase();

  // Duyệt theo từng textblock để cụm nhiều từ vẫn khớp được ngay cả khi bị tách qua thẻ <mark> / <em> / <strong>
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;

    const segments = [];
    let blockText = '';
    node.forEach((child, childOffset) => {
      if (child.isText) {
        const start = blockText.length;
        blockText += child.text;
        segments.push({
          start,
          end: blockText.length,
          docPos: pos + 1 + childOffset,
        });
      } else {
        blockText += ' ';
      }
    });

    if (!blockText || segments.length === 0) return;

    const mapOffsetToDocPos = (offset, isEnd = false) => {
      for (const seg of segments) {
        if (isEnd ? offset >= seg.start && offset <= seg.end : offset >= seg.start && offset < seg.end) {
          return seg.docPos + (offset - seg.start);
        }
      }
      return null;
    };

    let match;
    regex.lastIndex = 0;

    while ((match = regex.exec(blockText)) !== null) {
      const matchedText = match[0];
      const matchedNormalized = matchedText.replace(/\s+/g, ' ').trim().toLowerCase();
      const primaryWord = wordToPrimaryMap.get(matchedNormalized) || matchedNormalized;
      const from = mapOffsetToDocPos(match.index, false);
      const to = mapOffsetToDocPos(match.index + matchedText.length, true);
      if (from === null || to === null || from >= to) continue;

      const vocabItem = vocabMap.get(primaryWord) || {};
      const meaning = typeof vocabItem === 'object' ? (vocabItem.meaning || vocabItem.vietnameseDefinition || '') : '';
      const tooltip = meaning ? `${matchedText}: ${meaning}` : `Từ vựng trong bài: ${matchedText}`;

      const isActive =
        activeLower &&
        (primaryWord === activeLower || matchedNormalized === activeLower);

      decorations.push(
        Decoration.inline(from, to, {
          class: `auto-vocab-highlight ${isActive ? 'is-active-vocab' : ''}`,
          'data-vocab-word': primaryWord,
          'data-vocab-text': matchedText,
          title: tooltip,
        })
      );
    }
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Làm sạch đoạn văn bản người dùng bôi đen để điền sẵn vào form Thêm từ vựng.
 * Bỏ dấu câu thừa ở hai đầu và giới hạn độ dài hợp lý (tối đa 8 từ / 80 ký tự) để không hiện khi bôi cả đoạn dài.
 */
function cleanSelectedVocabText(rawText) {
  if (typeof rawText !== 'string') return '';
  const cleaned = rawText
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s"'“”‘’()[\]{},.;:!?—–-]+|[\s"'“”‘’()[\]{},.;:!?—–-]+$/g, '')
    .trim();
  if (!cleaned || cleaned.length > 80 || !/[a-zA-Z]/.test(cleaned)) return '';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 8) return '';
  return cleaned;
}

export default function ReadingPassageReader({
  content = '',
  quickHighlightColor = '#fef08a',
  isQuickHighlightActive = false,
  onSaveHighlight,
  vocabs = [],
  activeVocabWord = '',
  onSelectVocabWord,
  evidenceByQuestion = {},
  armedEvidence = null,
  focusedEvidence = null,
  questionLabels = {},
  onAddEvidenceHighlight,
  onRemoveEvidenceHighlight,
  onAddVocabFromSelection,
  paragraphLabels = false, // [READING] nhãn đoạn A, B, C… (đề ghép tiêu đề, zdocument/reading.md mục 4.3.1)
  disableHighlightUndo = false,
}) {
  const containerRef = useRef(null);
  const bubbleRef = useRef(null);
  const highlightHistoryRef = useRef({ past: [], future: [] });
  const disableHighlightUndoRef = useRef(disableHighlightUndo);
  useEffect(() => {
    disableHighlightUndoRef.current = disableHighlightUndo;
  }, [disableHighlightUndo]);
  const [bubblePos, setBubblePos] = useState(null);
  const onSaveHighlightRef = useRef(onSaveHighlight);
  const vocabsRef = useRef(vocabs);
  const activeWordRef = useRef(activeVocabWord);
  const onSelectVocabRef = useRef(onSelectVocabWord);
  const evidenceRef = useRef(evidenceByQuestion);
  const focusedEvidenceQidRef = useRef(armedEvidence?.questionId || focusedEvidence?.questionId || null);
  const questionLabelsRef = useRef(questionLabels);
  const armedEvidenceRef = useRef(armedEvidence);
  const onAddEvidenceRef = useRef(onAddEvidenceHighlight);
  const onRemoveEvidenceRef = useRef(onRemoveEvidenceHighlight);

  useEffect(() => {
    onSaveHighlightRef.current = onSaveHighlight;
  }, [onSaveHighlight]);

  useEffect(() => {
    vocabsRef.current = vocabs;
  }, [vocabs]);

  useEffect(() => {
    activeWordRef.current = activeVocabWord;
  }, [activeVocabWord]);

  useEffect(() => {
    onSelectVocabRef.current = onSelectVocabWord;
  }, [onSelectVocabWord]);

  useEffect(() => {
    evidenceRef.current = evidenceByQuestion;
  }, [evidenceByQuestion]);

  useEffect(() => {
    const activeEvidenceQid = armedEvidence?.questionId || focusedEvidence?.questionId || null;
    focusedEvidenceQidRef.current = activeEvidenceQid;
    armedEvidenceRef.current = armedEvidence;
    if (activeEvidenceQid) setBubblePos(null);
  }, [armedEvidence, focusedEvidence]);

  useEffect(() => {
    questionLabelsRef.current = questionLabels;
  }, [questionLabels]);

  useEffect(() => {
    onAddEvidenceRef.current = onAddEvidenceHighlight;
  }, [onAddEvidenceHighlight]);

  useEffect(() => {
    onRemoveEvidenceRef.current = onRemoveEvidenceHighlight;
  }, [onRemoveEvidenceHighlight]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Highlight.configure({
        multicolor: true,
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        alignments: ['left', 'center', 'right', 'justify'],
      }),
      TextStyle,
      Color,
      FontSize,
      TableKit.configure({
        table: {
          resizable: false,
          renderWrapper: true,
        },
      }),
      Extension.create({
        name: 'autoVocabHighlight',
        addProseMirrorPlugins() {
          return [
            new Plugin({
              key: autoVocabPluginKey,
              state: {
                init(config, instance) {
                  return buildVocabDecorations(instance.doc, vocabsRef.current, activeWordRef.current);
                },
                apply(tr, oldSet, oldState, newState) {
                  const meta = tr.getMeta(autoVocabPluginKey);
                  if (meta !== undefined) {
                    return buildVocabDecorations(
                      newState.doc,
                      meta.vocabs ?? vocabsRef.current,
                      meta.activeWord ?? activeWordRef.current
                    );
                  }
                  if (tr.docChanged) {
                    return buildVocabDecorations(newState.doc, vocabsRef.current, activeWordRef.current);
                  }
                  return oldSet;
                },
              },
              props: {
                decorations(state) {
                  return (
                    autoVocabPluginKey.getState(state) ||
                    buildVocabDecorations(state.doc, vocabsRef.current, activeWordRef.current)
                  );
                },
              },
            }),
          ];
        },
      }),
      Extension.create({
        name: 'evidenceHighlight',
        addProseMirrorPlugins() {
          return [
            new Plugin({
              key: evidencePluginKey,
              state: {
                init(config, instance) {
                  return buildEvidenceDecorations(
                    instance.doc,
                    evidenceRef.current,
                    focusedEvidenceQidRef.current,
                    questionLabelsRef.current
                  );
                },
                apply(tr, oldSet, oldState, newState) {
                  const meta = tr.getMeta(evidencePluginKey);
                  if (meta !== undefined) {
                    return buildEvidenceDecorations(
                      newState.doc,
                      meta.evidenceByQuestion ?? evidenceRef.current,
                      meta.focusedQuestionId !== undefined
                        ? meta.focusedQuestionId
                        : focusedEvidenceQidRef.current,
                      meta.questionLabels ?? questionLabelsRef.current
                    );
                  }
                  if (tr.docChanged) {
                    return buildEvidenceDecorations(
                      newState.doc,
                      evidenceRef.current,
                      focusedEvidenceQidRef.current,
                      questionLabelsRef.current
                    );
                  }
                  return oldSet;
                },
              },
              props: {
                decorations(state) {
                  return (
                    evidencePluginKey.getState(state) ||
                    buildEvidenceDecorations(
                      state.doc,
                      evidenceRef.current,
                      focusedEvidenceQidRef.current,
                      questionLabelsRef.current
                    )
                  );
                },
              },
            }),
          ];
        },
      }),
    ],
    content: content || '',
    editable: false,
    editorProps: {
      handleClick: (view, pos, event) => {
        if (armedEvidenceRef.current || focusedEvidenceQidRef.current) return false;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim()) return false;
        const targetEl = event?.target?.nodeType === 3 ? event.target.parentElement : event?.target;
        const vocabEl = targetEl?.closest ? targetEl.closest('.auto-vocab-highlight') : null;
        if (vocabEl) {
          const word = vocabEl.getAttribute('data-vocab-word');
          if (word && onSelectVocabRef.current) {
            onSelectVocabRef.current(word);
            return true;
          }
        }
        return false;
      },
      handleDoubleClick: (view, pos, event) => {
        const targetEl = event?.target?.nodeType === 3 ? event.target.parentElement : event?.target;
        const evidenceEl = targetEl?.closest ? targetEl.closest('.evidence-highlight') : null;
        if (evidenceEl) {
          const qid = evidenceEl.getAttribute('data-evidence-qid');
          const eid = evidenceEl.getAttribute('data-evidence-id');
          if (qid && eid && onRemoveEvidenceRef.current) {
            event.preventDefault();
            event.stopPropagation();
            window.getSelection()?.removeAllRanges();
            onRemoveEvidenceRef.current(qid, eid);
            return true;
          }
        }
        if (armedEvidenceRef.current?.questionId || focusedEvidenceQidRef.current) {
          return false;
        }
        const highlightRange = getHighlightRangeAtPos(view.state.doc, pos);
        if (highlightRange) {
          event.preventDefault();
          event.stopPropagation();
          handleRemoveHighlightAt(event, pos);
          return true;
        }
        return false;
      },
    },
  });

  // Cập nhật lại các khối auto highlight khi vocabs hoặc activeVocabWord thay đổi
  useEffect(() => {
    vocabsRef.current = vocabs;
    activeWordRef.current = activeVocabWord;
    if (editor && !editor.isDestroyed && editor.view) {
      editor.view.dispatch(
        editor.state.tr.setMeta(autoVocabPluginKey, {
          vocabs,
          activeWord: activeVocabWord,
        })
      );
    }
  }, [editor, vocabs, activeVocabWord]);

  // Cập nhật lại các đoạn dẫn chứng khi thay đổi danh sách hoặc câu đang chọn/đang xem
  useEffect(() => {
    const activeEvidenceQid = armedEvidence?.questionId || focusedEvidence?.questionId || null;
    evidenceRef.current = evidenceByQuestion;
    focusedEvidenceQidRef.current = activeEvidenceQid;
    questionLabelsRef.current = questionLabels;
    if (editor && !editor.isDestroyed && editor.view) {
      editor.view.dispatch(
        editor.state.tr.setMeta(evidencePluginKey, {
          evidenceByQuestion,
          focusedQuestionId: activeEvidenceQid,
          questionLabels,
        })
      );
    }
  }, [editor, evidenceByQuestion, armedEvidence, focusedEvidence, questionLabels]);

  // Cuộn mượt đến đoạn dẫn chứng khi người học ấn nút xem lại trên thẻ câu hỏi
  useEffect(() => {
    if (!focusedEvidence?.questionId || !focusedEvidence?.pulseKey) return undefined;
    const timer = setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      const el = container.querySelector(`[data-evidence-qid="${focusedEvidence.questionId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [focusedEvidence?.questionId, focusedEvidence?.pulseKey]);

  // Đồng bộ nội dung khi content thay đổi từ bên ngoài
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentHtml = editor.getHTML();
      if (content !== currentHtml && (content || currentHtml !== '<p></p>')) {
        editor.commands.setContent(content || '', false);
      }
    }
  }, [content, editor]);

  // Đóng bubble menu khi click vào bất kỳ vùng nào ngoài chính bubble menu (kể cả khoảng trắng trong bài đọc)
  useEffect(() => {
    const handlePointerDown = (e) => {
      if (bubbleRef.current && bubbleRef.current.contains(e.target)) {
        return;
      }
      setBubblePos(null);
    };
    const handleSelectionCollapse = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setBubblePos(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('selectionchange', handleSelectionCollapse);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('selectionchange', handleSelectionCollapse);
    };
  }, []);

  const applyHighlight = async (color, fromPos, toPos) => {
    if (!editor) return;
    let from = fromPos !== undefined ? fromPos : bubblePos?.from;
    let to = toPos !== undefined ? toPos : bubblePos?.to;
    if (from === undefined || to === undefined) return;

    // Tự động cắt tỉa khoảng trắng ở đầu và cuối selection
    if (color) {
      const trimmed = trimSelectionRange(editor.state.doc, from, to);
      if (!trimmed.isValid) {
        setBubblePos(null);
        window.getSelection()?.removeAllRanges();
        return;
      }
      from = trimmed.from;
      to = trimmed.to;
    }

    setBubblePos(null);
    const prevHtml = editor.getHTML();
    editor.setEditable(true);
    if (color) {
      editor.chain().setTextSelection({ from, to }).setHighlight({ color }).run();
    } else {
      editor.chain().setTextSelection({ from, to }).unsetHighlight().run();
    }
    const updatedHtml = editor.getHTML();
    const updatedWordCount = editor.getText().trim().split(/\s+/).filter(Boolean).length;
    editor.setEditable(false);

    if (updatedHtml !== prevHtml) {
      highlightHistoryRef.current.past.push(prevHtml);
      if (highlightHistoryRef.current.past.length > 50) highlightHistoryRef.current.past.shift();
      highlightHistoryRef.current.future = [];
    }

    window.getSelection()?.removeAllRanges();

    if (onSaveHighlightRef.current) {
      await onSaveHighlightRef.current(updatedHtml, updatedWordCount);
    }
  };

  /**
   * Xóa highlight nhanh khi double-click vào đoạn văn bản đã highlight
   */
  const handleRemoveHighlightAt = async (e, customPos) => {
    if (!editor) return;

    const targetElement = e?.target ? (e.target.nodeType === 3 ? e.target.parentElement : e.target) : null;
    if (targetElement?.closest && targetElement.closest('.evidence-highlight')) {
      const evEl = targetElement.closest('.evidence-highlight');
      const qid = evEl.getAttribute('data-evidence-qid');
      const eid = evEl.getAttribute('data-evidence-id');
      if (qid && eid && onRemoveEvidenceRef.current) {
        if (e?.preventDefault) e.preventDefault();
        if (e?.stopPropagation) e.stopPropagation();
        setBubblePos(null);
        window.getSelection()?.removeAllRanges();
        onRemoveEvidenceRef.current(qid, eid);
        return;
      }
    }

    if (armedEvidenceRef.current?.questionId || focusedEvidenceQidRef.current) {
      return;
    }

    let targetPos = customPos;
    if (targetPos === null || targetPos === undefined) {
      const targetElement = e?.target ? (e.target.nodeType === 3 ? e.target.parentElement : e.target) : null;
      const markEl = targetElement?.closest ? targetElement.closest('mark') : null;

      if (markEl && editor.view) {
        try {
          targetPos = editor.view.posAtDOM(markEl, 0);
        } catch {
          // ignore
        }
      }

      if ((targetPos === null || targetPos === undefined) && editor.view && e?.clientX !== undefined && e?.clientY !== undefined) {
        const coords = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
        targetPos = coords?.pos;
      }

      if (targetPos === null || targetPos === undefined) {
        targetPos = editor.state.selection.from;
      }
    }

    const highlightRange = getHighlightRangeAtPos(editor.state.doc, targetPos);
    if (!highlightRange) return;

    if (e?.preventDefault) e.preventDefault();
    if (e?.stopPropagation) e.stopPropagation();

    setBubblePos(null);
    window.getSelection()?.removeAllRanges();

    const prevHtml = editor.getHTML();
    editor.setEditable(true);
    editor.chain().setTextSelection({ from: highlightRange.from, to: highlightRange.to }).unsetHighlight().run();
    const updatedHtml = editor.getHTML();
    const updatedWordCount = editor.getText().trim().split(/\s+/).filter(Boolean).length;
    editor.setEditable(false);

    if (updatedHtml !== prevHtml) {
      highlightHistoryRef.current.past.push(prevHtml);
      if (highlightHistoryRef.current.past.length > 50) highlightHistoryRef.current.past.shift();
      highlightHistoryRef.current.future = [];
    }

    window.getSelection()?.removeAllRanges();

    if (onSaveHighlightRef.current) {
      await onSaveHighlightRef.current(updatedHtml, updatedWordCount);
    }
  };

  const handleDoubleClick = (e) => {
    handleRemoveHighlightAt(e);
  };

  const handleMouseUp = (e) => {
    if (!editor) return;

    // Nếu là click thứ 2 trở lên của double click và đang click vào 1 thẻ highlight:
    // Bỏ qua mouseUp để handleDoubleClick xử lý xóa highlight (tránh hiện bubble menu hay re-highlight)
    const isInEvidenceMode = Boolean(armedEvidenceRef.current?.questionId || focusedEvidenceQidRef.current);
    if (e?.detail >= 2) {
      const targetElement = e.target.nodeType === 3 ? e.target.parentElement : e.target;
      if (
        targetElement?.closest &&
        (targetElement.closest('.evidence-highlight') || (!isInEvidenceMode && targetElement.closest('mark')))
      ) {
        setBubblePos(null);
        return;
      }
    }

    const domSel = window.getSelection();
    if (!domSel || domSel.rangeCount === 0 || domSel.isCollapsed) {
      setBubblePos(null);
      return;
    }

    const { from, to, empty } = editor.state.selection;
    if (empty || from === to) {
      setBubblePos(null);
      return;
    }

    // Tự động cắt tỉa khoảng trắng ở đầu và cuối selection
    const trimmed = trimSelectionRange(editor.state.doc, from, to);
    if (!trimmed.isValid) {
      setBubblePos(null);
      return;
    }

    const validFrom = trimmed.from;
    const validTo = trimmed.to;

    // Nếu đang ở chế độ chọn hoặc đang mở xem dẫn chứng cho một câu hỏi: tô xanh lá emerald (#047857) chữ trắng ngay lập tức
    const activeEvidenceQuestionId = armedEvidenceRef.current?.questionId || focusedEvidenceQidRef.current;
    if (activeEvidenceQuestionId && onAddEvidenceRef.current) {
      const selectedText = editor.state.doc.textBetween(validFrom, validTo, ' ').trim();
      setBubblePos(null);
      window.getSelection()?.removeAllRanges();
      if (selectedText) {
        onAddEvidenceRef.current(activeEvidenceQuestionId, {
          from: validFrom,
          to: validTo,
          text: selectedText,
        });
      }
      return;
    }

    // Nếu chế độ Quick Highlight đang BẬT: áp dụng ngay màu bút dạ quang đã chọn!
    if (isQuickHighlightActive && quickHighlightColor) {
      applyHighlight(quickHighlightColor, validFrom, validTo);
      return;
    }

    // Ngược lại: Hiển thị Floating Bubble Menu ngay trên đoạn text vừa bôi đen
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const containerRect = containerRef.current?.getBoundingClientRect();
      if (containerRect) {
        const selectedText = editor.state.doc.textBetween(validFrom, validTo, ' ');
        const vocabCandidate = cleanSelectedVocabText(selectedText);
        // Trích xuất ngữ cảnh 2 chiều (trước, sau và nguyên câu đầy đủ chứa từ bôi đen) để phân tích từ loại và điền sẵn Ví dụ
        const $from = editor.state.doc.resolve(validFrom);
        const blockStart = $from.start();
        const blockEnd = $from.end();
        const rawBefore = editor.state.doc.textBetween(blockStart, validFrom, ' ');
        const rawAfter = editor.state.doc.textBetween(validTo, blockEnd, ' ');
        const selectionContext = extractSentenceContext(rawBefore, selectedText, rawAfter);
        const showAddVocabBtn = Boolean(onAddVocabFromSelection && vocabCandidate);
        const estimatedWidth = showAddVocabBtn ? 345 : 240;
        // [MOBILE] Trên cảm ứng đặt bong bóng DƯỚI vùng chọn để không trùng menu Sao chép của hệ điều hành
        const top = isTouchDevice()
          ? rect.bottom - containerRect.top + 12
          : Math.max(0, rect.top - containerRect.top - 46);
        const maxLeft = Math.max(10, containerRect.width - estimatedWidth);
        const left = Math.max(10, Math.min(maxLeft, rect.left - containerRect.left + rect.width / 2 - estimatedWidth / 2));
        setBubblePos({ top, left, from: validFrom, to: validTo, vocabCandidate, selectionContext });
      }
    }
  };

  // Phím tắt Ctrl+Z / Cmd+Z (Hoàn tác) và Shift+Ctrl+Z / Ctrl+Y (Làm lại) cho Highlight bài đọc văn bản
  useEffect(() => {
    if (!editor) return undefined;

    const applyHtmlSnapshot = (html) => {
      editor.setEditable(true);
      editor.commands.setContent(html, false);
      const wc = editor.getText().trim().split(/\s+/).filter(Boolean).length;
      editor.setEditable(false);
      setBubblePos(null);
      window.getSelection()?.removeAllRanges();
      if (onSaveHighlightRef.current) {
        onSaveHighlightRef.current(html, wc);
      }
    };

    const handleKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      if (disableHighlightUndoRef.current) return;
      if (armedEvidenceRef.current?.questionId || focusedEvidenceQidRef.current) return;

      const target = e.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      const key = e.key.toLowerCase();
      const hist = highlightHistoryRef.current;

      if (key === 'z' && !e.shiftKey) {
        if (hist.past.length === 0) return;
        e.preventDefault();
        const currentHtml = editor.getHTML();
        const prevHtml = hist.past.pop();
        hist.future.push(currentHtml);
        applyHtmlSnapshot(prevHtml);
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (hist.future.length === 0) return;
        e.preventDefault();
        const currentHtml = editor.getHTML();
        const nextHtml = hist.future.pop();
        hist.past.push(currentHtml);
        applyHtmlSnapshot(nextHtml);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editor]);

  // [MOBILE] Điện thoại không phát mouseup khi chọn văn bản bằng nhấn giữ: mở bong bóng khi vùng chọn ổn định
  const handleMouseUpRef = useRef(null);
  useEffect(() => {
    handleMouseUpRef.current = handleMouseUp;
  });
  useEffect(() => {
    if (!isTouchDevice()) return undefined;
    let timer;
    const onSelectionChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && containerRef.current?.contains(sel.anchorNode)) {
          handleMouseUpRef.current?.();
        }
      }, 350);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, []);

  if (!editor) {
    return (
      <div className="text-xs sm:text-sm text-text-body leading-relaxed whitespace-pre-wrap font-normal">
        {content}
      </div>
    );
  }

  const isEvidenceMode = Boolean(armedEvidence?.questionId || focusedEvidence?.questionId);

  return (
    <div
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onDoubleClick={handleDoubleClick}
      className={`relative tiptap-content tiptap-reader text-xs sm:text-sm text-text-body leading-relaxed max-w-none font-normal select-text ${
        isQuickHighlightActive || isEvidenceMode ? 'cursor-text' : ''
      } ${isEvidenceMode ? 'is-evidence-mode' : ''} ${paragraphLabels ? 'reading-paragraph-labels pl-8 max-sm:pl-7' : ''}`}
    >
      <style>{`
        /* [READING] Nhãn đoạn: chỉ đếm đoạn có chữ, nhãn nằm ở lề trái để không chèn vào nội dung */
        .reading-paragraph-labels .ProseMirror,
        .reading-paragraph-labels { counter-reset: rpara; }
        .reading-paragraph-labels p:not(:empty) { counter-increment: rpara; position: relative; }
        .reading-paragraph-labels p:not(:empty)::before {
          content: counter(rpara, upper-alpha);
          position: absolute;
          left: -28px;
          top: 0.15em;
          width: 20px;
          height: 20px;
          border-radius: 6px;
          border: 1px solid #0F172A;
          color: #0F172A;
          background: #fff;
          font-size: 11px;
          font-weight: 700;
          line-height: 18px;
          text-align: center;
          user-select: none;
          pointer-events: none;
        }
        .tiptap-reader mark {
          border-radius: 3px;
          padding: 1px 2px;
          cursor: pointer;
          transition: filter 0.15s ease;
        }
        .tiptap-reader mark:hover {
          filter: brightness(0.92);
        }
        /* Tạm ẩn highlight dạ quang thường khi đang chọn hoặc xem dẫn chứng để bài đọc sạch và không đè màu */
        .tiptap-reader.is-evidence-mode mark {
          background-color: transparent !important;
          color: inherit !important;
          border-radius: 0;
          padding: 0;
          cursor: text;
          transition: none;
        }
        .tiptap-reader.is-evidence-mode mark:hover {
          filter: none;
        }

        /* Auto Highlight từ vựng sang màu đỏ trong bài đọc (chỉ màu chữ đỏ, không khung chữ nhật/nền) */
        .tiptap-reader .auto-vocab-highlight {
          color: #dc2626 !important;
          font-weight: 700;
          cursor: pointer;
          transition: color 0.15s ease;
          display: inline;
        }
        .tiptap-reader .auto-vocab-highlight:hover {
          color: #b91c1c !important;
          text-decoration: underline;
        }
        .tiptap-reader .auto-vocab-highlight.is-active-vocab {
          color: #b91c1c !important;
          text-decoration: underline;
          text-decoration-thickness: 2px;
          font-weight: 800;
        }

        /* Highlight dẫn chứng câu hỏi: nền xanh lá emerald (#047857, giống nút đáp án đúng), chữ trắng */
        @keyframes evidenceHighlightPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(4, 120, 87, 0); }
          50% { box-shadow: 0 0 0 4px rgba(4, 120, 87, 0.28); }
        }
        .tiptap-reader .evidence-highlight {
          background-color: #047857 !important;
          color: #ffffff !important;
          border-radius: 4px;
          padding: 1px 3px;
          box-decoration-break: clone;
          -webkit-box-decoration-break: clone;
          cursor: pointer;
          transition: background-color 0.15s ease, box-shadow 0.15s ease;
        }
        .tiptap-reader .evidence-highlight:hover {
          background-color: #065f46 !important;
        }
        .tiptap-reader .evidence-highlight *,
        .tiptap-reader .evidence-highlight .auto-vocab-highlight,
        .tiptap-reader .auto-vocab-highlight.evidence-highlight {
          color: #ffffff !important;
        }
        .tiptap-reader .evidence-highlight.is-focused-evidence {
          animation: evidenceHighlightPulse 0.85s ease-in-out 2;
        }
      `}</style>

      {/* Floating Highlight Bubble Menu khi bôi đen text */}
      {bubblePos && (
        <div
          ref={bubbleRef}
          style={{ top: `${bubblePos.top}px`, left: `${bubblePos.left}px` }}
          /* [MOBILE] Không tràn khỏi màn hình hẹp; ô màu to hơn trên cảm ứng */
          className="absolute z-50 p-1 bg-white/95 backdrop-blur-md rounded-xl shadow-xl border border-slate-200/90 flex items-center gap-1 animate-in fade-in zoom-in-95 duration-150 select-none ring-1 ring-black/5 max-sm:max-w-[calc(100vw-2rem)] max-sm:flex-wrap"
        >
          <span className="material-symbols-outlined text-[15px] text-slate-400 pl-1">
            ink_highlighter
          </span>

          {HIGHLIGHT_SWATCHES.map((h) => (
            <button
              key={h.value}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault(); // Giữ selection
                applyHighlight(h.value);
              }}
              title={h.label}
              className="w-5 h-5 rounded-md border border-black/10 hover:scale-125 transition-transform cursor-pointer shadow-2xs shrink-0 [@media(pointer:coarse)]:w-7 [@media(pointer:coarse)]:h-7"
              style={{ backgroundColor: h.value }}
            />
          ))}

          <span className="w-px h-3.5 bg-slate-200 mx-0.5" />

          {/* Nút Xóa Highlight */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyHighlight(null);
            }}
            title="Xóa Highlight đoạn này"
            className="[@media(pointer:coarse)]:w-7 [@media(pointer:coarse)]:h-7 w-5 h-5 rounded-md border border-dashed border-slate-300 hover:border-rose-400 hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[13px]">format_color_reset</span>
          </button>

          {/* Nút Thêm Từ Vựng nhanh từ đoạn bôi đen */}
          {onAddVocabFromSelection && bubblePos.vocabCandidate && (
            <>
              <span className="w-px h-3.5 bg-slate-200 mx-0.5" />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  const wordToAdd = bubblePos.vocabCandidate;
                  const selectionContext = bubblePos.selectionContext || null;
                  setBubblePos(null);
                  window.getSelection()?.removeAllRanges();
                  onAddVocabFromSelection(wordToAdd, selectionContext);
                }}
                title={`Thêm "${bubblePos.vocabCandidate}" vào từ vựng`}
                className="h-6 [@media(pointer:coarse)]:h-7 px-2 rounded-md bg-crimson-primary hover:bg-crimson-dark text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[13px]">add_circle</span>
                <span>Add Vocabulary</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Nội dung bài đọc (Render qua ProseMirror TipTap view) */}
      <EditorContent editor={editor} className="outline-none focus:outline-none" />
    </div>
  );
}
