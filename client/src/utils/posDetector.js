import nlp from 'compromise';
import { PHRASAL_PARTICLES } from './phrasalVerbGrouper.js';

const NON_ADVERB_LY_WORDS = new Set([
  'early', 'daily', 'weekly', 'monthly', 'yearly', 'friendly', 'likely', 'unlikely',
  'lovely', 'lonely', 'lively', 'only', 'silly', 'ugly', 'elderly', 'costly', 'deadly',
  'family', 'supply', 'apply', 'reply', 'rely', 'fly', 'ally', 'rally', 'bully', 'belly', 'jelly',
]);

const DETERMINERS_AND_PREPS = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'some', 'any', 'many', 'much', 'few', 'several', 'every', 'each', 'no', 'another', 'other',
  'of', 'in', 'for', 'with', 'without', 'about', 'into', 'from', 'by', 'through', 'regarding', 'concerning',
]);

const BE_AND_CONTINUOUS_AUX = new Set([
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'keep', 'keeps', 'kept', 'stop', 'stopped', 'continue', 'continues', 'continued',
]);

const MODAL_AND_DO_AUX = new Set([
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'do', 'does', 'did', "don't", "doesn't", "didn't", "can't", "won't", "wouldn't", "shouldn't", "couldn't",
]);

const SUBJECT_PRONOUNS = new Set(['i', 'you', 'we', 'they', 'he', 'she']);

const INTENSIFIERS_AND_LINKING = new Set([
  'very', 'so', 'too', 'quite', 'rather', 'extremely', 'highly', 'increasingly', 'more', 'most', 'less',
  'become', 'becomes', 'became', 'seem', 'seems', 'seemed', 'feel', 'feels', 'felt', 'remain', 'remains',
]);

const FINITE_FOLLOWING_VERBS = new Set([
  'is', 'are', 'was', 'were', 'has', 'have', 'had', 'can', 'could', 'will', 'would', 'may', 'might', 'must', 'should',
  'helps', 'help', 'requires', 'require', 'involves', 'involve', 'plays', 'provides', 'offers', 'means', 'refers', 'remains',
]);

const VERB_PARTICLES_AFTER_ING = new Set(['for', 'out', 'up', 'down', 'away', 'back', 'off', 'over', 'into', 'onto']);

const cleanToken = (raw) =>
  (raw || '')
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');

const tokenize = (text) =>
  (text || '')
    .trim()
    .split(/\s+/)
    .map(cleanToken)
    .filter(Boolean);

/**
 * Nhận diện nhanh theo hình thái / hậu tố rõ ràng hoặc cấu trúc cụm từ nhiều từ.
 */
export function detectPosFromMorphology(rawPhrase) {
  const clean = (rawPhrase || '').trim().toLowerCase();
  if (!clean) return '';
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    if (tokens.length <= 3 && tokens.slice(1).some((t) => PHRASAL_PARTICLES.has(t))) {
      return 'phrasal_verb';
    }
    return 'collocation';
  }
  const w = cleanToken(tokens[0]);
  if (!w) return '';
  if (/(tion|sion|ment|ness|ity|ance|ence|ship|ism|ist|hood|dom|logy|graphy)s?$/.test(w) && w.length > 4) {
    return 'n';
  }
  if (/ly$/.test(w) && w.length > 4 && !NON_ADVERB_LY_WORDS.has(w)) {
    return 'adv';
  }
  if (/(ous|ful|less|able|ible|ive|ic|ish)$/.test(w) && w.length > 4) {
    return 'adj';
  }
  if (/(ize|ise|ify)(d|s|ing)?$/.test(w) && w.length > 4) {
    return 'v';
  }
  return '';
}

/**
 * Phân tích ngữ cảnh 2 chiều (trước + sau từ bôi đen) để phân biệt các từ đa từ loại
 * và các từ đuôi -ing/-ed (vd: "financial accounting" -> n vs "is accounting for" -> v).
 */
export function detectPosFromContext(word, context = null) {
  const w = cleanToken(word);
  if (!w || !context) return '';

  const beforeTokens = tokenize(context.before);
  const afterTokens = tokenize(context.after);
  const prevWord = beforeTokens[beforeTokens.length - 1] || '';
  const nextWord = afterTokens[0] || '';
  const isIngWord = w.endsWith('ing') && w.length > 4;

  // 1. Quy tắc riêng cho từ đuôi -ing (accounting, learning, marketing, challenging...)
  if (isIngWord) {
    // "is accounting for", "was playing" -> Verb
    if (BE_AND_CONTINUOUS_AUX.has(prevWord) && (VERB_PARTICLES_AFTER_ING.has(nextWord) || nextWord)) {
      if (VERB_PARTICLES_AFTER_ING.has(nextWord)) return 'v';
    }
    // "Accounting for 50% of..." -> Verb (cụm phân từ + giới từ đi kèm)
    if (!prevWord && VERB_PARTICLES_AFTER_ING.has(nextWord)) {
      return 'v';
    }
    // "very challenging", "extremely interesting" -> Adjective
    if (INTENSIFIERS_AND_LINKING.has(prevWord)) {
      return 'adj';
    }
    // "financial accounting", "corporate accounting", "modern accounting" (đứng sau tính từ) -> Noun
    if (prevWord && /(al|ic|ive|ous|ful|able|ible|ern|ate)$/.test(prevWord) && prevWord.length > 3) {
      return 'n';
    }
    // "in accounting", "of accounting", "to accounting", "the accounting" -> Noun
    if (DETERMINERS_AND_PREPS.has(prevWord) || prevWord === 'to') {
      return 'n';
    }
    // "Accounting is...", "Learning requires..." (làm chủ ngữ trước động từ chia) -> Noun
    if (FINITE_FOLLOWING_VERBS.has(nextWord)) {
      return 'n';
    }
  }

  // 2. Ngữ cảnh chung 2 chiều cho mọi từ đơn
  if (MODAL_AND_DO_AUX.has(prevWord)) return 'v';
  if (prevWord === 'to') {
    return isIngWord ? 'n' : 'v';
  }
  if (SUBJECT_PRONOUNS.has(prevWord)) return 'v';
  if (INTENSIFIERS_AND_LINKING.has(prevWord)) return 'adj';

  if (DETERMINERS_AND_PREPS.has(prevWord)) {
    // Nếu ngay sau là động từ chia hoặc hết câu hoặc giới từ (vd: "the play is", "of play.", "in accounting") -> Noun
    if (!nextWord || FINITE_FOLLOWING_VERBS.has(nextWord) || DETERMINERS_AND_PREPS.has(nextWord)) {
      return 'n';
    }
    return 'n';
  }

  if (nextWord === 'of' || FINITE_FOLLOWING_VERBS.has(nextWord)) {
    return 'n';
  }

  return '';
}

/**
 * Dùng thư viện NLP `compromise` phân tích cấu trúc ngữ pháp của cả câu chứa từ bôi đen.
 */
export function detectPosWithCompromise(word, context = null) {
  const target = cleanToken(word);
  if (!target) return '';
  const sentence = (context?.sentence || word || '').trim();
  if (!sentence) return '';

  try {
    const parsed = nlp(sentence).json();
    const allTerms = [];
    for (const s of parsed) {
      if (Array.isArray(s.terms)) {
        for (const t of s.terms) {
          allTerms.push(t);
        }
      }
    }
    if (allTerms.length === 0) return '';

    const matchingIndices = [];
    allTerms.forEach((t, idx) => {
      const norm = cleanToken(t.normal || t.text);
      if (norm === target) matchingIndices.push(idx);
    });
    if (matchingIndices.length === 0) return '';

    // Nếu từ xuất hiện nhiều lần trong câu, chọn vị trí khớp với số từ đứng trước (context.before)
    let chosenIdx = matchingIndices[0];
    if (matchingIndices.length > 1 && context?.before) {
      const expectedIdx = tokenize(context.before).length;
      chosenIdx = matchingIndices.reduce((best, idx) =>
        Math.abs(idx - expectedIdx) < Math.abs(best - expectedIdx) ? idx : best
      );
    }

    const term = allTerms[chosenIdx];
    const tags = new Set(Array.isArray(term?.tags) ? term.tags : []);
    const nextTerm = allTerms[chosenIdx + 1];
    const nextTags = new Set(Array.isArray(nextTerm?.tags) ? nextTerm.tags : []);
    const prevTerm = allTerms[chosenIdx - 1];
    const prevTags = new Set(Array.isArray(prevTerm?.tags) ? prevTerm.tags : []);

    if (tags.has('Adverb')) return 'adv';
    if (tags.has('Adjective') && !tags.has('Verb')) return 'adj';

    // Gerund (-ing) trong compromise thường gắn cả Gerund + Verb: xét thêm vị trí so với danh từ / trợ động từ
    if (tags.has('Gerund')) {
      if (prevTags.has('Auxiliary') || prevTags.has('Copula')) return 'v';
      if (nextTags.has('Noun') && !prevTags.has('Preposition') && !prevTags.has('Determiner')) return 'adj';
      if (prevTags.has('Adjective') || prevTags.has('Preposition') || prevTags.has('Determiner') || nextTags.has('Verb') || nextTags.has('Copula')) {
        return 'n';
      }
      return '';
    }

    if (tags.has('Noun') && !tags.has('Verb')) return 'n';
    if (tags.has('Verb') && !tags.has('Noun')) return 'v';
    if (tags.has('Noun')) return 'n';
    if (tags.has('Verb')) return 'v';
    if (tags.has('Adjective')) return 'adj';
  } catch {
    return '';
  }

  return '';
}

/**
 * Tổng hợp cả 3 tầng (hình thái + ngữ cảnh 2 chiều + NLP compromise) và đối chiếu với danh sách POS từ điển.
 */
export function resolveWordPos(rawPhrase, context = null, dictPosList = []) {
  const clean = (rawPhrase || '').trim();
  if (!clean) return '';

  const morphPos = detectPosFromMorphology(clean);
  if (morphPos === 'phrasal_verb' || morphPos === 'collocation') {
    return morphPos;
  }

  const hasDict = Array.isArray(dictPosList) && dictPosList.length > 0;
  const inDict = (p) => Boolean(p) && (!hasDict || dictPosList.includes(p));

  const contextPos = detectPosFromContext(clean, context);
  const nlpPos = detectPosWithCompromise(clean, context);

  // Nếu từ điển chỉ có duy nhất 1 từ loại (vd: "repercussion" chỉ có "n") -> ưu tiên tuyệt đối
  if (hasDict && dictPosList.length === 1) {
    return dictPosList[0];
  }

  // Ưu tiên kết quả khớp đồng thời với danh sách từ loại hợp lệ của từ điển
  if (inDict(contextPos)) return contextPos;
  if (inDict(nlpPos)) return nlpPos;
  if (inDict(morphPos)) return morphPos;

  if (hasDict) return dictPosList[0];
  return contextPos || nlpPos || morphPos || '';
}

const INVARIANT_S_WORDS = new Set([
  'news', 'species', 'series', 'means', 'politics', 'economics', 'mathematics', 'physics',
  'linguistics', 'ethics', 'statistics', 'gymnastics', 'athletics', 'business', 'focus',
  'status', 'campus', 'virus', 'bonus', 'minus', 'plus', 'crisis', 'analysis', 'basis',
  'thesis', 'hypothesis', 'diagnosis', 'emphasis', 'oasis', 'axis',
]);

/**
 * Gợi ý dạng nguyên mẫu / số ít cho từ đang chia (vd: ideas -> idea, repercussions -> repercussion,
 * played -> play, curtailed -> curtail). Trả về '' nếu từ đã là dạng gốc hoặc không nên biến đổi.
 */
export function suggestBaseForm(rawWord, pos = '') {
  const trimmed = (rawWord || '').trim();
  if (!trimmed || trimmed.includes(' ') || trimmed.length < 3 || !/^[a-zA-Z-]+$/.test(trimmed)) {
    return '';
  }
  const lower = trimmed.toLowerCase();
  const normPos = (pos || '').trim().toLowerCase();
  if (normPos === 'phrasal_verb' || normPos === 'collocation' || normPos === 'idiom' || normPos === 'adj' || normPos === 'adv') {
    return '';
  }

  let candidate = '';
  try {
    if (normPos === 'n' || normPos === 'noun') {
      if (INVARIANT_S_WORDS.has(lower)) return '';
      let singular = nlp(lower).nouns().toSingular().text().trim();
      if (!singular || singular.toLowerCase() === lower) {
        if (lower.endsWith('s') && !lower.endsWith('ss')) {
          const forced = nlp(`the ${lower}`).nouns().toSingular().text().replace(/^the\s+/i, '').trim();
          if (forced && forced.toLowerCase() !== lower) {
            singular = forced;
          }
        }
      }
      candidate = singular;
    } else if (normPos === 'v' || normPos === 'verb') {
      let inf = nlp(lower).verbs().toInfinitive().text().trim();
      if (!inf || inf.toLowerCase() === lower) {
        const forced = nlp(`they ${lower}`).verbs().toInfinitive().text().trim();
        if (forced && forced.toLowerCase() !== lower) {
          inf = forced;
        }
      }
      candidate = inf;
    }
  } catch {
    return '';
  }

  const cleanCandidate = (candidate || '').trim().toLowerCase();
  if (
    !cleanCandidate ||
    cleanCandidate.includes(' ') ||
    cleanCandidate.length < 2 ||
    cleanCandidate === lower ||
    !/^[a-z-]+$/.test(cleanCandidate)
  ) {
    return '';
  }

  // Giữ kiểu viết hoa chữ cái đầu nếu từ gốc viết hoa
  if (trimmed[0] === trimmed[0].toUpperCase() && trimmed.slice(1) === trimmed.slice(1).toLowerCase()) {
    return cleanCandidate[0].toUpperCase() + cleanCandidate.slice(1);
  }
  return cleanCandidate;
}

