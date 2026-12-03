import { getVocabNoteListIds } from './vocabLists';

const DISMISSED_KEY = 'lexiconvocab_dismissed_collocation_merges';
export const COLLOCATION_MERGE_PREF_EVENT = 'collocation_merge_prefs_changed';

const loadDismissedMap = () => {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveDismissedMap = (map) => {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(map));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(COLLOCATION_MERGE_PREF_EVENT));
    }
  } catch (e) {
    console.error('Cannot save dismissed collocation merges:', e);
  }
};

const makePairKey = (targetVocab, collocationVocab) => {
  const tKey = targetVocab?.id
    ? String(targetVocab.id)
    : (targetVocab?.word || '').trim().toLowerCase();
  const cKey = collocationVocab?.id
    ? String(collocationVocab.id)
    : (collocationVocab?.word || '').trim().toLowerCase();
  return `${tKey}::${cKey}`;
};

export function isCollocationMergeDismissed(targetVocab, collocationVocab) {
  const key = makePairKey(targetVocab, collocationVocab);
  if (!key || key === '::') return false;
  const map = loadDismissedMap();
  return Boolean(map[key]);
}

export function dismissCollocationMerge(targetVocab, collocationVocab) {
  const key = makePairKey(targetVocab, collocationVocab);
  if (!key || key === '::') return;
  const map = loadDismissedMap();
  map[key] = true;
  saveDismissedMap(map);
}

/**
 * Trích xuất đầy đủ cụm từ, nghĩa, ví dụ, ghi chú và metadata từ một thẻ Collocation độc lập (hoặc bản nháp)
 */
export function extractCollocationContent(colVocab) {
  if (!colVocab) {
    return { phrase: '', meaning: '', example: '', note: '', noteListIds: [], categories: [] };
  }
  const firstForm = colVocab.forms?.[0] || {};
  let mdFirst = null;
  if (Array.isArray(colVocab.meaningDetails) && colVocab.meaningDetails.length > 0) {
    mdFirst = colVocab.meaningDetails[0];
  } else if (colVocab.meaningDetailsJson) {
    try {
      const parsed = JSON.parse(colVocab.meaningDetailsJson);
      if (Array.isArray(parsed) && parsed.length > 0) mdFirst = parsed[0];
    } catch {}
  }

  const phrase = (colVocab.word || colVocab.phrase || '').trim();
  const meaning = (
    colVocab.meaning ||
    (Array.isArray(colVocab.meanings)
      ? typeof colVocab.meanings[0] === 'string'
        ? colVocab.meanings[0]
        : colVocab.meanings[0]?.text
      : '') ||
    mdFirst?.text ||
    mdFirst?.meaning ||
    firstForm.meaning ||
    ''
  ).trim();
  const example = (
    firstForm.example ||
    mdFirst?.exampleList?.[0] ||
    mdFirst?.example ||
    colVocab.example ||
    ''
  ).trim();
  const note = (
    firstForm.note ||
    mdFirst?.noteList?.[0] ||
    mdFirst?.note ||
    colVocab.note ||
    ''
  ).trim();

  const noteListIds = Array.isArray(colVocab.noteListIds)
    ? colVocab.noteListIds.map(String)
    : getVocabNoteListIds(colVocab);

  const categories = Array.isArray(colVocab.categories)
    ? colVocab.categories
        .map((c) => (typeof c === 'string' ? c : c?.name))
        .filter(Boolean)
    : [];

  return { phrase, meaning, example, note, noteListIds, categories };
}
