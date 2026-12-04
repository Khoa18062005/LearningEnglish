import { resolveVocabRelations } from '../../../utils/vocabRelations.js';
import { toDisplayImageUrl } from '../../../utils/imageUrl.js';
import { extractPhrasalVerbRoot } from '../../../utils/phrasalVerbGrouper.js';

export const QUIZ_STORAGE_KEY = 'lexiconvocab_active_quiz_session_v1';

export const QUIZ_TYPE_DEFINITIONS = [
  {
    id: 'listen_type',
    label: 'Nghe & điền từ',
    shortLabel: 'Nghe & điền',
    description: 'Nghe phát âm rồi gõ lại chính xác từ vựng tiếng Anh',
    icon: 'hearing',
    accent: 'sky',
  },
  {
    id: 'en_to_vi',
    label: 'Anh → Việt',
    shortLabel: 'Anh → Việt',
    description: 'Xem từ tiếng Anh và chọn đúng nghĩa tiếng Việt',
    icon: 'translate',
    iconText: 'EN',
    accent: 'crimson',
  },
  {
    id: 'vi_to_en',
    label: 'Việt → Anh',
    shortLabel: 'Việt → Anh',
    description: 'Xem nghĩa tiếng Việt và chọn đúng từ tiếng Anh',
    icon: 'quiz',
    iconText: 'VI',
    accent: 'amber',
  },
  {
    id: 'pattern_or_relation',
    label: 'Pattern & Đồng/Gần nghĩa',
    shortLabel: 'Pattern / Đồng nghĩa',
    description: 'Chọn đúng mẫu cấu trúc hoặc từ đồng, gần nghĩa',
    icon: 'account_tree',
    accent: 'teal',
  },
  {
    id: 'image_quiz',
    label: 'Hình ảnh → Từ vựng',
    shortLabel: 'Hình ảnh',
    description: 'Nhìn ảnh minh họa rồi chọn hoặc điền từ tiếng Anh tương ứng',
    icon: 'image',
    accent: 'indigo',
  },
  {
    id: 'fill_blank',
    label: 'Điền từ vào câu',
    shortLabel: 'Điền từ',
    description: 'Đục lỗ từ vựng trong câu ví dụ tiếng Anh để bạn điền vào',
    icon: 'edit_note',
    accent: 'emerald',
  },
];

const COMMON_PREPOSITIONS = [
  'for', 'to', 'on', 'in', 'at', 'with', 'of', 'from', 'about', 'into', 'over', 'by', 'as', 'off', 'up', 'out',
];

const shuffle = (list) => {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

export const normalizeText = (value) =>
  (value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

export const normalizeAnswerForCompare = (value) =>
  normalizeText(value)
    .replace(/[.,!?;:"'“”‘’()—–-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Chấm đáp án gõ tay: bỏ qua hoa/thường, khoảng trắng thừa, dấu câu cuối;
 * hỗ trợ truyền một chuỗi đáp án hoặc mảng nhiều đáp án hợp lệ (vd: dạng chia động từ + từ gốc)
 * và hỗ trợ trường hợp từ lưu có hoặc không có tiền tố "to ".
 */
export const checkTypingAnswer = (userInput, expectedWordOrList) => {
  const actual = normalizeAnswerForCompare(userInput);
  if (!actual) return false;
  const candidates = Array.isArray(expectedWordOrList)
    ? expectedWordOrList
    : [expectedWordOrList];
  const stripTo = (s) => s.replace(/^to\s+/i, '').trim();
  const actualStripped = stripTo(actual);

  return candidates.some((candidate) => {
    const expected = normalizeAnswerForCompare(candidate);
    if (!expected) return false;
    return actual === expected || actualStripped === stripTo(expected);
  });
};

/**
 * So sánh từng từ giữa câu người dùng gõ và câu đáp án mẫu bằng thuật toán LCS
 * để chỉ rõ từ đúng, từ gõ sai, từ dư và vị trí từ bị thiếu (không làm lộ đáp án gốc).
 */
export const compareSentenceDictation = (userInput = '', expectedSentence = '') => {
  const userTokens = String(userInput || '')
    .trim()
    .split(/\s+/)
    .map((raw) => ({ raw, norm: normalizeAnswerForCompare(raw) }))
    .filter((t) => t.norm);

  const expectedTokens = String(expectedSentence || '')
    .trim()
    .split(/\s+/)
    .map((raw) => ({ raw, norm: normalizeAnswerForCompare(raw) }))
    .filter((t) => t.norm);

  const uLen = userTokens.length;
  const eLen = expectedTokens.length;

  // Bảng DP LCS
  const dp = Array.from({ length: uLen + 1 }, () => new Array(eLen + 1).fill(0));
  for (let i = uLen - 1; i >= 0; i -= 1) {
    for (let j = eLen - 1; j >= 0; j -= 1) {
      if (userTokens[i].norm === expectedTokens[j].norm) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Truy vết thao tác khớp / dư / thiếu
  const rawOps = [];
  let i = 0;
  let j = 0;
  while (i < uLen && j < eLen) {
    if (userTokens[i].norm === expectedTokens[j].norm) {
      rawOps.push({ kind: 'match', text: userTokens[i].raw });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ kind: 'extra', text: userTokens[i].raw });
      i += 1;
    } else {
      rawOps.push({ kind: 'missing' });
      j += 1;
    }
  }
  while (i < uLen) {
    rawOps.push({ kind: 'extra', text: userTokens[i].raw });
    i += 1;
  }
  while (j < eLen) {
    rawOps.push({ kind: 'missing' });
    j += 1;
  }

  // Gom các cặp (extra + missing) liền kề thành từ gõ sai (substitution) cho gọn mắt
  const items = [];
  let idx = 0;
  while (idx < rawOps.length) {
    if (rawOps[idx].kind === 'match') {
      items.push({ status: 'correct', text: rawOps[idx].text });
      idx += 1;
      continue;
    }

    const extras = [];
    let missings = 0;
    while (idx < rawOps.length && rawOps[idx].kind !== 'match') {
      if (rawOps[idx].kind === 'extra') extras.push(rawOps[idx].text);
      else missings += 1;
      idx += 1;
    }

    const subs = Math.min(extras.length, missings);
    for (let s = 0; s < subs; s += 1) {
      items.push({ status: 'wrong', text: extras[s] });
    }
    for (let ex = subs; ex < extras.length; ex += 1) {
      items.push({ status: 'extra', text: extras[ex] });
    }
    for (let ms = subs; ms < missings; ms += 1) {
      items.push({ status: 'missing', text: '___' });
    }
  }

  const matchedCount = items.filter((it) => it.status === 'correct').length;
  const wrongCount = items.filter((it) => it.status === 'wrong').length;
  const extraCount = items.filter((it) => it.status === 'extra').length;
  const missingCount = items.filter((it) => it.status === 'missing').length;

  return {
    items,
    matchedCount,
    totalExpected: eLen,
    wrongCount,
    extraCount,
    missingCount,
    isExactMatch:
      eLen > 0 && matchedCount === eLen && wrongCount === 0 && extraCount === 0 && missingCount === 0,
  };
};

export const getVocabPosNormalized = (vocab) => {
  const raw = (vocab?.pos || vocab?.forms?.[0]?.pos || '').trim().toLowerCase();
  if (raw === 'noun' || raw === 'n') return 'n';
  if (raw === 'verb' || raw === 'v') return 'v';
  if (raw === 'adjective' || raw === 'adj') return 'adj';
  if (raw === 'adverb' || raw === 'adv') return 'adv';
  if (raw === 'phrasal_verb' || raw === 'phrasal verb' || raw === 'phrasal-verb') return 'phrasal_verb';
  if (raw === 'idiom' || raw === 'idioms') return 'idiom';
  if (raw === 'collocation' || raw === 'collocations') return 'collocation';
  return raw;
};

export const getVocabPosBadgeInfo = (vocab) => {
  const pos = getVocabPosNormalized(vocab);
  const countability = vocab?.countability || vocab?.forms?.[0]?.countability;
  switch (pos) {
    case 'n':
      return { label: countability ? `Noun ${countability}` : 'Noun', colorClass: 'bg-blue-600 text-white' };
    case 'v':
      return { label: 'Verb', colorClass: 'bg-crimson-primary text-white' };
    case 'adj':
      return { label: 'Adjective', colorClass: 'bg-emerald-600 text-white' };
    case 'adv':
      return { label: 'Adverb', colorClass: 'bg-violet-600 text-white' };
    case 'phrasal_verb':
      return { label: 'Phrasal Verb', colorClass: 'bg-teal-600 text-white' };
    case 'idiom':
      return { label: 'Idioms / Cụm từ', colorClass: 'bg-amber-600 text-white' };
    case 'collocation':
      return { label: 'Collocation', colorClass: 'bg-indigo-600 text-white' };
    default:
      return pos ? { label: vocab?.posLabel || pos, colorClass: 'bg-slate-700 text-white' } : null;
  }
};

export const extractVocabPrimaryMeaning = (vocab) => {
  if (!vocab) return '';
  if (typeof vocab.meaning === 'string' && vocab.meaning.trim()) {
    return vocab.meaning.trim();
  }
  let details = vocab.meaningDetails;
  if (typeof details === 'string') {
    try {
      details = JSON.parse(details);
    } catch {
      details = null;
    }
  }
  if ((!Array.isArray(details) || details.length === 0) && vocab.meaningDetailsJson) {
    try {
      details = JSON.parse(vocab.meaningDetailsJson);
    } catch {
      details = null;
    }
  }
  if (Array.isArray(details) && details.length > 0) {
    const first = details[0];
    const txt = typeof first === 'string' ? first : first?.text || first?.meaning || '';
    if (txt && txt.trim()) return txt.trim();
  }
  if (Array.isArray(vocab.meanings) && vocab.meanings.length > 0) {
    const first = vocab.meanings[0];
    const txt = typeof first === 'string' ? first : first?.text || first?.meaning || '';
    if (txt && txt.trim()) return txt.trim();
  }
  if (Array.isArray(vocab.forms)) {
    const found = vocab.forms.find((f) => f?.meaning && f.meaning.trim());
    if (found) return found.meaning.trim();
  }
  return '';
};

export const extractVocabFirstExample = (vocab) => {
  if (!vocab) return '';
  let details = vocab.meaningDetails;
  if ((!Array.isArray(details) || details.length === 0) && vocab.meaningDetailsJson) {
    try {
      details = JSON.parse(vocab.meaningDetailsJson);
    } catch {
      details = null;
    }
  }
  if (Array.isArray(details)) {
    for (const d of details) {
      if (Array.isArray(d?.exampleList) && d.exampleList.length > 0) {
        const first = d.exampleList.find((e) => typeof e === 'string' && e.trim());
        if (first) return first.trim();
      }
      if (typeof d?.example === 'string' && d.example.trim()) return d.example.trim();
    }
  }
  if (Array.isArray(vocab.forms)) {
    const f = vocab.forms.find((x) => typeof x?.example === 'string' && x.example.trim());
    if (f) return f.example.trim();
  }
  return '';
};

const IRREGULAR_VERB_FORMS = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  begin: ['began', 'begun', 'beginning'],
  bend: ['bent'],
  break: ['broke', 'broken'],
  bring: ['brought'],
  build: ['built'],
  buy: ['bought'],
  catch: ['caught'],
  choose: ['chose', 'chosen'],
  come: ['came', 'coming'],
  cut: ['cutting'],
  deal: ['dealt'],
  dig: ['dug', 'digging'],
  do: ['does', 'did', 'done', 'doing'],
  draw: ['drew', 'drawn'],
  drink: ['drank', 'drunk'],
  drive: ['drove', 'driven'],
  eat: ['ate', 'eaten'],
  fall: ['fell', 'fallen'],
  feed: ['fed'],
  feel: ['felt'],
  find: ['found'],
  fly: ['flew', 'flown'],
  forget: ['forgot', 'forgotten', 'forgetting'],
  get: ['got', 'gotten', 'getting'],
  give: ['gave', 'given'],
  go: ['goes', 'went', 'gone', 'going'],
  grow: ['grew', 'grown'],
  hang: ['hung'],
  have: ['has', 'had', 'having'],
  hear: ['heard'],
  hide: ['hid', 'hidden'],
  hit: ['hitting'],
  hold: ['held'],
  keep: ['kept'],
  kneel: ['knelt'],
  know: ['knew', 'known'],
  lay: ['laid'],
  lead: ['led'],
  lean: ['leant'],
  leave: ['left'],
  lend: ['lent'],
  let: ['letting'],
  lie: ['lay', 'lain', 'lying'],
  light: ['lit'],
  lose: ['lost'],
  make: ['made'],
  mean: ['meant'],
  meet: ['met'],
  pay: ['paid'],
  put: ['putting'],
  read: ['reading'],
  ride: ['rode', 'ridden'],
  ring: ['rang', 'rung'],
  rise: ['rose', 'risen'],
  run: ['ran', 'running'],
  say: ['said'],
  see: ['saw', 'seen'],
  sell: ['sold'],
  send: ['sent'],
  set: ['setting'],
  shake: ['shook', 'shaken'],
  shine: ['shone'],
  shoot: ['shot'],
  show: ['showed', 'shown'],
  shut: ['shutting'],
  sing: ['sang', 'sung'],
  sit: ['sat', 'sitting'],
  sleep: ['slept'],
  slide: ['slid'],
  speak: ['spoke', 'spoken'],
  spend: ['spent'],
  spread: ['spreading'],
  stand: ['stood'],
  steal: ['stole', 'stolen'],
  stick: ['stuck'],
  sweep: ['swept'],
  swim: ['swam', 'swum', 'swimming'],
  take: ['took', 'taken'],
  teach: ['taught'],
  tear: ['tore', 'torn'],
  tell: ['told'],
  think: ['thought'],
  throw: ['threw', 'thrown'],
  understand: ['understood'],
  wake: ['woke', 'woken'],
  wear: ['wore', 'worn'],
  win: ['won', 'winning'],
  write: ['wrote', 'written'],
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Tạo tập biến thể hình thái của một từ tiếng Anh (quy tắc + bất quy tắc)
 * để nhận diện chính xác từ gốc trong Pattern và trong câu ví dụ đục lỗ.
 */
const buildWordInflections = (token) => {
  const w = (token || '').trim().toLowerCase();
  if (!w) return [];
  const variants = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}ing`]);

  if (IRREGULAR_VERB_FORMS[w]) {
    IRREGULAR_VERB_FORMS[w].forEach((irreg) => variants.add(irreg));
  }

  if (w.endsWith('e') && w.length > 2) {
    const stem = w.slice(0, -1);
    variants.add(`${w}d`);
    variants.add(`${stem}ing`);
  }
  if (w.endsWith('ie') && w.length > 2) {
    const stem = w.slice(0, -2);
    variants.add(`${stem}ying`);
    variants.add(`${w}d`);
  }
  if (w.endsWith('y') && w.length > 2 && !/[aeiou]y$/.test(w)) {
    const stem = w.slice(0, -1);
    variants.add(`${stem}ies`);
    variants.add(`${stem}ied`);
  }
  // Gấp đôi phụ âm cuối cho động từ ngắn kết thúc CVC (vd: grab -> grabbed/grabbing, stop -> stopped/stopping)
  if (/^[a-z]*[^aeiou][aeiou][bcdfghjklmnpqrstvz]$/.test(w)) {
    const last = w[w.length - 1];
    variants.add(`${w}${last}ed`);
    variants.add(`${w}${last}ing`);
  }

  return Array.from(variants).sort((a, b) => b.length - a.length);
};

/**
 * Loại bỏ từ vựng bị lặp lại bên trong Pattern để tránh lộ đáp án và đồng nhất hiển thị
 * giữa người viết kèm từ ("wipe A on B") và người không lặp lại từ ("A on B").
 */
export const stripHeadwordFromPattern = (rawPattern, vocabWord) => {
  if (!rawPattern || typeof rawPattern !== 'string') return '';
  const cleanedRaw = rawPattern.trim().replace(/\s+/g, ' ');
  if (!cleanedRaw) return '';
  if (!vocabWord || typeof vocabWord !== 'string') return cleanedRaw;

  const baseWord = vocabWord
    .trim()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!baseWord) return cleanedRaw;

  // Tách từ cốt lõi (bỏ mạo từ/giới từ đứng đầu như "to ", "a ", "an ", "the " nếu người dùng lưu kèm)
  const strippedCore = baseWord.replace(/^(?:to|a|an|the)\s+/i, '').trim();
  const phraseCandidates = Array.from(new Set([baseWord, strippedCore].filter(Boolean)));

  const regexParts = [];
  phraseCandidates.forEach((phrase) => {
    const parts = phrase.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      buildWordInflections(parts[0]).forEach((inf) => regexParts.push(escapeRegex(inf)));
    } else if (parts.length > 1) {
      const firstAlts = buildWordInflections(parts[0]).map(escapeRegex).join('|');
      const restEscaped = parts.slice(1).map(escapeRegex).join('\\s+');
      regexParts.push(`(?:${firstAlts})\\s+${restEscaped}`);
    }
  });

  if (regexParts.length === 0) return cleanedRaw;
  const wordGroup = `(?:${Array.from(new Set(regexParts)).join('|')})`;

  // Xử lý từng vế nếu Pattern chứa dấu " / " hoặc ";" ngăn cách nhiều mẫu cấu trúc
  const segments = cleanedRaw.split(/(\s+\/\s+|\s*;\s*)/);
  const processedSegments = segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg; // Giữ nguyên ký tự ngăn cách
    let s = seg.trim();
    if (!s) return '';

    // 1. Nếu từ lặp đứng ở đầu Pattern (có thể kèm "to " phía trước, vd: "wipe A on B", "to handle sb/sth", "wipe + A on B")
    //    -> xóa sạch từ lặp và dấu nối dư để còn đúng phần cấu trúc ("A on B", "sb/sth")
    const leadingRe = new RegExp(
      `^(?:to\\s+)?${wordGroup}(?=$|\\s|[+:\\-—(])\\s*(?:[+:\\-—]\\s*)?`,
      'i'
    );
    const afterFullStrip = s.replace(leadingRe, '').trim();

    if (afterFullStrip !== s) {
      s = afterFullStrip;
    } else if (strippedCore.includes(' ')) {
      // Hỗ trợ cụm động từ tách được (separable phrasal verb), vd: word="pick up", pattern="pick sb/sth up"
      const coreParts = strippedCore.split(/\s+/).filter(Boolean);
      const firstAlts = buildWordInflections(coreParts[0]).map(escapeRegex).join('|');
      const restTokens = coreParts.slice(1);
      const sepLeadRe = new RegExp(
        `^(?:to\\s+)?(?:${firstAlts})(?=\\s|[+:\\-—(])\\s*(?:[+:\\-—]\\s*)?`,
        'i'
      );
      if (
        sepLeadRe.test(s) &&
        restTokens.every((rt) => new RegExp(`(?<![a-zA-Z])${escapeRegex(rt)}(?![a-zA-Z])`, 'i').test(s))
      ) {
        s = s.replace(sepLeadRe, '').trim();
      }
    }

    // 2. Nếu từ lặp vẫn còn xuất hiện ở giữa hoặc cuối Pattern (vd: "be interested in sth", "take sth into account")
    //    -> che bằng "___" để không lộ từ gốc mà vẫn giữ đúng khung ngữ pháp
    if (s) {
      const midRe = new RegExp(`(?<![a-zA-Z])${wordGroup}(?![a-zA-Z])`, 'gi');
      s = s.replace(midRe, '___');
    }

    // Dọn khoảng trắng thừa & dấu nối lơ lửng
    s = s
      .replace(/\s+/g, ' ')
      .replace(/^[+:\-—]\s*/, '')
      .replace(/\s*[+:\-—]$/, '')
      .trim();

    // Nếu cả đoạn chỉ còn "___" (tức là Pattern chỉ lặp lại mỗi từ gốc) -> trả rỗng
    if (/^_+$/.test(s)) return '';
    return s;
  });

  const joined = processedSegments
    .join('')
    .replace(/^(?:\s*\/\s*|\s*;\s*)+/, '')
    .replace(/(?:\s*\/\s*|\s*;\s*)+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return joined;
};

export const extractVocabPatterns = (vocab) => {
  if (!vocab || !Array.isArray(vocab.forms)) return [];
  const selfNorm = normalizeText(vocab.word);
  const seen = new Set();

  return vocab.forms
    .filter((f) => {
      if (!f || !f.pattern || !f.pattern.trim()) return false;
      if (f.type === 'phrasal_verb' || f.type === 'collocation') return false;
      if (normalizeText(f.pattern) === selfNorm) return false;
      return true;
    })
    .map((f) => {
      const rawPattern = f.pattern.trim();
      const strippedPattern = stripHeadwordFromPattern(rawPattern, vocab.word);
      return {
        pattern: strippedPattern,
        rawPattern,
        meaning: (f.meaning || extractVocabPrimaryMeaning(vocab)).trim(),
        example: (f.example || '').trim(),
      };
    })
    .filter((item) => {
      const key = normalizeText(item.pattern);
      if (!key || key === selfNorm || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

/**
 * Trích xuất toàn bộ câu ví dụ tiếng Anh từ meaningDetails, forms và trường example của thẻ từ vựng.
 */
export const extractVocabAllExamples = (vocab) => {
  if (!vocab) return [];
  const results = [];
  const seen = new Set();

  const pushExample = (rawVal, hintMeaning = '') => {
    let text = '';
    if (typeof rawVal === 'string') {
      text = rawVal.trim();
    } else if (rawVal && typeof rawVal === 'object') {
      text = String(rawVal.en || rawVal.english || rawVal.text || rawVal.sentence || '').trim();
    }
    if (!text) return;
    const key = normalizeText(text);
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push({
      sentence: text,
      hintMeaning: (hintMeaning || '').trim(),
    });
  };

  let details = vocab.meaningDetails;
  if (typeof details === 'string') {
    try {
      details = JSON.parse(details);
    } catch {
      details = null;
    }
  }
  if ((!Array.isArray(details) || details.length === 0) && vocab.meaningDetailsJson) {
    try {
      details = JSON.parse(vocab.meaningDetailsJson);
    } catch {
      details = null;
    }
  }
  if (Array.isArray(details)) {
    details.forEach((d) => {
      const mHint = typeof d === 'object' ? d?.text || d?.meaning || '' : '';
      if (Array.isArray(d?.exampleList)) {
        d.exampleList.forEach((ex) => pushExample(ex, mHint));
      }
      if (d?.example) {
        pushExample(d.example, mHint);
      }
    });
  }

  if (Array.isArray(vocab.forms)) {
    vocab.forms.forEach((f) => {
      if (!f) return;
      const mHint = f.meaning || '';
      if (f.example) pushExample(f.example, mHint);
      if (Array.isArray(f.examples)) {
        f.examples.forEach((ex) => pushExample(ex, mHint));
      }
    });
  }

  if (vocab.example) {
    pushExample(vocab.example, extractVocabPrimaryMeaning(vocab));
  }

  return results;
};

/**
 * Tạo danh sách câu ví dụ đục lỗ hợp lệ cho dạng bài "Điền từ vào câu" (fill_blank).
 * Tự nhận diện từ gốc & dạng chia động từ/số nhiều/bất quy tắc bên trong câu ví dụ.
 */
export const extractVocabFillBlankCandidates = (vocab) => {
  if (!vocab || !vocab.word || !vocab.word.trim()) return [];
  const examples = extractVocabAllExamples(vocab);
  if (examples.length === 0) return [];

  const cleanWord = vocab.word
    .trim()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const strippedCore = cleanWord.replace(/^(?:to|a|an|the)\s+/i, '').trim();
  const phraseCandidates = Array.from(new Set([cleanWord, strippedCore].filter(Boolean)));

  const fullRegexParts = [];
  phraseCandidates.forEach((phrase) => {
    const parts = phrase.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      buildWordInflections(parts[0]).forEach((inf) => fullRegexParts.push(escapeRegex(inf)));
    } else if (parts.length > 1) {
      const firstAlts = buildWordInflections(parts[0]).map(escapeRegex).join('|');
      const restEscaped = parts.slice(1).map(escapeRegex).join('\\s+');
      fullRegexParts.push(`(?:${firstAlts})\\s+${restEscaped}`);
    }
  });

  if (fullRegexParts.length === 0) return [];
  const fullGroup = `(?:${Array.from(new Set(fullRegexParts)).join('|')})`;
  const fullMatchRe = new RegExp(`(?<![a-zA-Z])(${fullGroup})(?![a-zA-Z])`, 'i');
  const fullMaskAllRe = new RegExp(`(?<![a-zA-Z])${fullGroup}(?![a-zA-Z])`, 'gi');

  // Fallback cho cụm động từ tách được trong câu ví dụ (vd: "pick up" trong "He picked the box up.")
  let sepRootRe = null;
  let sepRestTokens = [];
  let sepBaseRoot = '';
  if (strippedCore.includes(' ')) {
    const coreParts = strippedCore.split(/\s+/).filter(Boolean);
    sepBaseRoot = coreParts[0];
    sepRestTokens = coreParts.slice(1);
    const firstAlts = buildWordInflections(coreParts[0]).map(escapeRegex).join('|');
    sepRootRe = new RegExp(`(?<![a-zA-Z])(${firstAlts})(?![a-zA-Z])`, 'i');
  }

  const primaryMeaning = extractVocabPrimaryMeaning(vocab);
  const candidates = [];

  for (const { sentence, hintMeaning } of examples) {
    let match = fullMatchRe.exec(sentence);
    let usedSeparable = false;

    if (
      !match &&
      sepRootRe &&
      sepRestTokens.every((rt) =>
        new RegExp(`(?<![a-zA-Z])${escapeRegex(rt)}(?![a-zA-Z])`, 'i').test(sentence)
      )
    ) {
      match = sepRootRe.exec(sentence);
      usedSeparable = true;
    }

    if (!match) continue;

    const matchedForm = match[1];
    const startIdx = match.index;
    const endIdx = startIdx + matchedForm.length;
    const blankBefore = sentence.slice(0, startIdx);
    // Nếu từ đó lặp thêm lần nữa phía sau trong cùng câu ví dụ, che luôn bằng "___" để không lộ đáp án
    const rawAfter = sentence.slice(endIdx);
    const blankAfter = usedSeparable ? rawAfter : rawAfter.replace(fullMaskAllRe, '___');

    // Chấp nhận cả dạng đã chia trong câu ("painting") lẫn từ gốc trong từ điển ("paint")
    const acceptedSet = new Set([matchedForm]);
    if (usedSeparable && sepBaseRoot) {
      acceptedSet.add(sepBaseRoot);
    } else {
      acceptedSet.add(cleanWord);
      if (strippedCore) acceptedSet.add(strippedCore);
    }

    candidates.push({
      blankBefore,
      blankAfter,
      matchedForm,
      fullSentence: sentence,
      acceptedAnswers: Array.from(acceptedSet).filter(Boolean),
      hintMeaning: hintMeaning || primaryMeaning,
    });
  }

  return candidates;
};

const extractDirectList = (raw) => {
  if (!raw) return [];
  const items = typeof raw === 'string' ? raw.split(/[,;\n]/) : Array.isArray(raw) ? raw : [];
  return items.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
};

export const extractVocabRelations = (vocab, allVocabs = []) => {
  if (!vocab) return { synonyms: [], closeMeanings: [] };
  const cleanSelf = normalizeText(vocab.word);
  const rel = resolveVocabRelations(vocab, allVocabs);

  const rawSyn = [
    ...extractDirectList(vocab.synonyms),
    ...extractDirectList(vocab.synonym),
    ...(rel.synonyms || []),
  ];
  const rawClose = [
    ...extractDirectList(vocab.closeMeanings),
    ...extractDirectList(vocab.nearSynonyms),
    ...(rel.closeMeanings || []),
  ];

  let details = vocab.meaningDetails;
  if ((!Array.isArray(details) || details.length === 0) && vocab.meaningDetailsJson) {
    try {
      details = JSON.parse(vocab.meaningDetailsJson);
    } catch {
      details = null;
    }
  }
  if (Array.isArray(details)) {
    details.forEach((d) => {
      rawSyn.push(...extractDirectList(d?.synonyms), ...extractDirectList(d?.synonym));
      rawClose.push(...extractDirectList(d?.closeMeanings), ...extractDirectList(d?.nearSynonyms));
    });
  }
  if (Array.isArray(vocab.forms)) {
    vocab.forms.forEach((f) => {
      rawSyn.push(...extractDirectList(f?.synonyms), ...extractDirectList(f?.synonym));
      rawClose.push(...extractDirectList(f?.closeMeanings), ...extractDirectList(f?.nearSynonyms));
    });
  }

  const dedup = (arr) => {
    const seen = new Set();
    return arr.filter((w) => {
      const k = normalizeText(w);
      if (!k || k === cleanSelf || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  return {
    synonyms: dedup(rawSyn),
    closeMeanings: dedup(rawClose),
  };
};

/**
 * Trích xuất các câu ví dụ tiếng Anh hợp lệ để làm câu hỏi Nghe & chép lại câu.
 */
export const extractVocabListenSentences = (vocab) => {
  const examples = extractVocabAllExamples(vocab);
  if (examples.length === 0) return [];
  const results = [];
  const seen = new Set();

  examples.forEach((ex) => {
    const cleaned = String(ex.sentence || '')
      .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || !/[a-zA-Z]/.test(cleaned)) return;
    if (cleaned.split(/\s+/).length < 2) return;
    const key = normalizeText(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key);
    results.push({
      sentence: cleaned,
      hintMeaning: ex.hintMeaning || '',
    });
  });

  return results;
};

/**
 * Thống kê số lượng từ đủ điều kiện cho từng dạng câu hỏi trong bộ từ nguồn.
 */
export const analyzeQuizCapabilities = (sourceWords = [], allVocabs = []) => {
  const safeWords = (sourceWords || []).filter((w) => w && w.word && w.word.trim());
  const pool = allVocabs && allVocabs.length > 0 ? allVocabs : safeWords;

  const counts = {
    listen_type: 0,
    en_to_vi: 0,
    vi_to_en: 0,
    pattern_or_relation: 0,
    image_quiz: 0,
    fill_blank: 0,
  };
  let listenSentenceCount = 0;

  const uniqueMeaningsInPool = new Set(
    pool.map((v) => normalizeText(extractVocabPrimaryMeaning(v))).filter(Boolean)
  );
  const uniqueWordsInPool = new Set(
    pool.map((v) => normalizeText(v?.word)).filter(Boolean)
  );

  safeWords.forEach((v) => {
    counts.listen_type += 1;
    if (extractVocabListenSentences(v).length > 0) {
      listenSentenceCount += 1;
    }

    const meaning = extractVocabPrimaryMeaning(v);
    if (meaning && uniqueMeaningsInPool.size >= 2) {
      counts.en_to_vi += 1;
    }
    if (meaning && uniqueWordsInPool.size >= 2) {
      counts.vi_to_en += 1;
    }

    const patterns = extractVocabPatterns(v);
    const relations = extractVocabRelations(v, pool);
    if (
      patterns.length > 0 ||
      ((relations.synonyms.length > 0 || relations.closeMeanings.length > 0) && uniqueWordsInPool.size >= 2)
    ) {
      counts.pattern_or_relation += 1;
    }

    const displayImg = toDisplayImageUrl(v.imageUrl);
    if (displayImg) {
      counts.image_quiz += 1;
    }

    if (extractVocabFillBlankCandidates(v).length > 0) {
      counts.fill_blank += 1;
    }
  });

  return {
    totalWords: safeWords.length,
    counts,
    listenSentenceCount,
  };
};

/**
 * Sinh các biến thể Pattern nhiễu bằng cách đổi giới từ (khi kho có ít Pattern khác nhau).
 */
const generatePatternDistractors = (targetPattern, allVocabs, excludeSet) => {
  const distractors = [];
  const seen = new Set(excludeSet);

  // 1. Ưu tiên Pattern thật từ các từ khác trong kho
  const poolPatterns = shuffle(
    (allVocabs || [])
      .flatMap((v) => extractVocabPatterns(v).map((p) => p.pattern))
      .filter((p) => p && !seen.has(normalizeText(p)))
  );

  for (const pat of poolPatterns) {
    const key = normalizeText(pat);
    if (seen.has(key)) continue;
    seen.add(key);
    distractors.push(pat);
    if (distractors.length >= 3) return distractors;
  }

  // 2. Nếu chưa đủ 3 nhiễu, đổi giới từ trong chính Pattern đích để tạo câu luyện giới từ cực sát
  const tokens = targetPattern.split(/\s+/);
  const prepIdx = tokens.findIndex((t) => COMMON_PREPOSITIONS.includes(t.toLowerCase()));
  if (prepIdx !== -1) {
    const originalPrep = tokens[prepIdx].toLowerCase();
    for (const candidatePrep of shuffle(COMMON_PREPOSITIONS)) {
      if (candidatePrep === originalPrep) continue;
      const mutatedTokens = [...tokens];
      mutatedTokens[prepIdx] = candidatePrep;
      const mutated = mutatedTokens.join(' ');
      const key = normalizeText(mutated);
      if (!seen.has(key)) {
        seen.add(key);
        distractors.push(mutated);
      }
      if (distractors.length >= 3) return distractors;
    }
  }

  // 3. Fallback biến thể cấu trúc cơ bản
  const fallbackTemplates = ['sb/sth to sth', 'sb/sth with sth', 'sb/sth from sth', 'doing sth', 'to do sth'];
  for (const tpl of shuffle(fallbackTemplates)) {
    const key = normalizeText(tpl);
    if (!seen.has(key)) {
      seen.add(key);
      distractors.push(tpl);
    }
    if (distractors.length >= 3) break;
  }

  return distractors;
};

/**
 * Chọn tối đa 3 từ tiếng Anh nhiễu (ưu tiên cùng POS / Word Family / gốc Phrasal Verb, loại trừ từ đồng nghĩa).
 */
const pickEnglishWordDistractors = (vocab, allVocabs, forbiddenWords = new Set()) => {
  const targetPos = getVocabPosNormalized(vocab);
  const targetRoot = targetPos === 'phrasal_verb' ? extractPhrasalVerbRoot(vocab.word) : '';
  const targetWfId = vocab.wordFamilyId ? String(vocab.wordFamilyId) : null;

  const scored = [];
  const seen = new Set(forbiddenWords);
  seen.add(normalizeText(vocab.word));

  (allVocabs || []).forEach((candidate) => {
    if (!candidate || !candidate.word) return;
    const key = normalizeText(candidate.word);
    if (!key || seen.has(key)) return;
    seen.add(key);

    let score = 0;
    const candPos = getVocabPosNormalized(candidate);
    if (candPos && candPos === targetPos) score += 3;
    if (targetWfId && candidate.wordFamilyId && String(candidate.wordFamilyId) === targetWfId) score += 4;
    if (targetRoot && candPos === 'phrasal_verb' && extractPhrasalVerbRoot(candidate.word) === targetRoot) {
      score += 5;
    }
    // Thêm độ ngẫu nhiên nhẹ để mỗi lượt đề không lặp y hệt nhau
    score += Math.random() * 2.5;
    scored.push({ text: candidate.word.trim(), score });
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.text);
};

/**
 * Chọn tối đa 3 nghĩa tiếng Việt nhiễu (ưu tiên cùng POS, loại trừ nghĩa của chính từ & các từ đồng/gần nghĩa).
 */
const pickVietnameseMeaningDistractors = (vocab, correctMeaning, allVocabs, forbiddenWords = new Set()) => {
  const targetPos = getVocabPosNormalized(vocab);
  const seenMeanings = new Set([normalizeText(correctMeaning)]);
  const scored = [];

  (allVocabs || []).forEach((candidate) => {
    if (!candidate || !candidate.word) return;
    const candWordKey = normalizeText(candidate.word);
    if (candWordKey === normalizeText(vocab.word) || forbiddenWords.has(candWordKey)) return;

    const meaning = extractVocabPrimaryMeaning(candidate);
    const meaningKey = normalizeText(meaning);
    if (!meaningKey || seenMeanings.has(meaningKey)) return;
    seenMeanings.add(meaningKey);

    let score = getVocabPosNormalized(candidate) === targetPos ? 3 : 0;
    score += Math.random() * 2.5;
    scored.push({ text: meaning, score });
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.text);
};

const buildSingleQuestion = (vocab, type, allVocabs, options = {}, idx = 0) => {
  const primaryMeaning = extractVocabPrimaryMeaning(vocab);
  const example = extractVocabFirstExample(vocab);
  const posBadge = getVocabPosBadgeInfo(vocab);
  const relations = extractVocabRelations(vocab, allVocabs);
  const forbiddenRelated = new Set([
    normalizeText(vocab.word),
    ...relations.synonyms.map(normalizeText),
    ...relations.closeMeanings.map(normalizeText),
  ]);

  const baseMeta = {
    id: `q-${idx}-${vocab.id || vocab.word}-${type}`,
    vocabId: vocab.id ? String(vocab.id) : null,
    word: vocab.word.trim(),
    phonetic: vocab.phonetic || '',
    audioUrl: vocab.audioUrl || '',
    imageUrl: toDisplayImageUrl(vocab.imageUrl) || '',
    posBadge,
    meaning: primaryMeaning,
    example,
  };

  if (type === 'listen_type') {
    const listenMode = options.listenMode || 'mix';
    const sentences = extractVocabListenSentences(vocab);
    let useSentence = false;

    if (listenMode === 'sentence') {
      if (sentences.length === 0) return null;
      useSentence = true;
    } else if (listenMode === 'mix' && sentences.length > 0) {
      useSentence = Math.random() < 0.5;
    }

    if (useSentence) {
      const picked = sentences[Math.floor(Math.random() * sentences.length)];
      return {
        ...baseMeta,
        type: 'listen_type',
        subType: 'listen_sentence',
        inputMode: 'typing',
        speakText: picked.sentence,
        promptLabel: 'Nghe câu ví dụ và điền lại chính xác bằng tiếng Anh',
        correctAnswer: picked.sentence,
        options: [],
      };
    }

    return {
      ...baseMeta,
      type: 'listen_type',
      subType: 'listen_word',
      inputMode: 'typing',
      speakText: vocab.word.trim(),
      promptLabel: 'Nghe phát âm và điền từ vựng tiếng Anh',
      correctAnswer: vocab.word.trim(),
      options: [],
    };
  }

  if (type === 'en_to_vi') {
    if (!primaryMeaning) return null;
    const distractors = pickVietnameseMeaningDistractors(vocab, primaryMeaning, allVocabs, forbiddenRelated);
    if (distractors.length < 1) return null;
    const choices = shuffle([primaryMeaning, ...distractors]);
    return {
      ...baseMeta,
      type: 'en_to_vi',
      inputMode: 'mcq',
      promptLabel: 'Chọn nghĩa tiếng Việt đúng của từ này',
      correctAnswer: primaryMeaning,
      options: choices,
    };
  }

  if (type === 'vi_to_en') {
    if (!primaryMeaning) return null;
    const distractors = pickEnglishWordDistractors(vocab, allVocabs, forbiddenRelated);
    if (distractors.length < 1) return null;
    const choices = shuffle([vocab.word.trim(), ...distractors]);
    return {
      ...baseMeta,
      type: 'vi_to_en',
      inputMode: 'mcq',
      promptLabel: 'Chọn từ tiếng Anh tương ứng với nghĩa dưới đây',
      correctAnswer: vocab.word.trim(),
      options: choices,
    };
  }

  if (type === 'pattern_or_relation') {
    const patterns = extractVocabPatterns(vocab);
    const hasPattern = patterns.length > 0;
    const hasSyn = relations.synonyms.length > 0;
    const hasClose = relations.closeMeanings.length > 0;

    const candidates = [];
    if (hasPattern) candidates.push('pattern');
    if (hasSyn) candidates.push('synonym');
    if (hasClose) candidates.push('close');
    if (candidates.length === 0) return null;

    const pickedSubtype = candidates[Math.floor(Math.random() * candidates.length)];

    if (pickedSubtype === 'pattern') {
      const targetPat = patterns[Math.floor(Math.random() * patterns.length)];
      const excludeSet = new Set(patterns.map((p) => normalizeText(p.pattern)));
      const distractors = generatePatternDistractors(targetPat.pattern, allVocabs, excludeSet);
      if (distractors.length < 1) return null;
      return {
        ...baseMeta,
        type: 'pattern_or_relation',
        subType: 'pattern',
        inputMode: 'mcq',
        promptLabel: 'Chọn mẫu cấu trúc (Pattern) đi với từ này',
        patternHintMeaning: targetPat.meaning,
        example: targetPat.example || example,
        correctAnswer: targetPat.pattern,
        options: shuffle([targetPat.pattern, ...distractors]),
      };
    }

    const isSyn = pickedSubtype === 'synonym';
    const relList = isSyn ? relations.synonyms : relations.closeMeanings;
    const correctRel = relList[Math.floor(Math.random() * relList.length)];
    const distractors = pickEnglishWordDistractors(vocab, allVocabs, forbiddenRelated);
    if (distractors.length < 1) return null;

    return {
      ...baseMeta,
      type: 'pattern_or_relation',
      subType: isSyn ? 'synonym' : 'close',
      inputMode: 'mcq',
      promptLabel: isSyn
        ? 'Chọn từ ĐỒNG NGHĨA với từ tiếng Anh dưới đây'
        : 'Chọn từ có NGHĨA TƯƠNG ĐƯƠNG với từ dưới đây',
      correctAnswer: correctRel,
      options: shuffle([correctRel, ...distractors]),
    };
  }

  if (type === 'image_quiz') {
    const displayImg = toDisplayImageUrl(vocab.imageUrl);
    if (!displayImg) return null;

    const imageAnswerMode = options.imageAnswerMode || 'mix';
    let mode = imageAnswerMode;
    if (mode === 'mix') {
      mode = Math.random() < 0.5 ? 'mcq' : 'typing';
    }

    if (mode === 'mcq') {
      const distractors = pickEnglishWordDistractors(vocab, allVocabs, forbiddenRelated);
      if (distractors.length >= 1) {
        return {
          ...baseMeta,
          type: 'image_quiz',
          subType: 'image_mcq',
          inputMode: 'mcq',
          promptLabel: 'Nhìn hình minh họa và chọn từ tiếng Anh đúng',
          correctAnswer: vocab.word.trim(),
          options: shuffle([vocab.word.trim(), ...distractors]),
        };
      }
    }

    return {
      ...baseMeta,
      type: 'image_quiz',
      subType: 'image_typing',
      inputMode: 'typing',
      promptLabel: 'Nhìn hình minh họa và điền từ tiếng Anh đúng',
      correctAnswer: vocab.word.trim(),
      options: [],
    };
  }

  if (type === 'fill_blank') {
    const blankCandidates = extractVocabFillBlankCandidates(vocab);
    if (blankCandidates.length === 0) return null;
    const picked = blankCandidates[Math.floor(Math.random() * blankCandidates.length)];
    return {
      ...baseMeta,
      type: 'fill_blank',
      subType: 'example_cloze',
      inputMode: 'typing',
      promptLabel: 'Điền từ tiếng Anh thích hợp vào chỗ trống trong câu ví dụ',
      blankBefore: picked.blankBefore,
      blankAfter: picked.blankAfter,
      fullSentence: picked.fullSentence,
      meaning: picked.hintMeaning || primaryMeaning,
      correctAnswer: picked.matchedForm,
      acceptedAnswers: picked.acceptedAnswers,
      options: [],
    };
  }

  return null;
};

export const MAX_QUIZ_QUESTIONS = 200;

// Các dạng phụ thuộc dữ liệu cụ thể (hình ảnh, pattern/đồng nghĩa, câu ví dụ đục lỗ):
// KHÔNG cho phép chọn vượt quá số lượng thực tế có trong danh sách.
export const STRICT_CAP_QUIZ_TYPES = new Set([
  'fill_blank',
  'pattern_or_relation',
  'image_quiz',
]);

// Thứ tự ưu tiên phân bổ câu hỏi: 4 dạng ưu tiên cao -> 2 dạng trắc nghiệm cơ bản (VI -> EN)
export const PRIORITY_QUIZ_TYPES = [
  'listen_type',
  'fill_blank',
  'pattern_or_relation',
  'image_quiz',
];

const SECONDARY_QUIZ_TYPES = ['vi_to_en', 'en_to_vi'];

export const getMaxCountForQuizType = (typeId, eligibleCount = 0, options = {}) => {
  const safeEligible = Math.max(0, Math.floor(Number(eligibleCount) || 0));
  if (safeEligible === 0) return 0;
  if (
    STRICT_CAP_QUIZ_TYPES.has(typeId) ||
    (typeId === 'listen_type' && options?.listenMode === 'sentence')
  ) {
    return Math.min(MAX_QUIZ_QUESTIONS, safeEligible);
  }
  return MAX_QUIZ_QUESTIONS;
};

/**
 * Phân bổ tự động tổng số câu mục tiêu theo thứ tự ưu tiên:
 * 1. Nghe & điền từ -> 2. Điền từ vào câu -> 3. Pattern/Đồng/Gần nghĩa -> 4. Hình ảnh -> 5. Việt→Anh (VI), 6. Anh→Việt (EN).
 * - Phần trong phạm vi số lượng từ vựng (`<= totalSourceWords`): ưu tiên mạnh 4 dạng trọng tâm, vẫn chia đều cho VI/EN.
 * - Phần câu dư ra khi vượt tổng số từ (`> totalSourceWords`, VD: 31 câu trong danh sách 26 từ -> dư 5 câu):
 *   chia đều xoay vòng đúng theo thứ tự 4 dạng ưu tiên (1→4), sau đó câu thứ 5 & 6 chia tiếp cho VI và EN.
 * - Các dạng phụ thuộc dữ liệu (fill_blank, pattern_or_relation, image_quiz, hoặc listen_type chế độ Chỉ câu) luôn bị khóa trần đúng bằng số từ hợp lệ.
 */
export const distributeQuestionCounts = (
  totalTarget = 10,
  enabledTypes = [],
  maxCountsByType = {},
  totalSourceWords = null,
  options = {}
) => {
  const result = {};
  QUIZ_TYPE_DEFINITIONS.forEach((def) => {
    result[def.id] = 0;
  });

  const enabledSet = new Set(
    (enabledTypes || []).filter((id) => (maxCountsByType[id] || 0) > 0)
  );
  if (enabledSet.size === 0) return result;

  const priorityEnabled = PRIORITY_QUIZ_TYPES.filter((id) => enabledSet.has(id));
  const secondaryEnabled = SECONDARY_QUIZ_TYPES.filter((id) => enabledSet.has(id));
  const orderedAll = [...priorityEnabled, ...secondaryEnabled];

  const typeCaps = {};
  let maxPossibleTotal = 0;
  orderedAll.forEach((id) => {
    const cap = getMaxCountForQuizType(id, maxCountsByType[id] || 0, options);
    typeCaps[id] = cap;
    maxPossibleTotal += cap;
  });

  const totalToAllocate = Math.min(
    MAX_QUIZ_QUESTIONS,
    maxPossibleTotal,
    Math.max(0, Math.floor(totalTarget || 0))
  );
  if (totalToAllocate === 0) return result;

  const inferredWords = Math.max(
    0,
    ...Object.values(maxCountsByType || {}).map((n) => Math.floor(Number(n) || 0))
  );
  const baseLimit =
    typeof totalSourceWords === 'number' && totalSourceWords > 0
      ? Math.floor(totalSourceWords)
      : inferredWords;

  let baseRemaining = baseLimit > 0 ? Math.min(totalToAllocate, baseLimit) : totalToAllocate;
  let overflowRemaining = Math.max(0, totalToAllocate - baseRemaining);

  // Pha 1: Phân bổ phần cơ bản (trong phạm vi tổng số từ vựng) — xen kẽ lượt toàn bộ & lượt 4 dạng ưu tiên
  let passIndex = 0;
  let safety = baseRemaining * 2 + 20;

  while (baseRemaining > 0 && safety > 0) {
    safety -= 1;
    const passList =
      passIndex % 2 === 0 || priorityEnabled.length === 0 ? orderedAll : priorityEnabled;
    let allocatedInPass = false;

    for (const typeId of passList) {
      if (baseRemaining <= 0) break;
      if (result[typeId] < typeCaps[typeId]) {
        result[typeId] += 1;
        baseRemaining -= 1;
        allocatedInPass = true;
      }
    }

    if (!allocatedInPass) {
      let fallbackAllocated = false;
      for (const typeId of orderedAll) {
        if (baseRemaining <= 0) break;
        if (result[typeId] < typeCaps[typeId]) {
          result[typeId] += 1;
          baseRemaining -= 1;
          fallbackAllocated = true;
        }
      }
      if (!fallbackAllocated) break;
    }

    passIndex += 1;
  }

  // Pha 2: Phân bổ phần câu dư ra (khi chọn nhiều câu hơn tổng số từ vựng)
  // Xoay vòng đều: 4 dạng ưu tiên (1→4) trước, rồi đến VI và EN (ưu tiên bên đang ít câu hơn để luôn cân bằng)
  let overflowSafety = overflowRemaining * 2 + 20;
  while (overflowRemaining > 0 && overflowSafety > 0) {
    overflowSafety -= 1;
    const balancedSecondary = [...secondaryEnabled].sort((a, b) => {
      const diff = result[a] - result[b];
      if (diff !== 0) return diff;
      return secondaryEnabled.indexOf(a) - secondaryEnabled.indexOf(b);
    });
    const overflowPassList = [...priorityEnabled, ...balancedSecondary];
    let allocatedInPass = false;

    for (const typeId of overflowPassList) {
      if (overflowRemaining <= 0) break;
      if (result[typeId] < typeCaps[typeId]) {
        result[typeId] += 1;
        overflowRemaining -= 1;
        allocatedInPass = true;
      }
    }

    if (!allocatedInPass) break;
  }

  return result;
};

// Sắp xếp nhẹ để tránh 2 câu liền kề hỏi trùng đúng 1 từ (khi có từ >= 2 từ khác nhau)
const avoidAdjacentDuplicateWords = (questions) => {
  if (!Array.isArray(questions) || questions.length <= 2) return questions;
  const arr = [...questions];
  for (let i = 1; i < arr.length; i += 1) {
    const prevKey = normalizeText(arr[i - 1]?.word);
    const curKey = normalizeText(arr[i]?.word);
    if (prevKey && prevKey === curKey) {
      for (let j = i + 1; j < arr.length; j += 1) {
        if (normalizeText(arr[j]?.word) !== prevKey) {
          [arr[i], arr[j]] = [arr[j], arr[i]];
          break;
        }
      }
    }
  }
  return arr;
};

const isVocabEligibleForType = (vocab, type, pool, options = {}) => {
  if (!vocab || !vocab.word || !vocab.word.trim()) return false;
  if (type === 'listen_type') {
    if (options?.listenMode === 'sentence') {
      return extractVocabListenSentences(vocab).length > 0;
    }
    return true;
  }
  if (type === 'image_quiz') return Boolean(toDisplayImageUrl(vocab.imageUrl));
  if (type === 'fill_blank') return extractVocabFillBlankCandidates(vocab).length > 0;
  if (type === 'en_to_vi' || type === 'vi_to_en') {
    return Boolean(extractVocabPrimaryMeaning(vocab));
  }
  if (type === 'pattern_or_relation') {
    const pats = extractVocabPatterns(vocab);
    const rels = extractVocabRelations(vocab, pool);
    return pats.length > 0 || rels.synonyms.length > 0 || rels.closeMeanings.length > 0;
  }
  return false;
};

/**
 * Tạo bộ câu hỏi Quiz theo số lượng từng dạng (`typeCounts`) hoặc phân bổ cân bằng tự động.
 * - Ưu tiên không lặp lại cùng một từ giữa các dạng khác nhau (chỉ tái sử dụng từ ở dạng khác khi tổng câu > tổng số từ).
 * - Trong cùng một dạng bài tuyệt đối không lặp cùng một từ.
 */
export const generateQuizQuestions = ({
  sourceWords = [],
  allVocabs = [],
  enabledTypes = ['listen_type', 'en_to_vi', 'vi_to_en', 'pattern_or_relation', 'image_quiz', 'fill_blank'],
  questionCount = 10,
  typeCounts = null,
  imageAnswerMode = 'mix',
  listenMode = 'mix',
}) => {
  const safeWords = shuffle((sourceWords || []).filter((w) => w && w.word && w.word.trim()));
  if (safeWords.length === 0) return [];

  const pool = allVocabs && allVocabs.length > 0 ? allVocabs : safeWords;
  const modeOptions = { imageAnswerMode, listenMode };

  // Nhánh 1: Người dùng chọn số lượng cụ thể cho từng dạng bài (typeCounts)
  if (typeCounts && typeof typeCounts === 'object') {
    const typePriority =
      listenMode === 'sentence'
        ? [
            'pattern_or_relation',
            'fill_blank',
            'listen_type',
            'image_quiz',
            'en_to_vi',
            'vi_to_en',
          ]
        : [
            'pattern_or_relation',
            'fill_blank',
            'image_quiz',
            'en_to_vi',
            'vi_to_en',
            'listen_type',
          ];
    const requestedTypes = typePriority.filter((t) => Number(typeCounts[t]) > 0);
    if (requestedTypes.length === 0) return [];

    const usedGlobally = new Set();
    const collected = [];

    for (const typeId of requestedTypes) {
      const eligibleWords = shuffle(
        safeWords.filter((w) => isVocabEligibleForType(w, typeId, pool, modeOptions))
      );
      if (eligibleWords.length === 0) continue;

      const isStrictType =
        STRICT_CAP_QUIZ_TYPES.has(typeId) ||
        (typeId === 'listen_type' && listenMode === 'sentence');
      const maxAllowedForType = isStrictType
        ? eligibleWords.length
        : MAX_QUIZ_QUESTIONS;
      const desired = Math.min(
        maxAllowedForType,
        Math.max(0, Math.floor(Number(typeCounts[typeId]) || 0))
      );
      if (desired <= 0) continue;

      let builtForType = 0;
      let round = 0;
      const maxRounds = isStrictType ? 1 : Math.ceil(desired / eligibleWords.length) + 2;

      while (builtForType < desired && round < maxRounds) {
        // Vòng 1 ưu tiên các từ chưa xuất hiện ở bất kỳ dạng nào khác; các vòng sau xáo ngẫu nhiên để luyện lặp lại
        const roundOrder =
          round === 0
            ? [
                ...eligibleWords.filter((w) => !usedGlobally.has(String(w.id || normalizeText(w.word)))),
                ...eligibleWords.filter((w) => usedGlobally.has(String(w.id || normalizeText(w.word)))),
              ]
            : shuffle(eligibleWords);

        let builtThisRound = 0;
        for (const vocab of roundOrder) {
          if (builtForType >= desired) break;
          const wordKey = String(vocab.id || normalizeText(vocab.word));
          const built = buildSingleQuestion(
            vocab,
            typeId,
            pool,
            modeOptions,
            collected.length
          );
          if (built) {
            usedGlobally.add(wordKey);
            collected.push(built);
            builtForType += 1;
            builtThisRound += 1;
          }
        }

        if (builtThisRound === 0) break;
        round += 1;
      }
    }

    return avoidAdjacentDuplicateWords(shuffle(collected)).map((q, idx) => ({
      ...q,
      id: `q-${idx}-${q.vocabId || q.word}-${q.type}`,
    }));
  }

  // Nhánh 2: Chế độ tự động cân bằng theo danh sách enabledTypes & tổng questionCount
  const activeTypes = enabledTypes.length > 0 ? enabledTypes : ['listen_type'];
  const targetCount = Math.min(MAX_QUIZ_QUESTIONS, Math.max(1, questionCount));

  // Đếm độ phủ để ưu tiên dùng các dạng "hiếm" hơn (như hình ảnh, pattern/đồng nghĩa) trước khi điền dạng phổ thông
  const usageCount = Object.fromEntries(activeTypes.map((t) => [t, 0]));
  const questions = [];

  for (let i = 0; i < targetCount; i += 1) {
    const vocab = safeWords[i % safeWords.length];
    const eligibleForWord = activeTypes.filter((t) =>
      isVocabEligibleForType(vocab, t, pool, modeOptions)
    );
    if (eligibleForWord.length === 0) continue;

    // Ưu tiên chọn dạng ít được dùng nhất trong đề (kèm thưởng nhẹ cho dạng giàu ngữ cảnh như image_quiz, pattern_or_relation, fill_blank)
    const ranked = shuffle(eligibleForWord).sort((a, b) => {
      const biasA = a === 'image_quiz' || a === 'pattern_or_relation' || a === 'fill_blank' ? -0.35 : 0;
      const biasB = b === 'image_quiz' || b === 'pattern_or_relation' || b === 'fill_blank' ? -0.35 : 0;
      return usageCount[a] + biasA - (usageCount[b] + biasB);
    });

    let built = null;
    for (const candidateType of ranked) {
      built = buildSingleQuestion(vocab, candidateType, pool, modeOptions, questions.length);
      if (built) {
        usageCount[candidateType] = (usageCount[candidateType] || 0) + 1;
        break;
      }
    }

    if (built) {
      questions.push(built);
    }
  }

  return avoidAdjacentDuplicateWords(questions).map((q, idx) => ({
    ...q,
    id: `q-${idx}-${q.vocabId || q.word}-${q.type}`,
  }));
};

/**
 * Rút gọn dữ liệu một thẻ từ vựng chỉ giữ các trường cần thiết cho Quiz
 * để lưu tạm gọn nhẹ trong localStorage (không chạm giới hạn dung lượng).
 */
export const compactVocabForQuizStorage = (v) => {
  if (!v || !v.word) return null;
  return {
    id: v.id ?? null,
    word: v.word,
    pos: v.pos || '',
    posLabel: v.posLabel || '',
    countability: v.countability || '',
    phonetic: v.phonetic || '',
    audioUrl: v.audioUrl || '',
    imageUrl: v.imageUrl || '',
    meaning: v.meaning || '',
    synonyms: v.synonyms || '',
    closeMeanings: v.closeMeanings || '',
    wordFamilyId: v.wordFamilyId ?? null,
    example: v.example || '',
    meaningDetails: Array.isArray(v.meaningDetails) ? v.meaningDetails : undefined,
    meaningDetailsJson: !Array.isArray(v.meaningDetails) ? (v.meaningDetailsJson || '') : '',
    forms: Array.isArray(v.forms)
      ? v.forms.map((f) => ({
          type: f?.type || '',
          pos: f?.pos || '',
          countability: f?.countability || '',
          pattern: f?.pattern || '',
          meaning: f?.meaning || '',
          example: f?.example || '',
          synonyms: f?.synonyms || '',
          closeMeanings: f?.closeMeanings || '',
        }))
      : [],
  };
};

/**
 * Lưu phiên Quiz tạm thời vào localStorage (chỉ tồn tại trong phiên thiết lập, làm bài & xem lại; sẽ xóa khi thoát).
 */
export const saveQuizSessionToStorage = (session) => {
  if (typeof window === 'undefined' || !session) return;
  try {
    localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Fallback nếu bộ từ quá lớn vượt hạn mức localStorage: bỏ mảng sourceWords, giữ lại sourceWordIds & câu hỏi
    try {
      const { sourceWords: _omitted, ...liteSession } = session;
      void _omitted;
      localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(liteSession));
    } catch {
      /* bỏ qua nếu bộ nhớ trình duyệt bị khóa */
    }
  }
};

export const loadQuizSessionFromStorage = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
};

export const clearQuizSessionFromStorage = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(QUIZ_STORAGE_KEY);
  } catch {
    /* bỏ qua */
  }
};
