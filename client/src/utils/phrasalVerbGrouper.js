/**
 * Bộ tách động từ gốc & gom cụm Phrasal Verb theo động từ gốc
 * Ví dụ: pick up, pick on, pick at, pick sb up -> cùng động từ gốc "pick".
 */

export const PHRASAL_PARTICLES = new Set([
  'up', 'down', 'out', 'off', 'in', 'on', 'over', 'away', 'back', 'through',
  'along', 'around', 'round', 'about', 'into', 'across', 'by', 'forward',
  'apart', 'aside', 'ahead', 'together', 'onto', 'after', 'at', 'for', 'with',
  'from', 'to', 'of', 'against', 'under', 'behind', 'beneath', 'beyond',
  'without', 'within', 'upon', 'past', 'forth', 'aback',
]);

const IRREGULAR_VERB_LEMMAS = {
  took: 'take',
  taken: 'take',
  got: 'get',
  gotten: 'get',
  went: 'go',
  gone: 'go',
  came: 'come',
  gave: 'give',
  given: 'give',
  made: 'make',
  ran: 'run',
  brought: 'bring',
  held: 'hold',
  kept: 'keep',
  left: 'leave',
  stood: 'stand',
  broke: 'break',
  broken: 'break',
  caught: 'catch',
  fell: 'fall',
  fallen: 'fall',
  found: 'find',
  grew: 'grow',
  grown: 'grow',
  hung: 'hang',
  laid: 'lay',
  led: 'lead',
  paid: 'pay',
  said: 'say',
  saw: 'see',
  seen: 'see',
  sent: 'send',
  sat: 'sit',
  spoke: 'speak',
  spoken: 'speak',
  spent: 'spend',
  threw: 'throw',
  thrown: 'throw',
  told: 'tell',
  woke: 'wake',
  woken: 'wake',
  wore: 'wear',
  worn: 'wear',
  won: 'win',
  wrote: 'write',
  written: 'write',
  blew: 'blow',
  blown: 'blow',
  built: 'build',
  drew: 'draw',
  drawn: 'draw',
  drove: 'drive',
  driven: 'drive',
  ate: 'eat',
  eaten: 'eat',
  flew: 'fly',
  flown: 'fly',
  knew: 'know',
  known: 'know',
  met: 'meet',
  shown: 'show',
  sold: 'sell',
  stuck: 'stick',
  struck: 'strike',
  swept: 'sweep',
  tore: 'tear',
  torn: 'tear',
  thought: 'think',
  began: 'begin',
  begun: 'begin',
  chose: 'choose',
  chosen: 'choose',
  dealt: 'deal',
  felt: 'feel',
  fought: 'fight',
  forgot: 'forget',
  forgotten: 'forget',
  heard: 'hear',
  hid: 'hide',
  hidden: 'hide',
  lost: 'lose',
  meant: 'mean',
  rose: 'rise',
  risen: 'rise',
  shook: 'shake',
  shaken: 'shake',
  sank: 'sink',
  sunk: 'sink',
  slid: 'slide',
  stole: 'steal',
  stolen: 'steal',
  swore: 'swear',
  sworn: 'swear',
  taught: 'teach',
  understood: 'understand',
  withdrew: 'withdraw',
  withdrawn: 'withdraw',
  does: 'do',
  did: 'do',
  done: 'do',
  goes: 'go',
  has: 'have',
  had: 'have',
};

const KEEP_S_VERBS = new Set([
  'pass', 'press', 'dress', 'miss', 'cross', 'stress', 'mess', 'guess',
  'bless', 'toss', 'kiss', 'boss', 'gloss', 'access', 'address', 'assess',
  'dismiss', 'express', 'process', 'possess', 'discuss', 'focus', 'bus',
  'gas', 'plus', 'bias', 'alias', 'chorus', 'is', 'was',
]);

const KEEP_ING_VERBS = new Set([
  'bring', 'sing', 'ring', 'cling', 'fling', 'sling', 'spring', 'sting',
  'string', 'swing', 'wring', 'ping', 'ding', 'wing',
]);

export const isPhrasalVerbPos = (pos) => {
  const normalized = (pos || '').trim().toLowerCase();
  return (
    normalized === 'phrasal_verb' ||
    normalized === 'phrasal verb' ||
    normalized === 'phrasal-verb'
  );
};

export const isVerbPos = (pos) => {
  const normalized = (pos || '').trim().toLowerCase();
  return normalized === 'v' || normalized === 'verb';
};

export const normalizePhrasalKey = (phrase) =>
  (phrase || '')
    .trim()
    .toLowerCase()
    .replace(/^to\s+/i, '')
    .replace(/\s+/g, ' ');

/**
 * Chuẩn hóa động từ đầu cụm về dạng nguyên thể cơ bản (an toàn, không cắt hỏng từ gốc).
 */
export const normalizeRootVerb = (rawToken) => {
  const lower = (rawToken || '')
    .trim()
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z-]+$/g, '');

  if (!lower) return '';
  if (IRREGULAR_VERB_LEMMAS[lower]) return IRREGULAR_VERB_LEMMAS[lower];
  if (KEEP_S_VERBS.has(lower) || KEEP_ING_VERBS.has(lower)) return lower;

  // Quy tắc số ít ngôi 3 an toàn (carries -> carry, pushes -> push, picks -> pick)
  if (lower.endsWith('ies') && lower.length >= 5) {
    return `${lower.slice(0, -3)}y`;
  }
  if (/(ch|sh|x|z)es$/.test(lower) && lower.length >= 5) {
    return lower.slice(0, -2);
  }
  if (lower.endsWith('s') && !/(ss|us|is|as|os|es)$/.test(lower) && lower.length >= 4) {
    return lower.slice(0, -1);
  }

  return lower;
};

/**
 * Tách động từ gốc từ 1 cụm Phrasal Verb.
 * Ví dụ: "pick up" -> "pick", "to pick sb up" -> "pick", "look forward to" -> "look".
 */
export const extractPhrasalVerbRoot = (phrase) => {
  const cleaned = (phrase || '')
    .trim()
    .replace(/^to\s+/i, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const tokens = cleaned.split(' ').filter(Boolean);
  if (tokens.length === 0) return '';

  return normalizeRootVerb(tokens[0]);
};

/**
 * Tách cụm Phrasal Verb thành phần động từ đầu + phần tiểu từ/phần sau để tô màu phân biệt.
 * Ví dụ: "pick up" -> { verbPart: "pick", restPart: "up" }
 */
export const splitPhrasalVerbDisplay = (phrase) => {
  const trimmed = (phrase || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return { prefix: '', verbPart: '', restPart: '' };

  let prefix = '';
  let body = trimmed;
  if (/^to\s+/i.test(body)) {
    prefix = body.slice(0, body.indexOf(' ') + 1);
    body = body.slice(prefix.length).trim();
  }

  const firstSpace = body.indexOf(' ');
  if (firstSpace === -1) {
    return { prefix, verbPart: body, restPart: '' };
  }

  return {
    prefix,
    verbPart: body.slice(0, firstSpace),
    restPart: body.slice(firstSpace + 1).trim(),
  };
};

const parseCreatedAtMs = (value, fallbackId) => {
  if (value) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (typeof fallbackId === 'string' && /^[a-f0-9]{24}$/i.test(fallbackId)) {
    return parseInt(fallbackId.slice(0, 8), 16) * 1000;
  }
  return 0;
};

const extractPrimaryMeaning = (vocab, fallbackMeaning = '') => {
  if (fallbackMeaning && fallbackMeaning.trim()) return fallbackMeaning.trim();
  if (typeof vocab?.meaning === 'string' && vocab.meaning.trim()) {
    return vocab.meaning.trim();
  }
  if (Array.isArray(vocab?.meaningDetails) && vocab.meaningDetails.length > 0) {
    const first = vocab.meaningDetails[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') {
      return (first.text || first.meaning || '').trim();
    }
  }
  return '';
};

/**
 * Gom toàn bộ Phrasal Verb trong kho theo động từ gốc.
 * Hỗ trợ cả thẻ Phrasal Verb độc lập (pos === 'phrasal_verb') lẫn dữ liệu cũ có nhiều cụm trong `forms`.
 */
export const groupPhrasalVerbsByRoot = (vocabList = []) => {
  const safeList = Array.isArray(vocabList) ? vocabList : [];

  // Map động từ đơn gốc (Verb) để liên kết 2 chiều nếu có trong kho
  const baseVerbMap = new Map();
  safeList.forEach((v) => {
    if (!v || !v.word) return;
    const pos = v.pos || v.forms?.[0]?.pos || '';
    if (!isVerbPos(pos)) return;
    const cleanWord = v.word.trim().toLowerCase().replace(/^to\s+/i, '');
    if (!cleanWord || cleanWord.includes(' ')) return;
    if (!baseVerbMap.has(cleanWord)) {
      baseVerbMap.set(cleanWord, v);
    }
  });

  // Gom cụm theo rootVerb
  const groupsMap = new Map();

  const ensureGroup = (rootVerb) => {
    if (!groupsMap.has(rootVerb)) {
      groupsMap.set(rootVerb, {
        rootVerb,
        items: [],
        seenKeys: new Set(),
        baseVerbVocab: baseVerbMap.get(rootVerb) || null,
        latestCreatedAt: 0,
        earliestCreatedAt: Number.MAX_SAFE_INTEGER,
      });
    }
    return groupsMap.get(rootVerb);
  };

  const addItemToGroup = (rootVerb, item) => {
    if (!rootVerb || !item.phrase) return;
    const phraseKey = normalizePhrasalKey(item.phrase);
    if (!phraseKey) return;

    const group = ensureGroup(rootVerb);
    if (group.seenKeys.has(phraseKey)) {
      // Ưu tiên thẻ độc lập hơn mục legacy form nếu trùng tên cụm
      if (!item.isLegacyForm) {
        const existingIdx = group.items.findIndex(
          (ex) => normalizePhrasalKey(ex.phrase) === phraseKey
        );
        if (existingIdx !== -1 && group.items[existingIdx].isLegacyForm) {
          group.items[existingIdx] = item;
        }
      }
      return;
    }

    group.seenKeys.add(phraseKey);
    group.items.push(item);
    if (item.createdAtTs > group.latestCreatedAt) {
      group.latestCreatedAt = item.createdAtTs;
    }
    if (item.createdAtTs > 0 && item.createdAtTs < group.earliestCreatedAt) {
      group.earliestCreatedAt = item.createdAtTs;
    }
  };

  // Lượt 1: Các thẻ Phrasal Verb độc lập
  safeList.forEach((v) => {
    if (!v || !v.word) return;
    const pos = v.pos || v.forms?.[0]?.pos || '';
    if (!isPhrasalVerbPos(pos)) return;

    const createdAtTs = parseCreatedAtMs(v.createdAt, v.id);
    const wordText = v.word.trim();
    const forms = Array.isArray(v.forms) ? v.forms : [];

    // Tìm các sub-phrase khác với v.word trong dữ liệu cũ (nếu user từng gom nhiều cụm trong 1 thẻ)
    const legacySubForms = forms.filter((f) => {
      if (!f) return false;
      const isPvForm = f.type === 'phrasal_verb' || f.pos === 'phrasal_verb' || Boolean(f.phrase);
      if (!isPvForm) return false;
      const subPhrase = (f.phrase || f.collocation || f.pattern || '').trim();
      return subPhrase && normalizePhrasalKey(subPhrase) !== normalizePhrasalKey(wordText);
    });

    // Nếu wordText có nhiều hơn 1 từ (vd "pick up") HOẶC không có legacy sub-forms -> bản thân thẻ là 1 phrasal verb
    const hasMultipleTokens = wordText.replace(/^to\s+/i, '').includes(' ');
    if (hasMultipleTokens || legacySubForms.length === 0) {
      const rootVerb = extractPhrasalVerbRoot(wordText);
      if (rootVerb) {
        addItemToGroup(rootVerb, {
          key: `vocab-${v.id || wordText}`,
          phrase: wordText,
          meaning: extractPrimaryMeaning(v),
          imageUrl: v.imageUrl || '',
          vocab: v,
          isLegacyForm: false,
          createdAtTs,
        });
      }
    }

    // Hỗ trợ dữ liệu cũ: các cụm con được lưu trong forms của 1 thẻ nhóm (vd word="take", forms=["take up", "take off"])
    legacySubForms.forEach((f, idx) => {
      const subPhrase = (f.phrase || f.collocation || f.pattern || '').trim();
      const subRoot = extractPhrasalVerbRoot(subPhrase) || extractPhrasalVerbRoot(wordText);
      if (!subRoot) return;
      addItemToGroup(subRoot, {
        key: `legacy-${v.id || wordText}-${idx}-${subPhrase}`,
        phrase: subPhrase,
        meaning: extractPrimaryMeaning(v, f.meaning),
        imageUrl: v.imageUrl || '',
        vocab: v,
        isLegacyForm: true,
        createdAtTs,
      });
    });
  });

  // Lượt 2: Nếu có thẻ Verb/khác chứa legacy form phrasal_verb bên trong forms
  safeList.forEach((v) => {
    if (!v || !v.word) return;
    const pos = v.pos || v.forms?.[0]?.pos || '';
    if (isPhrasalVerbPos(pos)) return;
    const forms = Array.isArray(v.forms) ? v.forms : [];
    const createdAtTs = parseCreatedAtMs(v.createdAt, v.id);

    forms.forEach((f, idx) => {
      if (!f) return;
      if (f.type !== 'phrasal_verb' && f.pos !== 'phrasal_verb') return;
      const subPhrase = (f.phrase || f.collocation || f.pattern || '').trim();
      if (!subPhrase) return;
      const subRoot = extractPhrasalVerbRoot(subPhrase);
      if (!subRoot) return;
      addItemToGroup(subRoot, {
        key: `embedded-${v.id || v.word}-${idx}-${subPhrase}`,
        phrase: subPhrase,
        meaning: extractPrimaryMeaning(v, f.meaning),
        imageUrl: v.imageUrl || '',
        vocab: v,
        isLegacyForm: true,
        createdAtTs,
      });
    });
  });

  return Array.from(groupsMap.values()).map((group) => {
    const sortedItems = [...group.items].sort((a, b) =>
      a.phrase.localeCompare(b.phrase, 'en', { sensitivity: 'base' })
    );
    return {
      rootVerb: group.rootVerb,
      items: sortedItems,
      baseVerbVocab: group.baseVerbVocab,
      count: sortedItems.length,
      latestCreatedAt: group.latestCreatedAt,
      earliestCreatedAt:
        group.earliestCreatedAt === Number.MAX_SAFE_INTEGER
          ? group.latestCreatedAt
          : group.earliestCreatedAt,
    };
  });
};

/**
 * Tìm tất cả các Phrasal Verb cùng động từ gốc cho một thẻ Phrasal Verb cụ thể.
 * Trả về { rootVerb, siblings, baseVerbVocab }
 */
export const getSameRootPhrasalVerbs = (phraseOrVocab, vocabList = []) => {
  const phrase =
    typeof phraseOrVocab === 'string' ? phraseOrVocab : phraseOrVocab?.word || '';
  const rootVerb = extractPhrasalVerbRoot(phrase);
  if (!rootVerb) {
    return { rootVerb: '', siblings: [], baseVerbVocab: null };
  }

  const groups = groupPhrasalVerbsByRoot(vocabList);
  const matched = groups.find((g) => g.rootVerb === rootVerb);
  if (!matched) {
    // Vẫn kiểm tra xem động từ gốc đơn có tồn tại trong kho không
    const baseVerbVocab = (vocabList || []).find((v) => {
      if (!v || !v.word) return false;
      const pos = v.pos || v.forms?.[0]?.pos || '';
      if (!isVerbPos(pos)) return false;
      return v.word.trim().toLowerCase().replace(/^to\s+/i, '') === rootVerb;
    }) || null;

    return { rootVerb, siblings: [], baseVerbVocab };
  }

  return {
    rootVerb: matched.rootVerb,
    siblings: matched.items,
    baseVerbVocab: matched.baseVerbVocab,
  };
};

/**
 * Tìm tất cả các thẻ Phrasal Verb độc lập trong kho có chung động từ gốc với 1 thẻ Verb (ví dụ thẻ "pick (v)" -> "pick up", "pick on", "pick at").
 */
export const getLinkedPhrasalVerbsForVerb = (verbVocab, vocabList = []) => {
  if (!verbVocab || !verbVocab.word) return [];
  const pos = verbVocab.pos || verbVocab.forms?.[0]?.pos || '';
  if (!isVerbPos(pos)) return [];

  const cleanVerb = verbVocab.word.trim().toLowerCase().replace(/^to\s+/i, '');
  if (!cleanVerb || cleanVerb.includes(' ')) return [];

  const targetRoot = normalizeRootVerb(cleanVerb);
  if (!targetRoot) return [];

  const groups = groupPhrasalVerbsByRoot(vocabList);
  const matched = groups.find((g) => g.rootVerb === targetRoot);
  if (!matched) return [];

  return matched.items.filter(
    (item) => item.vocab && String(item.vocab.id) !== String(verbVocab.id)
  );
};
