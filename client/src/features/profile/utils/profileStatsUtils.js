/**
 * Shared real-data statistics calculator for ProfilePage,
 * CompetencyRadarChart, and CompetencyDetailModal.
 */

const normalizePos = (raw) => (raw || '').toString().trim().toLowerCase();

const hasPos = (vocab, targets) => {
  const mainPos = normalizePos(vocab?.pos || vocab?.forms?.[0]?.pos);
  if (targets.includes(mainPos)) return true;
  if (Array.isArray(vocab?.forms)) {
    return vocab.forms.some((f) => targets.includes(normalizePos(f?.pos)));
  }
  return false;
};

const isCollocationPos = (pos) =>
  pos === 'collocation' || pos === 'collocations' || pos === 'coll';

const isIdiomOrPhrasalPos = (pos) =>
  pos === 'idiom' ||
  pos === 'idioms' ||
  pos === 'phrasal_verb' ||
  pos === 'phrasal-verb' ||
  pos === 'phrasal verb' ||
  pos === 'phrv' ||
  pos === 'phv';

export const computeCompetencyDimensions = ({
  vocabList = [],
  readingLists = [],
  categories = [],
  wordFamilies = [],
}) => {
  const safeVocabs = Array.isArray(vocabList) ? vocabList : [];
  const safeLists = Array.isArray(readingLists) ? readingLists : [];
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeFamilies = Array.isArray(wordFamilies) ? wordFamilies : [];

  // 1. Danh từ (Nouns)
  const nounCount = safeVocabs.filter((v) => hasPos(v, ['n', 'noun'])).length;

  // 2. Động từ (Verbs)
  const verbCount = safeVocabs.filter((v) => hasPos(v, ['v', 'verb'])).length;

  // 3. Tính từ (Adjectives)
  const adjCount = safeVocabs.filter((v) => hasPos(v, ['adj', 'adjective'])).length;

  // 4. Trạng từ (Adverbs)
  const advCount = safeVocabs.filter((v) => hasPos(v, ['adv', 'adverb'])).length;

  // 5. Collocation (từ có POS collocation + các collocation khai báo trong forms, tránh đếm trùng)
  const collocationCount = safeVocabs.reduce((acc, v) => {
    const mainPos = normalizePos(v?.pos || v?.forms?.[0]?.pos);
    const isDirect = isCollocationPos(mainPos);
    const collocationForms = (v?.forms || []).filter((f) => {
      const fPos = normalizePos(f?.pos);
      if (isIdiomOrPhrasalPos(fPos) || f?.type === 'phrasal_verb') return false;
      return Boolean((f?.collocation && f.collocation.trim()) || isCollocationPos(fPos));
    }).length;
    return acc + (isDirect ? Math.max(1, collocationForms) : collocationForms);
  }, 0);

  // 6. Idioms & Phrasal Verbs (tránh đếm trùng khi vocab có POS trực tiếp là idiom/phrasal_verb)
  const idiomCount = safeVocabs.reduce((acc, v) => {
    const mainPos = normalizePos(v?.pos || v?.forms?.[0]?.pos);
    const isDirect = isIdiomOrPhrasalPos(mainPos);
    const matchingForms = (v?.forms || []).filter((f) => {
      const fPos = normalizePos(f?.pos);
      return (
        f?.type === 'phrasal_verb' ||
        isIdiomOrPhrasalPos(fPos) ||
        Boolean(f?.phrase && f.phrase.trim())
      );
    }).length;
    if (isDirect) {
      return acc + Math.max(1, matchingForms);
    }
    return acc + matchingForms;
  }, 0);

  // 7. Word Family (Gia đình từ)
  const wordFamilyCount = (() => {
    if (safeFamilies.length > 0) return safeFamilies.length;
    const roots = new Set();
    safeVocabs.forEach((v) => {
      if (v?.wordFamilyId) roots.add(String(v.wordFamilyId));
      else if (v?.rootWord && v.rootWord.trim()) roots.add(v.rootWord.trim().toLowerCase());
    });
    return roots.size;
  })();

  // 8. List vocabulary (Danh sách bài đọc / từ vựng)
  const listCount = safeLists.length;

  // 9. Topic (Chủ đề từ vựng)
  const topicCount = safeCategories.length;

  const rawDimensions = [
    {
      id: 'noun',
      name: 'Danh từ',
      en: 'Nouns (n)',
      unit: 'từ',
      count: nounCount,
      target: 60,
      comment: 'Danh từ là nòng cốt cấu trúc câu. Hãy tiếp tục tích lũy theo các chủ đề chuyên sâu.',
      recommendation: 'Ghi chú thêm tính đếm được (C/U) và các collocation đi kèm danh từ.',
    },
    {
      id: 'verb',
      name: 'Động từ',
      en: 'Verbs (v)',
      unit: 'từ',
      count: verbCount,
      target: 45,
      comment: 'Động từ mang hành động và ý niệm chính trong câu.',
      recommendation: 'Kết hợp ghi nhớ động từ cùng các cấu trúc Pattern (V + prep / V + to V).',
    },
    {
      id: 'adj',
      name: 'Tính từ',
      en: 'Adjectives (adj)',
      unit: 'từ',
      count: adjCount,
      target: 35,
      comment: 'Tính từ tăng độ phong phú và sắc thái biểu cảm khi miêu tả.',
      recommendation: 'Lưu thêm từ đồng nghĩa (Synonyms) để paraphrase linh hoạt hơn.',
    },
    {
      id: 'adv',
      name: 'Trạng từ',
      en: 'Adverbs (adv)',
      unit: 'từ',
      count: advCount,
      target: 20,
      comment: 'Trạng từ bổ nghĩa sắc thái tinh tế cho động từ và tính từ học thuật.',
      recommendation: 'Chú ý các trạng từ nối và trạng từ chỉ mức độ hay gặp trong bài đọc.',
    },
    {
      id: 'collocation',
      name: 'Collocation',
      en: 'Collocations',
      unit: 'cụm',
      count: collocationCount,
      target: 40,
      comment: 'Cụm từ đi liền tự nhiên giúp tránh lỗi dịch từng từ (word-by-word).',
      recommendation: 'Bổ sung phần Collocation trong mỗi thẻ từ vựng mới khi đọc bài.',
    },
    {
      id: 'idiom',
      name: 'Idioms & Phrasal',
      en: 'Idioms & Phrasal Verbs',
      unit: 'cụm',
      count: idiomCount,
      target: 20,
      comment: 'Thành ngữ và cụm động từ giúp diễn đạt tự nhiên hơn trong giao tiếp.',
      recommendation: 'Ghi lại ngữ cảnh sử dụng cụ thể và câu ví dụ cho từng cụm động từ.',
    },
    {
      id: 'word_family',
      name: 'Word Family',
      en: 'Word Families',
      unit: 'nhóm',
      count: wordFamilyCount,
      target: 25,
      comment: 'Gia đình từ giúp nhân rộng vốn từ nhanh chóng theo gốc từ và hậu tố.',
      recommendation: 'Liên kết các từ cùng gốc (n/v/adj/adv) vào mục Word Families.',
    },
    {
      id: 'list',
      name: 'List vocabulary',
      en: 'Reading Lists',
      unit: 'danh sách',
      count: listCount,
      target: 12,
      comment: 'Các danh sách bài đọc giúp gắn từ vựng với ngữ cảnh thực tế.',
      recommendation: 'Tạo danh sách mới theo từng tuần hoặc bài đọc để ôn tập có hệ thống.',
    },
    {
      id: 'topic',
      name: 'Topic',
      en: 'Topics / Categories',
      unit: 'chủ đề',
      count: topicCount,
      target: 12,
      comment: 'Phân loại từ vựng theo chủ đề: Môi trường, Kinh tế, Công nghệ...',
      recommendation: 'Gắn thẻ Topic cho các từ đã lưu để dễ lọc khi ôn theo chủ đề.',
    },
  ];

  return rawDimensions.map((dim) => {
    const progress = dim.target > 0 ? Math.min(100, Math.round((dim.count / dim.target) * 100)) : 0;
    let status = 'Chưa bắt đầu';
    let statusColor = 'text-slate-600 bg-slate-100 border-slate-200';
    if (progress >= 80) {
      status = 'Xuất sắc';
      statusColor = 'text-emerald-700 bg-emerald-50 border-emerald-200';
    } else if (progress >= 50) {
      status = 'Rất tốt';
      statusColor = 'text-blue-700 bg-blue-50 border-blue-200';
    } else if (progress >= 20) {
      status = 'Đang phát triển';
      statusColor = 'text-amber-700 bg-amber-50 border-amber-200';
    } else if (dim.count > 0) {
      status = 'Mới bắt đầu';
      statusColor = 'text-rose-700 bg-rose-50 border-rose-200';
    }

    return {
      ...dim,
      progress,
      status,
      statusColor,
    };
  });
};

/**
 * Tính thang đo 5 vạch đẹp mắt dựa trên giá trị lớn nhất thực tế của 9 trục.
 * Ví dụ:
 * - maxCount = 0 -> [10, 20, 30, 40, 50]
 * - maxCount = 2 -> [1, 2, 3, 4, 5]
 * - maxCount = 8 -> [2, 4, 6, 8, 10]
 * - maxCount = 42 -> [10, 20, 30, 40, 50]
 * - maxCount = 210 -> [50, 100, 150, 200, 250]
 */
export const computeNiceRadarScale = (maxCount) => {
  if (!maxCount || maxCount <= 0) {
    return {
      maxScale: 50,
      levels: [10, 20, 30, 40, 50],
    };
  }

  const rawStep = maxCount / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const niceMultipliers = [1, 2, 2.5, 5, 10];

  let step = magnitude;
  for (const mult of niceMultipliers) {
    const candidate = mult * magnitude;
    if (candidate >= rawStep) {
      step = candidate;
      break;
    }
  }

  // Làm tròn bước để tránh số thập phân khi maxCount nhỏ (vd 2.5 -> 5 hoặc giữ số nguyên)
  if (step < 1) {
    step = 1;
  } else if (!Number.isInteger(step)) {
    step = Math.ceil(step);
  }

  const levels = [1, 2, 3, 4, 5].map((n) => n * step);
  return {
    maxScale: step * 5,
    levels,
  };
};
