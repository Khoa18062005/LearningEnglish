import { countQuestions } from './readingGrader';
import {
  extractPassageImages,
  isEmptyPassageContent,
  isImageOnlyPassage,
} from './passageImages';

export const DEFAULT_EXAM_CATEGORIES = [
  'IELTS',
  'TOEIC',
  'PTE',
  'TOEFL',
  'SAT',
  'Học thuật',
  'Giao tiếp',
  'Khác',
];

const UPPERCASE_EXAM_CODES = new Set([
  'IELTS',
  'TOEIC',
  'PTE',
  'TOEFL',
  'SAT',
  'ACT',
  'GRE',
  'GMAT',
  'VSTEP',
  'KET',
  'PET',
  'FCE',
  'CAE',
  'CPE',
]);

export const MAX_TOPICS_PER_PASSAGE = 5;
export const MAX_EXAM_CATEGORY_LENGTH = 40;
export const MAX_TOPIC_LENGTH = 50;

// Kho ẩn chuyên lưu các bài đọc riêng lẻ thêm từ trang Reading Lists (không hiển thị trong List Vocabulary)
export const STANDALONE_READING_VAULT_CODE = 'READING_VAULT';
export const STANDALONE_READING_VAULT_TITLE = 'Bài đọc riêng lẻ';

export function isStandaloneReadingVault(list) {
  if (!list) return false;
  const code = (list.code || '').trim().toUpperCase();
  return code === STANDALONE_READING_VAULT_CODE || code === 'STANDALONE';
}

export function normalizeExamCategory(raw) {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (cleaned.length > MAX_EXAM_CATEGORY_LENGTH) {
    cleaned = cleaned.slice(0, MAX_EXAM_CATEGORY_LENGTH).trim();
  }
  const upper = cleaned.toUpperCase();
  return UPPERCASE_EXAM_CODES.has(upper) ? upper : cleaned;
}

export function normalizeTopics(rawTopics) {
  if (!Array.isArray(rawTopics)) return [];
  const result = [];
  const seen = new Set();
  for (const item of rawTopics) {
    if (typeof item !== 'string') continue;
    let cleaned = item.trim().replace(/\s+/g, ' ');
    if (!cleaned) continue;
    if (cleaned.length > MAX_TOPIC_LENGTH) {
      cleaned = cleaned.slice(0, MAX_TOPIC_LENGTH).trim();
    }
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
      if (result.length >= MAX_TOPICS_PER_PASSAGE) break;
    }
  }
  return result;
}

/** Gom toàn bộ chủ đề tùy chỉnh người dùng đã từng tạo (sắp xếp theo tần suất giảm dần) */
export function collectUserTopics(readingLists = []) {
  const counts = new Map();
  const display = new Map();
  (readingLists || []).forEach((list) => {
    const passages = Array.isArray(list?.passages) ? list.passages : [];
    passages.forEach((p) => {
      normalizeTopics(p?.topics).forEach((t) => {
        const key = t.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
        if (!display.has(key)) display.set(key, t);
      });
    });
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || display.get(a[0]).localeCompare(display.get(b[0]), 'vi'))
    .map(([key]) => display.get(key));
}

/** Gộp danh sách phạm trù mặc định với các phạm trù tùy chỉnh người dùng đã nhập */
export function collectUserExamCategories(readingLists = []) {
  const seen = new Set(DEFAULT_EXAM_CATEGORIES.map((c) => c.toLowerCase()));
  const extra = [];
  (readingLists || []).forEach((list) => {
    const passages = Array.isArray(list?.passages) ? list.passages : [];
    passages.forEach((p) => {
      const norm = normalizeExamCategory(p?.examCategory);
      if (norm && !seen.has(norm.toLowerCase())) {
        seen.add(norm.toLowerCase());
        extra.push(norm);
      }
    });
  });
  return [...DEFAULT_EXAM_CATEGORIES, ...extra];
}

const stripHtmlToPreview = (html) => {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
};

const toTimestamp = (val) => {
  if (!val) return 0;
  const t = new Date(val).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Chuẩn hóa toàn bộ bài đọc từ tất cả Reading Lists thành mảng phẳng giàu ngữ cảnh */
export function flattenAllPassages(readingLists = [], noteFolders = []) {
  const folderMap = new Map();
  (noteFolders || []).forEach((f) => {
    if (f?.id) folderMap.set(String(f.id), f);
  });

  const all = [];
  (readingLists || []).forEach((list) => {
    if (!list?.id) return;
    const folder = list.folderId ? folderMap.get(String(list.folderId)) : null;
    const folderId = folder?.id ? String(folder.id) : list.folderId ? String(list.folderId) : null;
    const folderName = (folder?.name || list.folderName || '').trim();
    const listTitle = (list.title || list.code || 'Danh sách không tên').trim();
    const listCode = (list.code || '').trim();
    const isStandaloneVault = isStandaloneReadingVault(list);
    const listLatestAt = Math.max(toTimestamp(list.updatedAt), toTimestamp(list.createdAt));

    if (Array.isArray(list.passages) && list.passages.length > 0) {
      list.passages.forEach((p, idx) => {
        const content = p?.content || '';
        const images = extractPassageImages(content);
        const imageOnly = isImageOnlyPassage(content);
        const plainText = imageOnly ? '' : stripHtmlToPreview(content);
        const wordCount = Number.isFinite(p?.wordCount)
          ? p.wordCount
          : plainText
          ? plainText.split(/\s+/).filter(Boolean).length
          : 0;
        const questionCount = countQuestions(p);
        const isEmpty = isEmptyPassageContent(content) && images.length === 0 && questionCount === 0;
        const title = (p?.title || '').trim() || `Bài đọc ${idx + 1}`;
        if (isEmpty && !title) return;

        all.push({
          key: `${list.id}:${p?.id || idx}`,
          id: p?.id || `p-${idx}`,
          realId: typeof p?.id === 'string' && /^[a-f0-9]{24}$/i.test(p.id) ? p.id : null,
          index: idx,
          title,
          content,
          plainText,
          wordCount,
          images,
          imageOnly,
          questionCount,
          examCategory: normalizeExamCategory(p?.examCategory),
          topics: normalizeTopics(p?.topics),
          listId: String(list.id),
          listTitle,
          listCode,
          folderId,
          folderName,
          isStandaloneVault,
          latestAt: Math.max(toTimestamp(p?.updatedAt), toTimestamp(p?.createdAt), listLatestAt),
        });
      });
    } else if (list.passage && !isEmptyPassageContent(list.passage)) {
      const content = list.passage;
      const images = extractPassageImages(content);
      const imageOnly = isImageOnlyPassage(content);
      const plainText = imageOnly ? '' : stripHtmlToPreview(content);
      const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
      all.push({
        key: `${list.id}:legacy-0`,
        id: 'legacy-0',
        realId: null,
        index: 0,
        title: 'Bài đọc 1',
        content,
        plainText,
        wordCount,
        images,
        imageOnly,
        questionCount: 0,
        examCategory: '',
        topics: [],
        listId: String(list.id),
        listTitle,
        listCode,
        folderId,
        folderName,
        isStandaloneVault,
        latestAt: listLatestAt,
      });
    }
  });

  return all;
}

/**
 * Gom nhóm bài đọc theo 4 góc nhìn:
 * - 'list'   : Danh sách từ vựng (List Vocabulary)
 * - 'folder' : Thư mục (NoteFolder) + Danh sách riêng lẻ
 * - 'exam'   : Phạm trù (IELTS, TOEIC, PTE...) + Chưa phân loại
 * - 'topic'  : Chủ đề tùy chỉnh + Chưa gắn chủ đề
 */
export function groupPassagesByMode({ readingLists = [], noteFolders = [], groupBy = 'list' }) {
  const flat = flattenAllPassages(readingLists, noteFolders);
  const groupMap = new Map();

  const pushToGroup = (id, meta, passage) => {
    let g = groupMap.get(id);
    if (!g) {
      g = {
        id,
        title: meta.title,
        subtitle: meta.subtitle || '',
        icon: meta.icon || 'newspaper',
        listId: meta.listId || null,
        isFallback: Boolean(meta.isFallback),
        passages: [],
        latestAt: 0,
      };
      groupMap.set(id, g);
    }
    g.passages.push(passage);
    if (passage.latestAt > g.latestAt) g.latestAt = passage.latestAt;
  };

  flat.forEach((p) => {
    if (groupBy === 'folder') {
      if (p.isStandaloneVault) {
        pushToGroup(
          'folder:__standalone_vault__',
          { title: 'Bài đọc riêng lẻ', subtitle: 'Kho bài đọc độc lập', icon: 'auto_stories', isFallback: true },
          p
        );
      } else if (p.folderId) {
        pushToGroup(
          `folder:${p.folderId}`,
          { title: p.folderName || 'Thư mục', icon: 'folder' },
          p
        );
      } else {
        pushToGroup(
          'folder:__standalone__',
          { title: 'Danh sách riêng lẻ', icon: 'folder_off', isFallback: true },
          p
        );
      }
    } else if (groupBy === 'exam') {
      if (p.examCategory) {
        const key = `exam:${p.examCategory.toLowerCase()}`;
        pushToGroup(key, { title: p.examCategory, icon: 'school' }, p);
      } else {
        pushToGroup(
          'exam:__uncategorized__',
          { title: 'Chưa phân loại', icon: 'label_off', isFallback: true },
          p
        );
      }
    } else if (groupBy === 'topic') {
      if (p.topics.length > 0) {
        p.topics.forEach((t) => {
          pushToGroup(`topic:${t.toLowerCase()}`, { title: t, icon: 'sell' }, p);
        });
      } else {
        pushToGroup(
          'topic:__untagged__',
          { title: 'Chưa gắn chủ đề', icon: 'label_off', isFallback: true },
          p
        );
      }
    } else {
      if (p.isStandaloneVault) {
        pushToGroup(
          'list:__standalone_vault__',
          {
            title: 'Bài đọc riêng lẻ',
            subtitle: 'Kho bài đọc độc lập',
            icon: 'auto_stories',
            isFallback: true,
          },
          p
        );
      } else {
        pushToGroup(
          `list:${p.listId}`,
          {
            title: p.listTitle,
            subtitle: p.folderName,
            icon: 'newspaper',
            listId: p.listId,
          },
          p
        );
      }
    }
  });

  return Array.from(groupMap.values()).map((g) => ({
    ...g,
    passageCount: g.passages.length,
    totalQuestions: g.passages.reduce((sum, p) => sum + p.questionCount, 0),
  }));
}
