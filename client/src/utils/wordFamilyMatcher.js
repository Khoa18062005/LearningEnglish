/**
 * Bộ phân tích hình thái học tiếng Anh (Morphological Stemmer & Word Family Matcher)
 * Dùng để tự động phát hiện và gợi ý các từ cùng họ (ví dụ: accountant ↔ accounting ↔ accountable).
 */

const PHRASE_POS_SET = new Set([
  'collocation',
  'collocations',
  'idiom',
  'idioms',
  'phrasal_verb',
  'phrasal verb',
]);

// Tiền tố tiếng Anh phổ biến (sắp xếp dài -> ngắn)
const PREFIXES = [
  'counter',
  'inter',
  'super',
  'trans',
  'under',
  'multi',
  'micro',
  'macro',
  'over',
  'semi',
  'anti',
  'auto',
  'self',
  'non',
  'dis',
  'mis',
  'pre',
  'pro',
  'sub',
  'out',
  'un',
  'in',
  'im',
  'il',
  'ir',
  're',
  'co',
  'de',
];

// Hậu tố tiếng Anh phân tầng (sắp xếp dài -> ngắn để bóc chính xác nhất)
const SUFFIXES = [
  'abilities',
  'ibilities',
  'ability',
  'ibility',
  'isation',
  'ization',
  'ational',
  'itional',
  'fulness',
  'lessnes',
  'lessness',
  'iveness',
  'ousness',
  'ically',
  'ations',
  'itions',
  'ments',
  'ances',
  'ences',
  'antly',
  'ently',
  'ively',
  'ously',
  'fully',
  'ingly',
  'ation',
  'ition',
  'ative',
  'itive',
  'atory',
  'itory',
  'arian',
  'alism',
  'alist',
  'ality',
  'ility',
  'ment',
  'ness',
  'ance',
  'ence',
  'ancy',
  'ency',
  'able',
  'ible',
  'ical',
  'ious',
  'eous',
  'less',
  'ship',
  'hood',
  'ward',
  'wise',
  'like',
  'sion',
  'tion',
  'ion',
  'tory',
  'sory',
  'ants',
  'ents',
  'ings',
  'ers',
  'ors',
  'ees',
  'ies',
  'ant',
  'ent',
  'ing',
  'ive',
  'ous',
  'ful',
  'ize',
  'ise',
  'ify',
  'ate',
  'ism',
  'ist',
  'ity',
  'ary',
  'ory',
  'ery',
  'age',
  'ure',
  'dom',
  'ish',
  'est',
  'al',
  'ic',
  'ly',
  'ed',
  'er',
  'or',
  'ee',
  'en',
  'es',
  'y',
  's',
];

// Ánh xạ biến âm gốc phổ biến trong tiếng Anh (ví dụ decide <-> decision, consume <-> consumption)
const STEM_EQUIVALENTS = [
  ['decid', 'decis'],
  ['divid', 'divis'],
  ['provid', 'provis'],
  ['explod', 'explos'],
  ['conclud', 'conclus'],
  ['includ', 'inclus'],
  ['exclud', 'exclus'],
  ['persuad', 'persuas'],
  ['invad', 'invas'],
  ['consum', 'consump'],
  ['assum', 'assump'],
  ['presum', 'presump'],
  ['resum', 'resump'],
  ['receiv', 'recep'],
  ['perceiv', 'percep'],
  ['conceiv', 'concep'],
  ['deceiv', 'decep'],
  ['describ', 'descrip'],
  ['prescrib', 'prescrip'],
  ['subscrib', 'subscrip'],
  ['explain', 'explan'],
  ['maintain', 'mainten'],
  ['contain', 'conten'],
  ['retain', 'reten'],
  ['apply', 'applic'],
  ['appli', 'applic'],
  ['multiply', 'multiplic'],
  ['destroy', 'destruct'],
  ['produc', 'product'],
  ['reduc', 'reduct'],
  ['introduc', 'introduct'],
  ['deduc', 'deduct'],
  ['solv', 'solut'],
  ['resolv', 'resolut'],
  ['evolv', 'evolut'],
  ['revolv', 'revolut'],
  ['involv', 'involut'],
  ['permit', 'permiss'],
  ['admit', 'admiss'],
  ['submit', 'submiss'],
  ['transmit', 'transmiss'],
  ['omit', 'omiss'],
  ['succeed', 'success'],
  ['proceed', 'process'],
  ['exceed', 'excess'],
  ['analyz', 'analys'],
  ['analy', 'analys'],
  ['respond', 'respons'],
  ['defend', 'defens'],
  ['offend', 'offens'],
  ['extend', 'extens'],
  ['expand', 'expans'],
  ['suspend', 'suspens'],
  ['attend', 'attent'],
  ['intend', 'intent'],
  ['pretend', 'pretens'],
  ['satisfy', 'satisfact'],
  ['satisfi', 'satisfact'],
  ['identify', 'identific'],
  ['identifi', 'identific'],
  ['classify', 'classific'],
  ['classifi', 'classific'],
  ['qualify', 'qualific'],
  ['qualifi', 'qualific'],
  ['modify', 'modific'],
  ['modifi', 'modific'],
  ['verify', 'verific'],
  ['verifi', 'verific'],
  ['notify', 'notific'],
  ['notifi', 'notific'],
  ['signify', 'signific'],
  ['signifi', 'signific'],
  ['vary', 'vari'],
  ['rely', 'reli'],
  ['comply', 'compli'],
  ['occupy', 'occup'],
  ['econom', 'econom'],
  ['compete', 'competit'],
  ['compet', 'competit'],
  ['repeat', 'repetit'],
  ['define', 'definit'],
  ['defin', 'definit'],
  ['imagine', 'imaginat'],
  ['imagin', 'imaginat'],
  ['produce', 'product'],
  ['reduce', 'reduct'],
  ['recogniz', 'recognit'],
  ['recognis', 'recognit'],
  ['pronounc', 'pronunci'],
  ['announc', 'annunci'],
];

const CANONICAL_STEM_MAP = new Map();
STEM_EQUIVALENTS.forEach(([a, b]) => {
  CANONICAL_STEM_MAP.set(b, a);
});

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const LEADING_MARKERS = /^(?:a|an|the|to)\s+/i;

/**
 * Lược bỏ mạo từ (a, an, the) hoặc giới từ nguyên mẫu (to) ở đầu để lấy từ chính.
 * Ví dụ: "a painting" -> "painting", "an accountant" -> "accountant", "to paint" -> "paint"
 */
export function normalizeCoreWord(word) {
  if (!word || typeof word !== 'string') return '';
  return word.trim().replace(LEADING_MARKERS, '').trim();
}

/**
 * Kiểm tra từ có hợp lệ để phân tích Word Family không (chỉ xử lý từ đơn tiếng Anh >= 4 ký tự, hỗ trợ kèm a/an/the/to)
 */
export function isEligibleSingleWord(word, pos = '') {
  if (!word || typeof word !== 'string') return false;
  const posLower = (pos || '').toLowerCase();
  if (PHRASE_POS_SET.has(posLower)) return false;

  const core = normalizeCoreWord(word);
  if (!core || core.includes(' ')) return false;

  const cleaned = core.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (cleaned.length < 4) return false;
  return /^[a-z]+(-[a-z]+)?$/.test(cleaned);
}

/**
 * Chuẩn hóa 1 ứng viên gốc từ (khử phụ âm lặp, đổi i->y, bỏ e câm cuối, quy về gốc đồng nhất)
 */
function normalizeStemCandidate(raw) {
  let s = raw.toLowerCase().trim();
  if (s.length < 4) return [];

  const results = new Set();
  const pushWithCanonical = (val) => {
    if (!val || val.length < 4) return;
    results.add(val);
    if (CANONICAL_STEM_MAP.has(val)) {
      results.add(CANONICAL_STEM_MAP.get(val));
    }
  };

  pushWithCanonical(s);

  // Bỏ 'e' câm cuối (create -> creat, manage -> manag) để khớp creation / management
  if (s.endsWith('e') && s.length >= 5) {
    pushWithCanonical(s.slice(0, -1));
  }

  // Đổi 'i' cuối về 'y' (happi -> happy, reli -> rely)
  if (s.endsWith('i') && s.length >= 4) {
    pushWithCanonical(`${s.slice(0, -1)}y`);
    pushWithCanonical(s.slice(0, -1));
  }

  // Đổi 'y' cuối về không có y (happy -> happ) để khớp happiness
  if (s.endsWith('y') && s.length >= 5) {
    pushWithCanonical(s.slice(0, -1));
  }

  // Khử phụ âm lặp ở cuối (plann -> plan, occurr -> occur, referr -> refer)
  if (
    s.length >= 5 &&
    s[s.length - 1] === s[s.length - 2] &&
    !VOWELS.has(s[s.length - 1]) &&
    !['s', 'l', 'f', 'z'].includes(s[s.length - 1])
  ) {
    pushWithCanonical(s.slice(0, -1));
  }

  // Trường hợp kết thúc bằng 'c' từ '-ical' / '-ic' (economic -> econom)
  if (s.endsWith('ic') && s.length >= 6) {
    pushWithCanonical(s.slice(0, -2));
  }

  return Array.from(results);
}

/**
 * Bóc hậu tố 1 bước, trả về danh sách các gốc còn lại hợp lệ (>= 4 ký tự)
 */
function stripOneSuffixLayer(word) {
  const candidates = [];
  for (const suffix of SUFFIXES) {
    if (word.endsWith(suffix)) {
      const rest = word.slice(0, word.length - suffix.length);
      if (rest.length >= 4) {
        candidates.push(rest);
      }
    }
  }
  return candidates;
}

/**
 * Trích xuất tập hợp gốc từ chuẩn hóa (normalized stems) cho 1 từ tiếng Anh.
 * Trả về Set<string> các gốc >= 4 ký tự.
 */
export function extractWordStems(word) {
  const stems = new Set();
  if (!word || typeof word !== 'string') return stems;

  const core = normalizeCoreWord(word);
  if (!core || core.includes(' ')) return stems;

  const clean = core.toLowerCase().replace(/[^a-z-]/g, '');
  if (clean.length < 4) return stems;

  // Bỏ dấu gạch nối nếu là từ có tiền tố gạch nối (e.g. co-operate, non-profit)
  const baseVariants = [clean];
  if (clean.includes('-')) {
    const parts = clean.split('-').filter(Boolean);
    if (parts.length === 2 && parts[1].length >= 4) {
      baseVariants.push(parts[1]);
    }
    baseVariants.push(clean.replace(/-/g, ''));
  }

  // Thêm biến thể đã bóc tiền tố (yêu cầu phần còn lại >= 5 ký tự để tránh khớp nhầm kiểu in-form / re-port)
  for (const variant of [...baseVariants]) {
    for (const prefix of PREFIXES) {
      if (variant.startsWith(prefix)) {
        const rest = variant.slice(prefix.length);
        if (rest.length >= 5) {
          baseVariants.push(rest);
        }
      }
    }
  }

  // Bóc hậu tố tối đa 2 tầng (vd: unaccountability -> unaccount -> account)
  const rawCandidates = new Set(baseVariants);
  for (const variant of baseVariants) {
    const layer1 = stripOneSuffixLayer(variant);
    for (const c1 of layer1) {
      rawCandidates.add(c1);
      const layer2 = stripOneSuffixLayer(c1);
      for (const c2 of layer2) {
        rawCandidates.add(c2);
      }
    }
  }

  rawCandidates.forEach((cand) => {
    normalizeStemCandidate(cand).forEach((norm) => {
      if (norm.length >= 4) stems.add(norm);
    });
  });

  return stems;
}

/**
 * Tìm gốc chung tốt nhất giữa 2 từ tiếng Anh (trả về string gốc chung hoặc null nếu không cùng họ)
 */
export function getSharedFamilyStem(wordA, wordB) {
  if (!wordA || !wordB) return null;
  const cleanA = normalizeCoreWord(wordA).toLowerCase();
  const cleanB = normalizeCoreWord(wordB).toLowerCase();
  if (!cleanA || !cleanB) return null;
  if (wordA.trim().toLowerCase() === wordB.trim().toLowerCase()) return null;

  const stemsA = extractWordStems(cleanA);
  const stemsB = extractWordStems(cleanB);
  if (stemsA.size === 0 || stemsB.size === 0) return null;

  let bestStem = null;
  for (const s of stemsA) {
    if (stemsB.has(s)) {
      if (!bestStem || s.length > bestStem.length) {
        bestStem = s;
      }
    }
  }
  return bestStem;
}

/**
 * Kiểm tra 2 từ tiếng Anh có cùng gia đình từ hay không
 */
export function areWordsInSameFamily(wordA, wordB) {
  return Boolean(getSharedFamilyStem(wordA, wordB));
}

/**
 * Tính tiền tố chung dài nhất giữa một mảng từ (làm cơ sở đề xuất rootWord đẹp)
 */
function longestCommonPrefix(words) {
  if (!words.length) return '';
  let prefix = words[0].toLowerCase();
  for (let i = 1; i < words.length; i += 1) {
    const w = words[i].toLowerCase();
    while (prefix && !w.startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
    }
    if (!prefix) break;
  }
  return prefix;
}

/**
 * Chọn tên từ đại diện (rootWord) tự nhiên nhất cho 1 nhóm từ cùng họ.
 * Ví dụ: ['accountant', 'accounting'] -> 'account'
 *        ['account', 'accountant', 'accounting'] -> 'account'
 *        ['create', 'creation', 'creative'] -> 'create'
 */
export function pickBestRootWord(words = [], sharedStem = '') {
  const cleaned = words
    .map((w) => normalizeCoreWord(w))
    .filter(Boolean);
  if (cleaned.length === 0) return sharedStem || '';

  const lowerList = cleaned.map((w) => w.toLowerCase());
  const shortestWord = [...cleaned].sort((a, b) => a.length - b.length)[0];

  // 1. Nếu có từ thật trong danh sách trùng khớp chính xác với sharedStem (hoặc sharedStem + 'e' / 'y')
  if (sharedStem) {
    const exactMatch = cleaned.find(
      (w) =>
        w.toLowerCase() === sharedStem ||
        w.toLowerCase() === `${sharedStem}e` ||
        w.toLowerCase() === `${sharedStem}y`
    );
    if (exactMatch) return exactMatch.toLowerCase();
  }

  // 2. Nếu có 1 từ là tiền tố của mọi từ khác (vd: employ -> employer, employee)
  const prefixOwner = cleaned.find((candidate) => {
    const cLow = candidate.toLowerCase();
    return cLow.length >= 4 && lowerList.every((other) => other.startsWith(cLow));
  });
  if (prefixOwner) return prefixOwner.toLowerCase();

  // 3. Nếu tiền tố chung dài nhất >= 5 ký tự và bằng đúng sharedStem (vd: accountant + accounting -> account)
  const lcp = longestCommonPrefix(lowerList);
  if (sharedStem && lcp.startsWith(sharedStem) && sharedStem.length >= 4) {
    // Khôi phục lại 'e' câm nếu là các gốc phổ biến kết thúc bằng phụ âm đặc trưng (creat -> create, manag -> manage...)
    if (cleaned.some((w) => w.toLowerCase().startsWith(`${sharedStem}e`))) {
      return `${sharedStem}e`;
    }
    return sharedStem;
  }

  if (sharedStem && sharedStem.length >= 4) {
    return sharedStem;
  }

  return shortestWord.toLowerCase();
}

/**
 * Tìm gợi ý Word Family ngay trong AddVocabModal khi người dùng nhập 1 từ mới (ví dụ: accounting)
 */
export function findWordFamilySuggestionsForWord({
  word,
  pos = '',
  vocabList = [],
  wordFamilies = [],
  excludeVocabId = null,
}) {
  if (!isEligibleSingleWord(word, pos)) {
    return {
      matchedFamilies: [],
      relatedUnassignedVocabs: [],
      suggestedRootWord: '',
      sharedStem: '',
    };
  }

  const cleanWord = word.trim().toLowerCase();

  // 1. Kiểm tra các Word Family ĐÃ CÓ trong hệ thống
  const matchedFamilies = [];
  const familyMemberIds = new Set();

  (wordFamilies || []).forEach((wf) => {
    if (!wf || !wf.rootWord) return;
    let bestStem = getSharedFamilyStem(cleanWord, wf.rootWord);
    let matchedVia = wf.rootWord;

    const members = wf.memberVocabs || [];
    members.forEach((m) => {
      if (m?.id) familyMemberIds.add(String(m.id));
    });

    if (!bestStem) {
      const memberWords = [
        ...members.map((m) => m.word),
        ...(wf.words || []),
      ].filter(Boolean);

      for (const mw of memberWords) {
        const stem = getSharedFamilyStem(cleanWord, mw);
        if (stem && (!bestStem || stem.length > bestStem.length)) {
          bestStem = stem;
          matchedVia = mw;
        }
      }
    }

    if (bestStem) {
      matchedFamilies.push({
        family: wf,
        sharedStem: bestStem,
        matchedVia,
        score: bestStem.length + (wf.rootWord.toLowerCase() === bestStem ? 3 : 0),
      });
    }
  });

  matchedFamilies.sort((a, b) => b.score - a.score);

  // 2. Tìm các từ ĐÃ CÓ TRONG KHO nhưng CHƯA CÓ Word Family có chung gốc với từ đang nhập
  const relatedUnassignedVocabs = [];
  let bestUnassignedStem = '';

  (vocabList || []).forEach((v) => {
    if (!v || !v.word) return;
    if (excludeVocabId && String(v.id) === String(excludeVocabId)) return;
    const vClean = v.word.trim().toLowerCase();
    if (vClean === cleanWord) return;
    if (!isEligibleSingleWord(v.word, v.pos)) return;

    // Bỏ qua từ đã gắn vào một Word Family khác
    const hasFamily =
      Boolean(v.wordFamilyId) ||
      Boolean(v.rootWord && v.rootWord.trim()) ||
      (v.id && familyMemberIds.has(String(v.id)));
    if (hasFamily) return;

    const stem = getSharedFamilyStem(cleanWord, vClean);
    if (stem) {
      relatedUnassignedVocabs.push({
        vocab: v,
        sharedStem: stem,
      });
      if (stem.length > bestUnassignedStem.length) {
        bestUnassignedStem = stem;
      }
    }
  });

  const suggestedRootWord =
    relatedUnassignedVocabs.length > 0
      ? pickBestRootWord(
          [word.trim(), ...relatedUnassignedVocabs.map((r) => r.vocab.word)],
          bestUnassignedStem
        )
      : '';

  return {
    matchedFamilies,
    relatedUnassignedVocabs,
    suggestedRootWord,
    sharedStem: bestUnassignedStem || matchedFamilies[0]?.sharedStem || '',
  };
}

/**
 * Quét toàn bộ kho từ vựng để tìm các nhóm từ cùng họ CHƯA được gom vào Word Family
 * Dùng cho banner gợi ý 1-chạm trên trang WordFamiliesPage.
 */
export function scanUnassignedWordFamilyClusters(vocabList = [], wordFamilies = []) {
  const familyMemberIds = new Set();
  (wordFamilies || []).forEach((wf) => {
    (wf?.memberVocabs || []).forEach((m) => {
      if (m?.id) familyMemberIds.add(String(m.id));
    });
  });

  // Lọc các từ đơn hợp lệ chưa thuộc Word Family nào
  const unassigned = (vocabList || []).filter((v) => {
    if (!v || !v.word) return false;
    if (!isEligibleSingleWord(v.word, v.pos)) return false;
    const hasFamily =
      Boolean(v.wordFamilyId) ||
      Boolean(v.rootWord && v.rootWord.trim()) ||
      (v.id && familyMemberIds.has(String(v.id)));
    return !hasFamily;
  });

  const suggestions = [];
  const consumedIds = new Set();

  // 1. Ưu tiên tìm các từ lẻ khớp với Word Family ĐÃ CÓ sẵn
  const attachByFamilyId = new Map();
  unassigned.forEach((v) => {
    let bestFamily = null;
    let bestStemLen = 0;

    (wordFamilies || []).forEach((wf) => {
      if (!wf || !wf.rootWord) return;
      let stem = getSharedFamilyStem(v.word, wf.rootWord);
      if (!stem) {
        const members = [...(wf.memberVocabs || []).map((m) => m.word), ...(wf.words || [])];
        for (const mw of members) {
          const s = getSharedFamilyStem(v.word, mw);
          if (s && (!stem || s.length > stem.length)) stem = s;
        }
      }
      if (stem && stem.length > bestStemLen) {
        bestStemLen = stem.length;
        bestFamily = wf;
      }
    });

    if (bestFamily) {
      const fKey = String(bestFamily.id || bestFamily.rootWord.toLowerCase());
      if (!attachByFamilyId.has(fKey)) {
        attachByFamilyId.set(fKey, {
          key: `attach-${fKey}`,
          type: 'attach',
          existingFamily: bestFamily,
          suggestedRootWord: bestFamily.rootWord,
          vocabs: [],
        });
      }
      attachByFamilyId.get(fKey).vocabs.push(v);
      consumedIds.add(String(v.id || v.word.toLowerCase()));
    }
  });

  attachByFamilyId.forEach((entry) => {
    if (entry.vocabs.length > 0) suggestions.push(entry);
  });

  // 2. Gom các từ lẻ còn lại thành từng cụm cùng họ (Union-Find theo sharedStem)
  const remaining = unassigned.filter(
    (v) => !consumedIds.has(String(v.id || v.word.toLowerCase()))
  );

  const visited = new Set();
  for (let i = 0; i < remaining.length; i += 1) {
    if (visited.has(i)) continue;
    const cluster = [remaining[i]];
    visited.add(i);
    let clusterStem = '';

    // Mở rộng cụm theo quan hệ cùng họ trực tiếp
    for (let j = i + 1; j < remaining.length; j += 1) {
      if (visited.has(j)) continue;
      for (const member of cluster) {
        const stem = getSharedFamilyStem(member.word, remaining[j].word);
        if (stem) {
          cluster.push(remaining[j]);
          visited.add(j);
          if (!clusterStem || stem.length > clusterStem.length) {
            clusterStem = stem;
          }
          break;
        }
      }
    }

    if (cluster.length >= 2) {
      const rootWord = pickBestRootWord(
        cluster.map((v) => v.word),
        clusterStem
      );
      suggestions.push({
        key: `new-${rootWord}-${cluster.map((v) => v.id || v.word).join('_')}`,
        type: 'create',
        existingFamily: null,
        suggestedRootWord: rootWord,
        vocabs: cluster,
      });
    }
  }

  return suggestions;
}
