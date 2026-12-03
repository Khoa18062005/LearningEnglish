import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import NotificationModal from '../../../components/NotificationModal';
import { resolveVocabRelations } from '../../../utils/vocabRelations';
import { toDisplayImageUrl } from '../../../utils/imageUrl';
import { getVocabNoteListIds } from '../../../utils/vocabLists';
import { fetchPhoneticAndAudio } from '../../../utils/phoneticUtils';
import { speakVocabVoice, preloadVoice, getCanonicalVoiceUrl } from '../../../utils/voiceEngine';
import { commitActiveInputThen } from '../../../utils/submitShortcut';
import { findWordFamilySuggestionsForWord } from '../../../utils/wordFamilyMatcher';
import {
  PHRASAL_PARTICLES,
  getSameRootPhrasalVerbs,
  normalizePhrasalKey,
  splitPhrasalVerbDisplay,
} from '../../../utils/phrasalVerbGrouper';

// Danh sách ví dụ / ghi chú của một nét nghĩa (exampleList / noteList), tương thích dữ liệu cũ chỉ có example / note.
// Luôn trả về ít nhất một phần tử để giao diện có một ô nhập.
const getTextList = (item, listKey, singleKey) => {
  if (!item || typeof item !== 'object') return [''];
  const list = Array.isArray(item[listKey]) ? item[listKey].filter((t) => typeof t === 'string') : [];
  if (list.length > 0) return list;
  const single = typeof item[singleKey] === 'string' ? item[singleKey] : '';
  return [single];
};

const cleanTextList = (list) =>
  Array.from(new Set((list || []).map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean)));

// Đoán từ loại cho thẻ tự tạo từ Từ đồng nghĩa / Nghĩa tương đương, dựa trên từ gốc
const guessRelatedPos = (relatedWord, sourcePos) => {
  const tokens = (relatedWord || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const isVerbLike = sourcePos === 'v' || sourcePos === 'phrasal_verb';
  if (tokens.length <= 1) {
    if (sourcePos === 'phrasal_verb') return 'v';
    if (sourcePos === 'idiom' || sourcePos === 'collocation') return 'n';
    return sourcePos || 'v';
  }
  if (isVerbLike && tokens.slice(1).some((t) => PHRASAL_PARTICLES.has(t))) return 'phrasal_verb';
  if (sourcePos === 'idiom') return 'idiom';
  return 'collocation';
};

const POS_OPTIONS = [
  {
    id: 'v',
    label: 'Verb (Động từ)',
    shortLabel: 'Verb',
    desc: 'Pattern & Collocation',
    colorActive: 'bg-white text-crimson-primary shadow-xs ring-2 ring-crimson-primary/25 border-crimson-primary/50 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-crimson-primary border-slate-200/90 hover:border-red-200 font-semibold',
    badgeColor: 'bg-pos-verb-bg text-pos-verb-text border-red-200',
    dotColor: 'bg-crimson-primary',
  },
  {
    id: 'n',
    label: 'Noun (Danh từ)',
    shortLabel: 'Noun',
    desc: 'Tính đếm & Collocation',
    colorActive: 'bg-white text-blue-600 shadow-xs ring-2 ring-blue-500/25 border-blue-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-blue-600 border-slate-200/90 hover:border-blue-200 font-semibold',
    badgeColor: 'bg-pos-noun-bg text-pos-noun-text border-blue-200',
    dotColor: 'bg-blue-600',
  },
  {
    id: 'adj',
    label: 'Adj (Tính từ)',
    shortLabel: 'Adjective',
    desc: 'Pattern & Collocation',
    colorActive: 'bg-white text-emerald-600 shadow-xs ring-2 ring-emerald-500/25 border-emerald-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-emerald-600 border-slate-200/90 hover:border-emerald-200 font-semibold',
    badgeColor: 'bg-pos-adj-bg text-pos-adj-text border-emerald-200',
    dotColor: 'bg-emerald-600',
  },
  {
    id: 'adv',
    label: 'Adv (Trạng từ)',
    shortLabel: 'Adverb',
    desc: 'Pattern & Collocation',
    colorActive: 'bg-white text-purple-600 shadow-xs ring-2 ring-purple-500/25 border-purple-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-purple-600 border-slate-200/90 hover:border-purple-200 font-semibold',
    badgeColor: 'bg-pos-adv-bg text-pos-adv-text border-purple-200',
    dotColor: 'bg-purple-600',
  },
  {
    id: 'phrasal_verb',
    label: 'Phrasal Verb (Cụm động từ)',
    shortLabel: 'Phrasal Verb',
    desc: 'Từ đồng nghĩa & Nhóm từ',
    colorActive: 'bg-white text-teal-700 shadow-xs ring-2 ring-teal-500/25 border-teal-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-teal-700 border-slate-200/90 hover:border-teal-200 font-semibold',
    badgeColor: 'bg-teal-50 text-teal-800 border-teal-300',
    dotColor: 'bg-teal-600',
  },
  {
    id: 'idiom',
    label: 'Idioms (Thành ngữ / Cụm từ)',
    shortLabel: 'Idioms',
    desc: 'Không cần pattern/collocation',
    colorActive: 'bg-white text-amber-700 shadow-xs ring-2 ring-amber-500/25 border-amber-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-amber-700 border-slate-200/90 hover:border-amber-200 font-semibold',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    dotColor: 'bg-amber-600',
  },
  {
    id: 'collocation',
    label: 'Collocation (Cụm từ phối hợp)',
    shortLabel: 'Collocation',
    desc: 'Dạng kết hợp & Từ khóa',
    colorActive: 'bg-white text-indigo-700 shadow-xs ring-2 ring-indigo-500/25 border-indigo-400 font-bold',
    colorInactive: 'bg-slate-50/70 hover:bg-white text-indigo-700 border-slate-200/90 hover:border-indigo-200 font-semibold',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-300',
    dotColor: 'bg-indigo-600',
  },
];

const PREPOSITIONS = new Set([
  'from', 'to', 'in', 'on', 'at', 'with', 'by', 'for', 'about', 'into',
  'through', 'over', 'after', 'against', 'between', 'out', 'off', 'up', 'down', 'upon', 'toward', 'towards'
]);
const STOP_ARTICLES = new Set(['a', 'an', 'the']);

const normalizeCollocationPhrase = (raw) =>
  (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');

// Trích xuất thông tin gọn của một thẻ Collocation độc lập trong kho
const extractStandaloneCollocationMeta = (rc) => {
  const firstForm = rc.forms?.[0] || {};
  let mdFirst = null;
  if (Array.isArray(rc.meaningDetails) && rc.meaningDetails.length > 0) {
    mdFirst = rc.meaningDetails[0];
  } else if (rc.meaningDetailsJson) {
    try {
      const parsed = JSON.parse(rc.meaningDetailsJson);
      if (Array.isArray(parsed) && parsed.length > 0) mdFirst = parsed[0];
    } catch {}
  }

  const meaning =
    rc.meaning ||
    (Array.isArray(rc.meanings)
      ? typeof rc.meanings[0] === 'string'
        ? rc.meanings[0]
        : rc.meanings[0]?.text
      : '') ||
    mdFirst?.text ||
    mdFirst?.meaning ||
    firstForm.meaning ||
    '';
  const example =
    firstForm.example ||
    mdFirst?.exampleList?.[0] ||
    mdFirst?.example ||
    rc.example ||
    '';
  const note =
    firstForm.note ||
    mdFirst?.noteList?.[0] ||
    mdFirst?.note ||
    rc.note ||
    '';

  return {
    raw: rc,
    id: rc.id || rc.word,
    phrase: (rc.word || '').trim(),
    meaning,
    example,
    note,
  };
};

// Quét kho vocabList tìm các thẻ Collocation độc lập liên kết với từ gốc targetWord
const findLinkedStandaloneCollocations = (targetWord, allVocabs = []) => {
  const cleanWord = (targetWord || '').trim().toLowerCase();
  if (!cleanWord) return [];

  return (allVocabs || [])
    .filter((v) => {
      if (!v) return false;
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      if (vPos !== 'collocation' && vPos !== 'collocations') return false;

      const f = v.forms?.[0] || {};
      const fAnchor = (v.anchorWord || f.anchorWord || '').trim().toLowerCase();
      const fKeywordList = (f.keywords || f.collocation || '')
        .toLowerCase()
        .split(/[,;\n]/)
        .map((k) => k.trim())
        .filter(Boolean);
      const tokensInWord = (v.word || '')
        .toLowerCase()
        .replace(/[^a-zA-Z\s'-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

      return (
        fAnchor === cleanWord ||
        fKeywordList.includes(cleanWord) ||
        tokensInWord.includes(cleanWord)
      );
    })
    .map(extractStandaloneCollocationMeta);
};

export default function AddVocabModal({
  isOpen,
  initialVocab = null,
  onClose,
  onSave,
  readingLists = [],
  categories = [],
  vocabList = [],
  wordFamilies = [],
  defaultCategory = null,
  defaultReadingList = null,
  onOpenAddReadingListModal,
  onOpenAddCategoryModal,
  onViewExistingVocab,
  onPreviewVocab,
  onEditLinkedVocab,
  onMergeCollocation,
  onLinkExisting,
}) {
  // SECTION 1: Core Word & Metadata
  const [modalAlert, setModalAlert] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'warning',
  });
  const [word, setWord] = useState('');
  const [meanings, setMeanings] = useState([
    {
      id: 1,
      text: '',
      example: '',
      note: '',
      synonyms: '',
      closeMeanings: '',
      showSynonyms: false,
      showCloseMeanings: false,
    },
  ]);
  // Primary meaning (first item) for backward compatibility
  const meaning = typeof meanings[0] === 'string' ? meanings[0] : (meanings[0]?.text || '');

  const handleAddMeaning = () => {
    setMeanings((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        text: '',
        example: '',
        note: '',
        synonyms: '',
        closeMeanings: '',
        showSynonyms: false,
        showCloseMeanings: false,
      },
    ]);
  };

  const handleUpdateMeaning = (idx, val) => {
    setMeanings((prev) => {
      const copy = [...prev];
      if (typeof copy[idx] === 'string') {
        copy[idx] = {
          id: Date.now() + idx,
          text: val,
          example: '',
          note: '',
          synonyms: '',
          closeMeanings: '',
          showSynonyms: false,
          showCloseMeanings: false,
        };
      } else {
        copy[idx] = { ...copy[idx], text: val };
      }
      return copy;
    });
  };


  // Thêm / sửa / xóa một ví dụ hoặc ghi chú trong danh sách của nét nghĩa
  const updateMeaningTextList = (idx, listKey, singleKey, updater) => {
    setMeanings((prev) => {
      const copy = [...prev];
      const current =
        typeof copy[idx] === 'string'
          ? {
              id: Date.now() + idx,
              text: copy[idx],
              example: '',
              note: '',
              synonyms: '',
              closeMeanings: '',
              showSynonyms: false,
              showCloseMeanings: false,
            }
          : { ...copy[idx] };
      const list = updater([...getTextList(current, listKey, singleKey)]);
      current[listKey] = list.length > 0 ? list : [''];
      current[singleKey] = current[listKey].find((t) => t.trim()) || '';
      copy[idx] = current;
      return copy;
    });
  };


  const handleRemoveMeaning = (idx) => {
    setActiveSynonymDropdownIdx(null);
    setActiveWordAutocomplete({ idx: null, field: null, query: '' });
    setMeanings((prev) => {
      if (prev.length <= 1) {
        return prev;
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const [activeSynonymDropdownIdx, setActiveSynonymDropdownIdx] = useState(null);

  const handleToggleSynonymDropdown = (idx, e) => {
    e?.stopPropagation();
    setActiveSynonymDropdownIdx((prev) => (prev === idx ? null : idx));
  };

  const handleSelectSynonymType = (idx, type) => {
    setMeanings((prev) => {
      const copy = [...prev];
      const current = typeof copy[idx] === 'string'
        ? { id: Date.now() + idx, text: copy[idx], example: '', note: '', synonyms: '', closeMeanings: '', showSynonyms: false, showCloseMeanings: false }
        : { ...copy[idx] };

      if (type === 'close_meaning') {
        current.showCloseMeanings = true;
      } else if (type === 'synonym') {
        current.showSynonyms = true;
      }
      copy[idx] = current;
      return copy;
    });
    setActiveSynonymDropdownIdx(null);
  };

  const handleUpdateMeaningField = (idx, field, val) => {
    setMeanings((prev) => {
      const copy = [...prev];
      const current = typeof copy[idx] === 'string'
        ? { id: Date.now() + idx, text: copy[idx], synonyms: '', closeMeanings: '', showSynonyms: false, showCloseMeanings: false }
        : { ...copy[idx] };
      current[field] = val;
      copy[idx] = current;
      return copy;
    });
  };

  const handleRemoveMeaningField = (idx, type) => {
    setMeanings((prev) => {
      const copy = [...prev];
      const current = typeof copy[idx] === 'string'
        ? { id: Date.now() + idx, text: copy[idx], synonyms: '', closeMeanings: '', showSynonyms: false, showCloseMeanings: false }
        : { ...copy[idx] };

      if (type === 'close_meaning') {
        current.showCloseMeanings = false;
        current.closeMeanings = '';
      } else if (type === 'synonym') {
        current.showSynonyms = false;
        current.synonyms = '';
      }
      copy[idx] = current;
      return copy;
    });
  };

  // Autocomplete dropdown cho Nghĩa tương đương & Từ đồng nghĩa
  const [activeWordAutocomplete, setActiveWordAutocomplete] = useState({
    idx: null,
    field: null, // 'closeMeanings' | 'synonyms'
    query: '',
  });

  // State lưu giá trị đang gõ tạm thời trong ô nhập tag
  const [tagInputValues, setTagInputValues] = useState({});

  const getWordSuggestions = useCallback(
    (query) => {
      if (!query || query.trim().length === 0) return [];
      const q = query.trim().toLowerCase();
      const currentWordLower = (word || '').trim().toLowerCase();

      return (vocabList || [])
        .filter((v) => {
          const vWord = (v.word || '').trim().toLowerCase();
          if (!vWord || vWord === currentWordLower) return false;
          return vWord.startsWith(q) || vWord.includes(q);
        })
        .sort((a, b) => {
          const aWord = (a.word || '').toLowerCase();
          const bWord = (b.word || '').toLowerCase();
          const aStarts = aWord.startsWith(q);
          const bStarts = bWord.startsWith(q);
          if (aStarts && !bStarts) return -1;
          if (!aStarts && bStarts) return 1;
          return aWord.localeCompare(bWord);
        })
        .slice(0, 8);
    },
    [vocabList, word]
  );

  const handleAddTag = (idx, field, rawWord) => {
    const wordToAdd = (rawWord || '').trim();
    if (!wordToAdd) return;
    setMeanings((prev) => {
      const copy = [...prev];
      const current =
        typeof copy[idx] === 'string'
          ? {
              id: Date.now() + idx,
              text: copy[idx],
              synonyms: '',
              closeMeanings: '',
              showSynonyms: false,
              showCloseMeanings: false,
            }
          : { ...copy[idx] };
      const currentVal = current[field] || '';
      const parts = currentVal
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (!parts.some((p) => p.toLowerCase() === wordToAdd.toLowerCase())) {
        parts.push(wordToAdd);
      }
      current[field] = parts.join(', ');
      copy[idx] = current;
      return copy;
    });
    setTagInputValues((prev) => ({ ...prev, [`${idx}-${field}`]: '' }));
    setActiveWordAutocomplete({ idx: null, field: null, query: '' });
  };

  const handleRemoveTag = (idx, field, wordToRemove) => {
    setMeanings((prev) => {
      const copy = [...prev];
      const current =
        typeof copy[idx] === 'string'
          ? {
              id: Date.now() + idx,
              text: copy[idx],
              synonyms: '',
              closeMeanings: '',
              showSynonyms: false,
              showCloseMeanings: false,
            }
          : { ...copy[idx] };
      const currentVal = current[field] || '';
      const parts = currentVal
        .split(',')
        .map((p) => p.trim())
        .filter((p) => p.toLowerCase() !== wordToRemove.toLowerCase());
      current[field] = parts.join(', ');
      copy[idx] = current;
      return copy;
    });
  };

  const handleSelectWordSuggestion = (idx, field, selectedWord) => {
    handleAddTag(idx, field, selectedWord);
  };

  // Gộp chữ đang gõ dở (chưa nhấn Enter) trong ô Từ đồng nghĩa / Nghĩa tương đương
  // vào danh sách nghĩa, để không bị mất khi bấm lưu hoặc nhấn Ctrl + Enter
  const getMeaningsWithPendingTags = () =>
    meanings.map((m, idx) => {
      if (!m || typeof m !== 'object') return m;
      let next = m;
      ['synonyms', 'closeMeanings'].forEach((field) => {
        const pending = (tagInputValues[`${idx}-${field}`] || '')
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        if (pending.length === 0) return;
        const parts = (next[field] || '')
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        pending.forEach((w) => {
          if (!parts.some((p) => p.toLowerCase() === w.toLowerCase())) parts.push(w);
        });
        next = { ...next, [field]: parts.join(', ') };
      });
      return next;
    });

  const [pos, setPos] = useState('v');
  const hasPhonetic = pos !== 'idiom' && pos !== 'phrasal_verb' && pos !== 'collocation';
  const [phonetic, setPhonetic] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [isFetchingDict, setIsFetchingDict] = useState(false);

  const lastFetchedWordRef = useRef('');
  // Từ đang nhập và trạng thái mở modal mới nhất, để bỏ qua kết quả tra từ điển về muộn của từ khác
  const currentWordRef = useRef('');
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    currentWordRef.current = word;
    isOpenRef.current = isOpen;
  }, [word, isOpen]);

  // Auto-fetch phonetic IPA and human audio MP3 with multi-source fallback (hỗ trợ tách dấu cách cho cụm từ như "sewing machine")
  const fetchDictionaryData = async (wordToSearch) => {
    if (!hasPhonetic) return;
    const query = (wordToSearch || word).trim();
    if (!query) return;

    setIsFetchingDict(true);
    try {
      const { phonetic: foundPhonetic, audio: foundAudio } = await fetchPhoneticAndAudio(query);

      // Modal đã đóng hoặc người dùng đã đổi sang từ khác trong lúc chờ: bỏ kết quả này
      if (!isOpenRef.current || currentWordRef.current.trim().toLowerCase() !== query.toLowerCase()) {
        return;
      }

      if (foundPhonetic) {
        setPhonetic(foundPhonetic);
        lastFetchedWordRef.current = query.toLowerCase();
      }
      if (foundAudio) {
        setAudioUrl(foundAudio);
        preloadVoice(query);
      }
    } catch (err) {
      console.warn('Fetch dictionary error:', err);
    } finally {
      setIsFetchingDict(false);
    }
  };
  const [countability, setCountability] = useState('[C]');
  const [selectedWordFamilyId, setSelectedWordFamilyId] = useState(null);
  const [selectedRootWord, setSelectedRootWord] = useState('');
  const [wordFamilySearchInput, setWordFamilySearchInput] = useState('');
  const [isFamilyDropdownOpen, setIsFamilyDropdownOpen] = useState(false);
  const [hoveredFamily, setHoveredFamily] = useState(null);
  const [companionVocabsToGroup, setCompanionVocabsToGroup] = useState([]);
  const [excludedCompanionIds, setExcludedCompanionIds] = useState({});
  const [customSuggestedRoot, setCustomSuggestedRoot] = useState('');
  const [dismissedSuggestionKey, setDismissedSuggestionKey] = useState('');
  const familyDropdownRef = useRef(null);
  // Một từ thuộc được nhiều danh sách bài đọc; selectedReadingList = danh sách đầu tiên (tương thích dữ liệu cũ)
  const [selectedReadingLists, setSelectedReadingLists] = useState([]);
  const selectedReadingList = selectedReadingLists[0] || '';
  const toggleReadingList = (listId) => {
    const idStr = String(listId);
    setSelectedReadingLists((prev) => (prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]));
  };
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isReadingListDropdownOpen, setIsReadingListDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef(null);
  const readingListDropdownRef = useRef(null);

  // SECTION 2: Patterns & Collocations data
  const [synonyms, setSynonyms] = useState('');
  const [patterns, setPatterns] = useState([
    {
      id: 101,
      pattern: '',
      meaning: '',
      example: '',
      note: '',
    },
  ]);
  const [collocations, setCollocations] = useState([
    {
      id: 201,
      collocation: '',
      meaning: '',
      example: '',
      note: '',
    },
  ]);
  const [phrasalVerbs, setPhrasalVerbs] = useState([
    {
      id: 301,
      phrase: '',
      meaning: '',
      example: '',
      note: '',
    },
  ]);

  // Collocation states
  const [anchorWord, setAnchorWord] = useState('');
  const [collocationKeywords, setCollocationKeywords] = useState([]);
  const [customKeywordInput, setCustomKeywordInput] = useState('');
  const [collocationNote, setCollocationNote] = useState('');
  const [mergingTargetId, setMergingTargetId] = useState(null);

  // Bản đồ các thẻ Collocation độc lập theo cụm từ (chuẩn hóa khoảng trắng)
  const standaloneCollocationMap = useMemo(() => {
    const map = new Map();
    (vocabList || []).forEach((v) => {
      if (!v) return;
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      if (vPos !== 'collocation' && vPos !== 'collocations') return;
      const key = normalizeCollocationPhrase(v.word);
      if (key && !map.has(key)) {
        map.set(key, v);
      }
    });
    return map;
  }, [vocabList]);

  // Bản đồ toàn bộ các collocation nằm bên trong forms của các thẻ từ đơn khác (Noun/Verb/Adj/Adv)
  const embeddedCollocationMap = useMemo(() => {
    const map = new Map();
    (vocabList || []).forEach((v) => {
      if (!v) return;
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      if (vPos === 'collocation' || vPos === 'collocations') return;
      (v.forms || []).forEach((f) => {
        if (!f || f.type === 'phrasal_verb' || f.pos === 'phrasal_verb') return;
        const phrase = (f.collocation || '').trim();
        const key = normalizeCollocationPhrase(phrase);
        if (!key) return;
        if (!map.has(key)) map.set(key, []);
        const bucket = map.get(key);
        if (!bucket.some((entry) => String(entry.hostVocab.id) === String(v.id))) {
          bucket.push({ hostVocab: v, form: f, phrase });
        }
      });
    });
    return map;
  }, [vocabList]);

  // 1. Quét kho từ vựng hiện tại (vocabList) theo thời gian thực để tìm các từ và nhận diện từ loại (POS)
  const scannedVocabDetails = useMemo(() => {
    if (!word || pos !== 'collocation') return [];

    const rawTokens = word
      .toLowerCase()
      .replace(/[^a-zA-Z\s'-]/g, ' ')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 1);

    const results = [];
    const seen = new Set();

    rawTokens.forEach((token) => {
      if (seen.has(token)) return;
      seen.add(token);

      const isPrep = PREPOSITIONS.has(token);
      const isArticle = STOP_ARTICLES.has(token);

      // Thử khớp chính xác với từ trong kho
      let match = (vocabList || []).find(
        (v) => (v.word || '').trim().toLowerCase() === token
      );

      // Thử khớp biến thể nếu chưa tìm thấy (số nhiều, -ed, -ing)
      if (!match) {
        if (token.endsWith('ing') && token.length > 5) {
          const r1 = token.slice(0, -3);
          const r2 = r1 + 'e';
          match = (vocabList || []).find((v) => {
            const w = (v.word || '').trim().toLowerCase();
            return w === r1 || w === r2;
          });
        } else if (token.endsWith('ed') && token.length > 4) {
          const r1 = token.slice(0, -2);
          const r2 = token.slice(0, -1);
          match = (vocabList || []).find((v) => {
            const w = (v.word || '').trim().toLowerCase();
            return w === r1 || w === r2;
          });
        } else if (token.endsWith('s') && token.length > 3) {
          const r1 = token.slice(0, -1);
          const r2 = token.endsWith('es') ? token.slice(0, -2) : null;
          match = (vocabList || []).find((v) => {
            const w = (v.word || '').trim().toLowerCase();
            return w === r1 || (r2 && w === r2);
          });
        }
      }

      if (match) {
        const matchPos = (match.pos || match.forms?.[0]?.pos || 'v').toLowerCase();
        const posOption = POS_OPTIONS.find((p) => p.id === matchPos);
        results.push({
          token,
          matchedWord: match.word,
          vocabId: match.id,
          inStore: true,
          pos: matchPos,
          posLabel: posOption?.shortLabel || match.posLabel || (matchPos === 'v' ? 'Verb' : matchPos === 'n' ? 'Noun' : matchPos),
          badgeColor: posOption?.badgeColor || 'bg-slate-100 text-slate-700 border-slate-200',
          meaning: match.meaning || match.meanings?.[0] || '',
          isPreposition: isPrep,
        });
      } else if (!isPrep && !isArticle) {
        results.push({
          token,
          matchedWord: token,
          vocabId: null,
          inStore: false,
          pos: null,
          posLabel: null,
          badgeColor: '',
          meaning: '',
          isPreposition: false,
        });
      }
    });

    return results;
  }, [word, pos, vocabList]);

  // Các thẻ từ gốc có sẵn trong kho (Noun/Verb/Adj/Adv) có thể gom thẳng collocation này vào
  const mergeableRootTargets = useMemo(() => {
    if (pos !== 'collocation') return [];
    const seen = new Set();
    const targets = [];

    const tryAdd = (v) => {
      if (!v || !v.id) return;
      if (initialVocab?.id && String(v.id) === String(initialVocab.id)) return;
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      if (vPos === 'collocation' || vPos === 'collocations' || vPos === 'idiom' || vPos === 'idioms' || vPos === 'phrasal_verb') {
        return;
      }
      if (seen.has(String(v.id))) return;
      seen.add(String(v.id));
      targets.push(v);
    };

    scannedVocabDetails.forEach((item) => {
      if (item.inStore && item.vocabId) {
        const found = (vocabList || []).find((v) => String(v.id) === String(item.vocabId));
        if (found) tryAdd(found);
      }
    });

    (collocationKeywords || []).forEach((kw) => {
      const clean = (kw || '').trim().toLowerCase();
      if (!clean) return;
      const found = (vocabList || []).find((v) => (v.word || '').trim().toLowerCase() === clean);
      if (found) tryAdd(found);
    });

    return targets;
  }, [pos, scannedVocabDetails, collocationKeywords, vocabList, initialVocab?.id]);

  const handleMergeDirectlyIntoRoot = async (targetVocab) => {
    if (!onMergeCollocation || !targetVocab) return;
    const phraseClean = word.trim();
    if (!phraseClean) {
      setModalAlert({
        isOpen: true,
        title: 'Thiếu cụm Collocation',
        message: 'Vui lòng nhập cụm Collocation trước khi gom vào từ gốc.',
        type: 'warning',
      });
      return;
    }

    const validMeaningTexts = meanings
      .map((m) => (typeof m === 'string' ? m : m.text || '').trim())
      .filter(Boolean);
    const compiledMeaning = validMeaningTexts.join('; ');
    const firstEx = (meanings[0]?.exampleList?.[0] || meanings[0]?.example || '').trim();
    const firstNote = (collocationNote || meanings[0]?.noteList?.[0] || meanings[0]?.note || '').trim();

    setMergingTargetId(targetVocab.id);
    try {
      const ok = await onMergeCollocation(targetVocab, {
        ...(initialVocab?.id ? initialVocab : {}),
        id: initialVocab?.id || null,
        isNewDraft: !initialVocab?.id,
        word: phraseClean,
        meaning: compiledMeaning,
        example: firstEx,
        note: firstNote,
        noteListIds: selectedReadingLists,
        categories: selectedCategories || [],
      });
      if (ok && onClose) {
        onClose();
      }
    } finally {
      setMergingTargetId(null);
    }
  };

  const removedKeywordsRef = useRef(new Set());

  // Reset removed keywords when word is cleared
  useEffect(() => {
    if (!word) {
      removedKeywordsRef.current.clear();
    }
  }, [word]);

  // Tự động gán từ neo (Anchor) từ các từ đã tìm thấy trong kho
  useEffect(() => {
    if (pos !== 'collocation') return;
    const inStoreWords = scannedVocabDetails.filter((w) => w.inStore);
    if (inStoreWords.length === 0) return;

    if (!anchorWord || !inStoreWords.some((w) => w.matchedWord.toLowerCase() === anchorWord.toLowerCase())) {
      const best = inStoreWords.find((w) => w.pos === 'v') || inStoreWords[0];
      setAnchorWord(best.matchedWord);
    }
  }, [scannedVocabDetails, pos, anchorWord]);

  // Đồng bộ các từ đã phát hiện vào danh sách từ khóa liên kết (Target Words)
  useEffect(() => {
    if (pos !== 'collocation') return;
    const inStoreWords = scannedVocabDetails
      .filter((w) => w.inStore && !removedKeywordsRef.current.has(w.matchedWord.toLowerCase()))
      .map((w) => w.matchedWord);
    if (inStoreWords.length > 0) {
      setCollocationKeywords((prev) => {
        const combined = Array.from(new Set([...prev, ...inStoreWords]));
        return combined;
      });
    }
  }, [scannedVocabDetails, pos]);

  const handleAddKeyword = (kwToAdd) => {
    const clean = (kwToAdd || '').trim();
    if (!clean) return;
    removedKeywordsRef.current.delete(clean.toLowerCase());
    setCollocationKeywords((prev) => {
      if (prev.some((k) => k.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
    if (!anchorWord) {
      setAnchorWord(clean);
    }
  };

  const handleAddCustomKeyword = () => {
    const clean = customKeywordInput.trim();
    if (!clean) return;
    handleAddKeyword(clean);
    setCustomKeywordInput('');
  };

  const handleRemoveKeyword = (kwToRemove) => {
    removedKeywordsRef.current.add(kwToRemove.toLowerCase());
    setCollocationKeywords((prev) =>
      prev.filter((k) => k.toLowerCase() !== kwToRemove.toLowerCase())
    );
    if (anchorWord && anchorWord.toLowerCase() === kwToRemove.toLowerCase()) {
      setAnchorWord('');
    }
  };

  const getKeywordDetails = useCallback(
    (kw) => {
      if (!kw) return null;
      const kwLower = kw.trim().toLowerCase();
      const foundInScanned = scannedVocabDetails.find(
        (w) => w.token.toLowerCase() === kwLower || w.matchedWord.toLowerCase() === kwLower
      );
      if (foundInScanned && foundInScanned.inStore) {
        return foundInScanned;
      }
      const match = (vocabList || []).find(
        (v) => (v.word || '').trim().toLowerCase() === kwLower
      );
      if (match) {
        const matchPos = (match.pos || match.forms?.[0]?.pos || 'v').toLowerCase();
        const posOption = POS_OPTIONS.find((p) => p.id === matchPos);
        return {
          token: kw,
          matchedWord: match.word,
          inStore: true,
          pos: matchPos,
          posLabel: posOption?.shortLabel || match.posLabel || (matchPos === 'v' ? 'Verb' : matchPos === 'n' ? 'Noun' : matchPos),
          badgeColor: posOption?.badgeColor || 'bg-slate-100 text-slate-700 border-slate-200',
          meaning: match.meaning || match.meanings?.[0] || '',
        };
      }
      return null;
    },
    [scannedVocabDetails, vocabList]
  );

  // Populate form if editing, or reset if creating new
  useEffect(() => {
    if (!isOpen) return;

    if (initialVocab) {
      lastFetchedWordRef.current = (initialVocab.word || '').trim().toLowerCase();
      setWord(initialVocab.word || '');
      // Populate multiple meanings if available
      const rawFallbackSyn =
        initialVocab.synonyms ||
        initialVocab.synonym ||
        initialVocab.forms?.map((f) => f.synonym || f.synonyms).filter(Boolean).join(', ') ||
        initialVocab.domainForms?.flatMap((df) => df.senses || []).map((s) => s.synonyms || s.synonym).filter(Boolean).join(', ') ||
        '';
      const rawFallbackClose =
        initialVocab.closeMeanings ||
        initialVocab.nearSynonyms ||
        initialVocab.closeMeaningWords ||
        initialVocab.forms?.map((f) => f.closeMeanings || f.nearSynonyms).filter(Boolean).join(', ') ||
        initialVocab.domainForms?.flatMap((df) => df.senses || []).map((s) => s.closeMeanings).filter(Boolean).join(', ') ||
        '';

      // Giải quyết quan hệ bắc cầu tự động từ vocabList (lease ⇄ hire, hire ⇄ rent => lease ⇄ hire ⇄ rent)
      const transitiveRel = resolveVocabRelations(initialVocab, vocabList);
      const cleanWord = (initialVocab.word || '').trim().toLowerCase();

      const combinedSynList = Array.from(new Set([
        ...rawFallbackSyn.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean),
        ...(transitiveRel.synonyms || []),
      ])).filter((w) => w.toLowerCase() !== cleanWord);
      const fallbackSyn = combinedSynList.join(', ');

      const combinedCloseList = Array.from(new Set([
        ...rawFallbackClose.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean),
        ...(transitiveRel.closeMeanings || []),
      ])).filter((w) => w.toLowerCase() !== cleanWord);
      const fallbackClose = combinedCloseList.join(', ');

      let parsedMeaningDetails = initialVocab.meaningDetails;
      if (typeof parsedMeaningDetails === 'string') {
        try {
          parsedMeaningDetails = JSON.parse(parsedMeaningDetails);
        } catch {}
      }
      if (!parsedMeaningDetails && initialVocab.meaningDetailsJson) {
        try {
          parsedMeaningDetails = JSON.parse(initialVocab.meaningDetailsJson);
        } catch {}
      }

      if (Array.isArray(parsedMeaningDetails) && parsedMeaningDetails.length > 0) {
        setMeanings(
          parsedMeaningDetails.map((m, idx) => {
            const itemSynList = Array.from(new Set([
              ...(m.synonyms ? m.synonyms.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : []),
              ...(idx === 0 || parsedMeaningDetails.length === 1 ? (transitiveRel.synonyms || []) : []),
            ])).filter((w) => w.toLowerCase() !== cleanWord).join(', ');

            const itemCloseList = Array.from(new Set([
              ...(m.closeMeanings ? m.closeMeanings.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : []),
              ...(idx === 0 || parsedMeaningDetails.length === 1 ? (transitiveRel.closeMeanings || []) : []),
            ])).filter((w) => w.toLowerCase() !== cleanWord).join(', ');

            const finalSyn = itemSynList || (idx === 0 ? fallbackSyn : '');
            const finalClose = itemCloseList || (idx === 0 ? fallbackClose : '');

            const isPatternOrCollocationExample = (text) => {
              if (!text) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.example || '').trim().toLowerCase() === clean
              );
            };

            const isPatternOrCollocationNote = (text) => {
              if (!text) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.note || '').trim().toLowerCase() === clean
              );
            };

            const rawEx = (m.example || '').trim();
            const rawNt = (m.note || (typeof m.notes === 'string' ? m.notes : '') || '').trim();
            const cleanEx = isPatternOrCollocationExample(rawEx) ? '' : rawEx;
            const cleanNt = isPatternOrCollocationNote(rawNt) ? '' : rawNt;

            return {
              id: m.id || Date.now() + idx,
              text: m.text || m.meaning || '',
              example: cleanEx,
              note: cleanNt,
              exampleList: Array.isArray(m.exampleList) && m.exampleList.length > 0
                ? cleanTextList(m.exampleList).filter((t) => !isPatternOrCollocationExample(t))
                : [cleanEx],
              noteList: Array.isArray(m.noteList) && m.noteList.length > 0
                ? cleanTextList(m.noteList).filter((t) => !isPatternOrCollocationNote(t))
                : [cleanNt],
              synonyms: finalSyn,
              closeMeanings: finalClose,
              showSynonyms: !!finalSyn,
              showCloseMeanings: !!finalClose,
            };
          })
        );
      } else if (Array.isArray(initialVocab.meanings) && initialVocab.meanings.length > 0) {
        setMeanings(
          initialVocab.meanings.map((m, idx) => {
            const isPatternOrCollocationExample = (text) => {
              if (!text) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.example || '').trim().toLowerCase() === clean
              );
            };

            const isPatternOrCollocationNote = (text) => {
              if (!text) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.note || '').trim().toLowerCase() === clean
              );
            };

            const rawEx = typeof m === 'string' ? '' : (m.example || '').trim();
            const rawNt = typeof m === 'string' ? '' : (m.note || (typeof m.notes === 'string' ? m.notes : '') || '').trim();
            const cleanEx = isPatternOrCollocationExample(rawEx) ? '' : rawEx;
            const cleanNt = isPatternOrCollocationNote(rawNt) ? '' : rawNt;

            if (typeof m === 'string') {
              return {
                id: Date.now() + idx,
                text: m,
                example: '',
                note: '',
                synonyms: idx === 0 ? fallbackSyn : '',
                closeMeanings: idx === 0 ? fallbackClose : '',
                showSynonyms: idx === 0 && !!fallbackSyn,
                showCloseMeanings: idx === 0 && !!fallbackClose,
              };
            }
            return {
              id: m.id || Date.now() + idx,
              text: m.text || m.meaning || '',
              example: cleanEx,
              note: cleanNt,
              exampleList: Array.isArray(m.exampleList) && m.exampleList.length > 0
                ? cleanTextList(m.exampleList).filter((t) => !isPatternOrCollocationExample(t))
                : [cleanEx],
              noteList: Array.isArray(m.noteList) && m.noteList.length > 0
                ? cleanTextList(m.noteList).filter((t) => !isPatternOrCollocationNote(t))
                : [cleanNt],
              synonyms: m.synonyms || (idx === 0 ? fallbackSyn : ''),
              closeMeanings: m.closeMeanings || m.nearSynonyms || (idx === 0 ? fallbackClose : ''),
              showSynonyms: !!(m.synonyms || (idx === 0 && fallbackSyn)),
              showCloseMeanings: !!(m.closeMeanings || m.nearSynonyms || (idx === 0 && fallbackClose)),
            };
          })
        );
      } else if (initialVocab.meaning) {
        const parts = initialVocab.meaning.includes(';')
          ? initialVocab.meaning.split(';').map((s) => s.trim()).filter(Boolean)
          : [initialVocab.meaning.trim()];
        setMeanings(
          parts.length > 0
            ? parts.map((p, idx) => ({
                id: Date.now() + idx,
                text: p,
                example: '',
                note: '',
                synonyms: idx === 0 ? fallbackSyn : '',
                closeMeanings: idx === 0 ? fallbackClose : '',
                showSynonyms: idx === 0 && !!fallbackSyn,
                showCloseMeanings: idx === 0 && !!fallbackClose,
              }))
            : [
                {
                  id: Date.now(),
                  text: '',
                  example: '',
                  note: '',
                  synonyms: '',
                  closeMeanings: '',
                  showSynonyms: false,
                  showCloseMeanings: false,
                },
              ]
        );
      } else if (initialVocab.forms?.[0]?.meaning) {
        setMeanings([
          {
            id: Date.now(),
            text: initialVocab.forms[0].meaning.trim(),
            example: initialVocab.forms[0].example || initialVocab.example || '',
            note: initialVocab.forms[0].note || initialVocab.notes || '',
            synonyms: fallbackSyn,
            closeMeanings: fallbackClose,
            showSynonyms: !!fallbackSyn,
            showCloseMeanings: !!fallbackClose,
          },
        ]);
      } else {
        setMeanings([
          {
            id: Date.now(),
            text: '',
            example: '',
            note: '',
            synonyms: '',
            closeMeanings: '',
            showSynonyms: false,
            showCloseMeanings: false,
          },
        ]);
      }
      const currentPos = initialVocab.pos || initialVocab.forms?.[0]?.pos || 'v';
      setPos(currentPos);
      setCountability(initialVocab.countability || initialVocab.forms?.[0]?.countability || '[C]');
      if (currentPos === 'idiom' || currentPos === 'phrasal_verb' || currentPos === 'collocation') {
        setPhonetic('');
        setAudioUrl('');
      } else {
        setPhonetic(initialVocab.phonetic || '');
        setAudioUrl(initialVocab.audioUrl || '');
      }
      if (initialVocab.wordFamilyId) {
        setSelectedWordFamilyId(initialVocab.wordFamilyId);
        setSelectedRootWord(initialVocab.rootWord || (initialVocab.wordFamily?.[0]) || '');
      } else if (initialVocab.rootWord) {
        setSelectedWordFamilyId(null);
        setSelectedRootWord(initialVocab.rootWord);
      } else if (Array.isArray(initialVocab.wordFamily) && initialVocab.wordFamily.length > 0) {
        setSelectedWordFamilyId(null);
        setSelectedRootWord(initialVocab.wordFamily[0].split(' ')[0]);
      } else {
        setSelectedWordFamilyId(null);
        setSelectedRootWord('');
      }
      setWordFamilySearchInput('');
      setCompanionVocabsToGroup([]);
      setExcludedCompanionIds({});
      setCustomSuggestedRoot('');
      setDismissedSuggestionKey('');
      setIsFamilyDropdownOpen(false);
      setHoveredFamily(null);
      setSelectedReadingLists(getVocabNoteListIds(initialVocab));
      setImageUrl(initialVocab.imageUrl || '');
      setImagePreviewError(false);
      setSelectedCategories(initialVocab.categories || []);

      // Ô "Từ đồng nghĩa" riêng (chỉ hiện với Phrasal Verb) chỉ giữ những từ không nằm trong
      // từ đồng nghĩa của các nét nghĩa, để xóa thẻ ở nét nghĩa không bị ô này ghi lại khi lưu
      const meaningLevelSyn = new Set();
      let initDetails = initialVocab.meaningDetails;
      if (typeof initDetails === 'string') {
        try {
          initDetails = JSON.parse(initDetails);
        } catch {
          initDetails = null;
        }
      }
      if ((!Array.isArray(initDetails) || initDetails.length === 0) && initialVocab.meaningDetailsJson) {
        try {
          initDetails = JSON.parse(initialVocab.meaningDetailsJson);
        } catch {
          initDetails = null;
        }
      }
      if (Array.isArray(initDetails)) {
        initDetails.forEach((d) =>
          (d?.synonyms || '').split(/[,;\n]/).forEach((w) => {
            const t = w.trim().toLowerCase();
            if (t) meaningLevelSyn.add(t);
          })
        );
      }
      const foundSynonym = (initialVocab.forms?.find((f) => f.synonym)?.synonym || '')
        .split(/[,;\n]/)
        .map((w) => w.trim())
        .filter((w) => w && !meaningLevelSyn.has(w.toLowerCase()))
        .join(', ');
      setSynonyms(foundSynonym);

      const rawPatterns = (initialVocab.forms || []).filter(
        (f) => Boolean(f.pattern && f.pattern.trim())
      );
      if (rawPatterns.length > 0) {
        setPatterns(
          rawPatterns.map((p, idx) => ({
            id: Date.now() + idx,
            pattern: p.pattern || '',
            meaning: p.meaning || '',
            example: p.example || '',
            note: p.note || '',
          }))
        );
      } else {
        setPatterns([
          {
            id: 101,
            pattern: '',
            meaning: '',
            example: '',
            note: '',
          },
        ]);
      }

      const rawCollocations = (initialVocab.forms || []).filter(
        (f) => Boolean(f.collocation && f.collocation.trim() && f.type !== 'phrasal_verb')
      );
      const linkedStandaloneList =
        currentPos !== 'collocation' && currentPos !== 'idiom' && currentPos !== 'phrasal_verb'
          ? findLinkedStandaloneCollocations(initialVocab.word, vocabList)
          : [];

      const mergedCols = [];
      const seenColPhrases = new Set();

      // 1. Nạp các collocation gắn trực tiếp (nếu trùng thẻ độc lập ngoài kho thì đánh dấu liên kết luôn)
      rawCollocations.forEach((c, idx) => {
        const phrase = (c.collocation || '').trim();
        const key = phrase.toLowerCase();
        if (key) seenColPhrases.add(key);

        const matchedLinked = linkedStandaloneList.find(
          (lc) => lc.phrase.toLowerCase() === key
        );
        mergedCols.push({
          id: Date.now() + 100 + idx,
          collocation: phrase,
          meaning: c.meaning || matchedLinked?.meaning || '',
          example: c.example || matchedLinked?.example || '',
          note: c.note || matchedLinked?.note || '',
          linkedVocabId: matchedLinked ? matchedLinked.raw.id : null,
          linkedVocab: matchedLinked ? matchedLinked.raw : null,
          origPhrase: matchedLinked ? matchedLinked.phrase : null,
          origMeaning: matchedLinked ? matchedLinked.meaning : null,
          origExample: matchedLinked ? matchedLinked.example : null,
          origNote: matchedLinked ? matchedLinked.note : null,
        });
      });

      // 2. Đưa trực tiếp các thẻ Collocation độc lập liên kết vào thẳng các ô Collocation #1, #2...
      linkedStandaloneList.forEach((lc, idx) => {
        const key = lc.phrase.toLowerCase();
        if (!key || seenColPhrases.has(key)) return;
        seenColPhrases.add(key);

        mergedCols.push({
          id: `linked-${lc.id || idx}`,
          collocation: lc.phrase,
          meaning: lc.meaning,
          example: lc.example,
          note: lc.note,
          linkedVocabId: lc.raw.id,
          linkedVocab: lc.raw,
          origPhrase: lc.phrase,
          origMeaning: lc.meaning,
          origExample: lc.example,
          origNote: lc.note,
        });
      });

      if (mergedCols.length > 0) {
        setCollocations(mergedCols);
      } else {
        setCollocations([
          {
            id: 201,
            collocation: '',
            meaning: '',
            example: '',
            note: '',
          },
        ]);
      }

      const rawPhrasalVerbs = (initialVocab.forms || []).filter(
        (f) => f.type === 'phrasal_verb' || f.pos === 'phrasal_verb' || Boolean(f.phrase)
      );
      if (rawPhrasalVerbs.length > 0) {
        setPhrasalVerbs(
          rawPhrasalVerbs.map((pv, idx) => ({
            id: Date.now() + 200 + idx,
            phrase: pv.phrase || pv.collocation || pv.pattern || '',
            meaning: pv.meaning || '',
            example: pv.example || '',
            note: pv.note || '',
          }))
        );
      } else {
        setPhrasalVerbs([
          {
            id: 301,
            phrase: '',
            meaning: '',
            example: '',
            note: '',
          },
        ]);
      }

      if (currentPos === 'collocation') {
        const firstForm = (initialVocab.forms || [])[0] || {};
        setCollocationNote(firstForm.note || '');
        setAnchorWord(initialVocab.anchorWord || firstForm.anchorWord || '');
        const rawKw = firstForm.keywords || firstForm.collocation || '';
        if (rawKw && rawKw.toLowerCase() !== (initialVocab.word || '').toLowerCase()) {
          setCollocationKeywords(
            typeof rawKw === 'string'
              ? rawKw.split(',').map((s) => s.trim()).filter(Boolean)
              : Array.isArray(rawKw) ? rawKw : []
          );
        } else {
          setCollocationKeywords([]);
        }
      } else {
        setAnchorWord('');
        setCollocationKeywords([]);
        setCustomKeywordInput('');
        setCollocationNote('');
      }
    } else {
      // Reset for creating new word
      lastFetchedWordRef.current = '';
      setWord('');
      setMeanings([
        {
          id: Date.now(),
          text: '',
          example: '',
          note: '',
          synonyms: '',
          closeMeanings: '',
          showSynonyms: false,
          showCloseMeanings: false,
        },
      ]);
      setPhonetic('');
      setAudioUrl('');
      setImageUrl('');
      setImagePreviewError(false);
      setPos('v');
      setCountability('[C]');
      setAnchorWord('');
      setCollocationKeywords([]);
      setCustomKeywordInput('');
      setCollocationNote('');
      setSelectedWordFamilyId(null);
      setSelectedRootWord('');
      setWordFamilySearchInput('');
      setCompanionVocabsToGroup([]);
      setExcludedCompanionIds({});
      setCustomSuggestedRoot('');
      setDismissedSuggestionKey('');
      setIsFamilyDropdownOpen(false);
      setHoveredFamily(null);
      setSelectedCategories(defaultCategory ? [defaultCategory] : []);
      setSynonyms('');
      setPatterns([
        {
          id: 101,
          pattern: '',
          meaning: '',
          example: '',
          note: '',
        },
      ]);
      setCollocations([
        {
          id: 201,
          collocation: '',
          meaning: '',
          example: '',
          note: '',
        },
      ]);
      setPhrasalVerbs([
        {
          id: 301,
          phrase: '',
          meaning: '',
          example: '',
          note: '',
        },
      ]);
      setSelectedReadingLists(defaultReadingList ? [String(defaultReadingList)] : []);
    }
  }, [isOpen, initialVocab, readingLists, defaultCategory, defaultReadingList]);

  // Auto-fetch phonetic IPA and audio MP3 with 400ms debounce when user stops typing (skip for idiom and phrasal_verb)
  useEffect(() => {
    if (!isOpen) return;
    if (!hasPhonetic) {
      setPhonetic('');
      setAudioUrl('');
      lastFetchedWordRef.current = '';
      return;
    }
    const trimmed = word.trim();
    if (!trimmed) {
      if (!initialVocab) {
        setPhonetic('');
        setAudioUrl('');
      }
      lastFetchedWordRef.current = '';
      return;
    }

    // Đang sửa từ có sẵn và chưa đổi chữ: giữ phiên âm đã lưu (kể cả phiên âm sửa tay), không tra lại từ điển
    if (
      initialVocab?.phonetic &&
      trimmed.toLowerCase() === (initialVocab.word || '').trim().toLowerCase()
    ) {
      return;
    }

    // Skip only if we already have phonetic and it's the exact same word
    if (phonetic && trimmed.toLowerCase() === lastFetchedWordRef.current.toLowerCase()) {
      return;
    }

    const timer = setTimeout(() => {
      fetchDictionaryData(trimmed);
    }, 400);

    return () => clearTimeout(timer);
  }, [word, isOpen, phonetic, initialVocab, hasPhonetic]);

  // Match words by spelling in real-time
  const matchingWords = useMemo(() => {
    const trimmedWord = word.trim().toLowerCase();
    if (!trimmedWord || !vocabList?.length) return [];

    return vocabList.filter((v) => {
      // If we are editing an existing vocab, ignore the item itself
      if (initialVocab) {
        const isSameId =
          initialVocab.id != null &&
          v.id != null &&
          String(v.id) === String(initialVocab.id);
        if (isSameId) {
          return false;
        }
      }
      return v.word?.trim().toLowerCase() === trimmedWord;
    });
  }, [word, vocabList, initialVocab]);

  // Exact duplicate: Same word AND same part of speech
  const exactDuplicateMatch = useMemo(() => {
    const currentPosLower = (pos || '').toLowerCase();
    return (
      matchingWords.find((v) => {
        const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
        return vPos === currentPosLower;
      }) || null
    );
  }, [matchingWords, pos]);

  // Same word but different part of speech (e.g. good as 'adj' already exists, currently adding 'n')
  const differentPosMatches = useMemo(() => {
    const currentPosLower = (pos || '').toLowerCase();
    return matchingWords.filter((v) => {
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      return vPos !== currentPosLower;
    });
  }, [matchingWords, pos]);

  // Backward compatibility alias for single check
  const duplicateMatch = exactDuplicateMatch;

  // Check trùng khi tạo/sửa thẻ Collocation độc lập nhưng cụm này đã nằm bên trong 1 thẻ từ đơn khác (vd: "make a decision" đã có trong "decision")
  const embeddedCollocationDuplicateMatch = useMemo(() => {
    if (pos !== 'collocation' || exactDuplicateMatch) return null;
    const norm = normalizeCollocationPhrase(word);
    if (!norm) return null;
    const entries = embeddedCollocationMap.get(norm) || [];
    const match = entries.find(
      (entry) => !(initialVocab?.id && String(entry.hostVocab.id) === String(initialVocab.id))
    );
    return match || null;
  }, [pos, exactDuplicateMatch, word, embeddedCollocationMap, initialVocab?.id]);

  // Check trùng cho từng dòng trong "Mục Collocations chuẩn" (trùng trong cùng form / trùng thẻ độc lập / trùng trong từ khác)
  const inlineCollocationDuplicates = useMemo(() => {
    if (pos === 'collocation' || pos === 'idiom' || pos === 'phrasal_verb') return {};
    const result = {};
    const seenInForm = new Map();

    collocations.forEach((col, idx) => {
      const norm = normalizeCollocationPhrase(col.collocation);
      if (!norm) return;

      // 1. Trùng với một dòng Collocation khác trong chính form này
      if (seenInForm.has(norm)) {
        result[col.id] = {
          kind: 'same-form',
          firstIndex: seenInForm.get(norm) + 1,
          phrase: col.collocation.trim(),
        };
        return;
      }
      seenInForm.set(norm, idx);

      // 2. Trùng với một thẻ Collocation độc lập khác trong kho (trừ chính thẻ đã liên kết sẵn của dòng này)
      const standalone = standaloneCollocationMap.get(norm);
      if (
        standalone &&
        !(col.linkedVocabId && String(standalone.id) === String(col.linkedVocabId))
      ) {
        result[col.id] = {
          kind: 'standalone',
          vocab: standalone,
          phrase: standalone.word,
        };
        return;
      }

      // 3. Trùng với collocation đã gắn bên trong một thẻ từ vựng khác
      const embeddedEntries = embeddedCollocationMap.get(norm) || [];
      const otherHost = embeddedEntries.find((entry) => {
        if (initialVocab?.id && String(entry.hostVocab.id) === String(initialVocab.id)) {
          return false;
        }
        return true;
      });
      if (otherHost) {
        result[col.id] = {
          kind: 'embedded',
          hostVocab: otherHost.hostVocab,
          phrase: otherHost.phrase,
        };
      }
    });

    return result;
  }, [pos, collocations, standaloneCollocationMap, embeddedCollocationMap, initialVocab?.id]);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target)
      ) {
        setIsCategoryDropdownOpen(false);
      }
      if (
        readingListDropdownRef.current &&
        !readingListDropdownRef.current.contains(event.target)
      ) {
        setIsReadingListDropdownOpen(false);
      }
      if (
        familyDropdownRef.current &&
        !familyDropdownRef.current.contains(event.target)
      ) {
        setIsFamilyDropdownOpen(false);
      }
      if (!event.target.closest('[data-synonym-dropdown]')) {
        setActiveSynonymDropdownIdx(null);
      }
      if (!event.target.closest('[data-word-autocomplete]')) {
        setActiveWordAutocomplete({ idx: null, field: null, query: '' });
      }
    };

    if (
      isCategoryDropdownOpen ||
      isReadingListDropdownOpen ||
      isFamilyDropdownOpen ||
      activeSynonymDropdownIdx !== null ||
      activeWordAutocomplete.idx !== null
    ) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isCategoryDropdownOpen, isReadingListDropdownOpen, isFamilyDropdownOpen, activeSynonymDropdownIdx, activeWordAutocomplete.idx]);

  // Handle hotkeys: Escape to close, Cmd/Ctrl + Enter to submit
  // Luôn trỏ tới handleSubmit của lần render mới nhất, để Ctrl/Cmd + Enter không lưu dữ liệu cũ
  const submitRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // Đang mở thẻ xem nhanh phía trên: để lớp đó tự đóng
        if (document.querySelector('[data-stacked-detail]')) return;
        if (modalAlert.isOpen) {
          setModalAlert((prev) => ({ ...prev, isOpen: false }));
        } else if (isCategoryDropdownOpen) {
          setIsCategoryDropdownOpen(false);
        } else if (isReadingListDropdownOpen) {
          setIsReadingListDropdownOpen(false);
        } else if (isFamilyDropdownOpen) {
          setIsFamilyDropdownOpen(false);
        } else {
          onClose();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        commitActiveInputThen(() => submitRef.current?.());
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    modalAlert.isOpen,
    isCategoryDropdownOpen,
    isReadingListDropdownOpen,
    isFamilyDropdownOpen,
    onClose,
  ]);

  // Handle POS switch in Section 1
  const handleSelectPos = (newPos) => {
    setPos(newPos);
    if (newPos === 'n' && !countability) {
      setCountability('[C]');
    }
    if (newPos === 'idiom' || newPos === 'phrasal_verb' || newPos === 'collocation') {
      setPhonetic('');
      setAudioUrl('');
      lastFetchedWordRef.current = '';
    }
  };

  // Gợi ý Word Family thông minh dựa trên phân tích gốc từ tiếng Anh (vd: accountant <-> accounting)
  const familySuggestions = useMemo(
    () =>
      findWordFamilySuggestionsForWord({
        word,
        pos,
        vocabList,
        wordFamilies,
        excludeVocabId: initialVocab?.id || null,
      }),
    [word, pos, vocabList, wordFamilies, initialVocab?.id]
  );

  // Tự động nhận diện cụm Phrasal Verb cùng động từ gốc khi nhập cụm động từ mới (vd: pick at -> gốc pick: pick up, pick on)
  const phrasalClusterPreview = useMemo(() => {
    if (pos !== 'phrasal_verb') return { rootVerb: '', siblings: [], baseVerbVocab: null };
    const info = getSameRootPhrasalVerbs(word, vocabList);
    const currentId = initialVocab?.id ? String(initialVocab.id) : null;
    const currentKey = normalizePhrasalKey(word);
    const otherSiblings = info.siblings.filter((item) => {
      if (currentId && item.vocab?.id && String(item.vocab.id) === currentId) return false;
      if (currentKey && normalizePhrasalKey(item.phrase) === currentKey) return false;
      return true;
    });
    return {
      rootVerb: info.rootVerb,
      siblings: otherSiblings,
      baseVerbVocab: info.baseVerbVocab,
    };
  }, [pos, word, vocabList, initialVocab?.id]);

  // Chỉ giữ lại giao diện chỉnh sửa danh sách cụm con cũ nếu đang sửa một thẻ cũ có nhiều cụm con
  const hasLegacyPhrasalGroupItems = useMemo(() => {
    if (pos !== 'phrasal_verb' || !initialVocab) return false;
    const initialKey = normalizePhrasalKey(initialVocab?.word || '');
    const nonEmpty = phrasalVerbs.filter((pv) => (pv.phrase || '').trim());
    if (nonEmpty.length > 1) return true;
    return nonEmpty.some(
      (pv) => initialKey && normalizePhrasalKey(pv.phrase) !== initialKey
    );
  }, [pos, initialVocab, phrasalVerbs]);

  // Tự đồng bộ tên gốc đề xuất khi từ đang nhập thay đổi
  useEffect(() => {
    setCustomSuggestedRoot(familySuggestions.suggestedRootWord || '');
    setExcludedCompanionIds({});
  }, [familySuggestions.suggestedRootWord, word]);

  const handleApplyCompanionSuggestion = () => {
    const rootName = (customSuggestedRoot || familySuggestions.suggestedRootWord || '').trim();
    if (!rootName) return;

    const chosenCompanions = familySuggestions.relatedUnassignedVocabs
      .map((r) => r.vocab)
      .filter((v) => !excludedCompanionIds[String(v.id || v.word)]);

    const existing = (wordFamilies || []).find(
      (wf) => wf.rootWord?.toLowerCase() === rootName.toLowerCase()
    );
    if (existing) {
      setSelectedWordFamilyId(existing.id);
      setSelectedRootWord(existing.rootWord);
    } else {
      setSelectedWordFamilyId(null);
      setSelectedRootWord(rootName);
    }
    setCompanionVocabsToGroup(chosenCompanions);
    setWordFamilySearchInput('');
    setIsFamilyDropdownOpen(false);
    setHoveredFamily(null);
  };

  // Filter Word Families for search dropdown
  const filteredWordFamilies = useMemo(() => {
    if (!wordFamilies || wordFamilies.length === 0) return [];
    const q = wordFamilySearchInput.trim().toLowerCase();
    if (!q) return wordFamilies;

    return wordFamilies.filter((wf) => {
      const matchRoot = wf.rootWord?.toLowerCase().includes(q);
      const matchWords = wf.words?.some((w) => w?.toLowerCase().includes(q));
      const matchMembers = wf.memberVocabs?.some((m) => m.word?.toLowerCase().includes(q));
      return matchRoot || matchWords || matchMembers;
    });
  }, [wordFamilies, wordFamilySearchInput]);

  const handleSelectFamily = (family) => {
    setSelectedWordFamilyId(family.id);
    setSelectedRootWord(family.rootWord);
    setCompanionVocabsToGroup([]);
    setWordFamilySearchInput('');
    setIsFamilyDropdownOpen(false);
    setHoveredFamily(null);
  };

  const handleCreateNewFamily = (text) => {
    const trimmed = (text || wordFamilySearchInput).trim();
    if (!trimmed) return;

    const existing = wordFamilies.find(
      (wf) => wf.rootWord?.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setSelectedWordFamilyId(existing.id);
      setSelectedRootWord(existing.rootWord);
    } else {
      setSelectedWordFamilyId(null);
      setSelectedRootWord(trimmed);
    }
    setCompanionVocabsToGroup([]);
    setWordFamilySearchInput('');
    setIsFamilyDropdownOpen(false);
    setHoveredFamily(null);
  };

  const handleRemoveWordFamily = () => {
    setSelectedWordFamilyId(null);
    setSelectedRootWord('');
    setCompanionVocabsToGroup([]);
    setWordFamilySearchInput('');
    setIsFamilyDropdownOpen(false);
    setHoveredFamily(null);
  };

  const handleWordFamilyInputKeyDown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (hoveredFamily) {
        handleSelectFamily(hoveredFamily);
      } else if (wordFamilySearchInput.trim()) {
        handleCreateNewFamily(wordFamilySearchInput.trim());
      }
    } else if (e.key === 'Escape') {
      setIsFamilyDropdownOpen(false);
    }
  };

  // Toggle Category in Dropdown
  const handleToggleCategory = (catName) => {
    if (selectedCategories.includes(catName)) {
      setSelectedCategories(selectedCategories.filter((c) => c !== catName));
    } else {
      setSelectedCategories([...selectedCategories, catName]);
    }
  };

  // --- PATTERNS HANDLERS ---
  const handleAddPattern = () => {
    setPatterns([
      ...patterns,
      {
        id: Date.now(),
        pattern: '',
        meaning: '',
        example: '',
        note: '',
      },
    ]);
  };

  const handleUpdatePattern = (patId, field, val) => {
    setPatterns(
      patterns.map((p) => (p.id === patId ? { ...p, [field]: val } : p))
    );
  };

  const handleDeletePattern = (patId) => {
    setPatterns(patterns.filter((p) => p.id !== patId));
  };

  // --- COLLOCATIONS HANDLERS ---
  const handleAddCollocation = () => {
    setCollocations([
      ...collocations,
      {
        id: Date.now(),
        collocation: '',
        meaning: '',
        example: '',
        note: '',
      },
    ]);
  };

  const handleUpdateCollocation = (colId, field, val) => {
    setCollocations(
      collocations.map((c) => (c.id === colId ? { ...c, [field]: val } : c))
    );
  };

  const handleDeleteCollocation = (colId) => {
    setCollocations(collocations.filter((c) => c.id !== colId));
  };

  // --- PHRASAL VERBS HANDLERS ---
  const handleAddPhrasalVerb = () => {
    setPhrasalVerbs([
      ...phrasalVerbs,
      {
        id: Date.now(),
        phrase: word.trim() ? `${word.trim()} ` : '',
        meaning: '',
        example: '',
        note: '',
      },
    ]);
  };

  const handleUpdatePhrasalVerb = (pvId, field, val) => {
    setPhrasalVerbs(
      phrasalVerbs.map((pv) => (pv.id === pvId ? { ...pv, [field]: val } : pv))
    );
  };

  const handleDeletePhrasalVerb = (pvId) => {
    setPhrasalVerbs(phrasalVerbs.filter((pv) => pv.id !== pvId));
  };

  // Form submission
  // Từ loại người dùng chọn cho các thẻ sẽ được tạo mới, key: `${field}::${từ viết thường}`
  const [newRelatedPos, setNewRelatedPos] = useState({});

  const isWordInStore = (w) => {
    const lower = (w || '').trim().toLowerCase();
    return (vocabList || []).some((v) => (v.word || '').trim().toLowerCase() === lower);
  };

  const getNewRelatedPos = (field, w) =>
    newRelatedPos[`${field}::${(w || '').trim().toLowerCase()}`] || guessRelatedPos(w, pos);

  // Danh sách từ đồng nghĩa / nghĩa tương đương chưa có thẻ, server sẽ tạo thẻ mới khi lưu
  const collectNewRelatedVocabs = (meaningItems) => {
    const sourceLower = word.trim().toLowerCase();
    const seen = new Set();
    const result = [];
    meaningItems.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      const meaningText = (m.text || '').trim();
      [
        ['synonyms', 'SYNONYM'],
        ['closeMeanings', 'CLOSE_MEANING'],
      ].forEach(([field, relation]) => {
        (m[field] || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .forEach((t) => {
            const lower = t.toLowerCase();
            if (lower === sourceLower || seen.has(lower) || isWordInStore(t)) return;
            seen.add(lower);
            result.push({ word: t, pos: getNewRelatedPos(field, t), relation, meaning: meaningText });
          });
      });
    });
    return result;
  };

  // Nhãn từ loại cho thẻ sẽ được tạo mới (từ chưa có trong kho); bấm để đổi từ loại
  const [openNewPosMenu, setOpenNewPosMenu] = useState(null);

  // Nhãn từ loại tĩnh cho từ đã có thẻ trong kho (một từ có thể có nhiều thẻ khác từ loại)
  const renderExistingWordBadges = (tag) => {
    const lower = (tag || '').trim().toLowerCase();
    const posIds = [];
    (vocabList || []).forEach((v) => {
      if ((v.word || '').trim().toLowerCase() !== lower) return;
      const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
      if (vPos && !posIds.includes(vPos)) posIds.push(vPos);
    });
    return posIds.map((id) => {
      const option = POS_OPTIONS.find((o) => o.id === id);
      if (!option) return null;
      return (
        <span
          key={id}
          className={`inline-flex items-center h-6 px-2 rounded-lg border text-[11px] font-bold leading-none ${option.badgeColor}`}
          title={`Đã có thẻ ${option.label} trong kho`}
        >
          {option.shortLabel}
        </span>
      );
    });
  };

  const findStoreVocab = (w) => {
    const lower = (w || '').trim().toLowerCase();
    return (vocabList || []).find((v) => (v.word || '').trim().toLowerCase() === lower) || null;
  };

  // Tên từ trong thẻ đồng nghĩa: từ đã có thẻ thì bấm để mở thẻ đó
  const renderTagWord = (tag) => {
    const existing = onPreviewVocab ? findStoreVocab(tag) : null;
    if (!existing || tag.trim().toLowerCase() === word.trim().toLowerCase()) return <span>{tag}</span>;
    return (
      <button
        type="button"
        onClick={() => onPreviewVocab(existing)}
        className="cursor-pointer hover:text-crimson-primary hover:underline underline-offset-4 decoration-1 transition-colors"
        title={`Mở thẻ từ vựng "${existing.word}"`}
      >
        {tag}
      </button>
    );
  };

  const renderNewWordBadge = (field, tag) => {
    if (tag.trim().toLowerCase() === word.trim().toLowerCase()) return null;
    if (isWordInStore(tag)) return renderExistingWordBadges(tag);
    const key = `${field}::${tag.trim().toLowerCase()}`;
    const currentPos = getNewRelatedPos(field, tag);
    const option = POS_OPTIONS.find((o) => o.id === currentPos) || POS_OPTIONS[0];
    const isOpen = openNewPosMenu === key;

    return (
      <span className="relative inline-flex items-center">
        <button
          type="button"
          onClick={() => setOpenNewPosMenu(isOpen ? null : key)}
          className={`inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-lg border text-[11px] font-bold leading-none transition-colors cursor-pointer ${option.badgeColor}`}
          title="Chưa có thẻ cho từ này. Thẻ mới sẽ được tạo khi lưu. Bấm để đổi từ loại."
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={`Từ loại cho thẻ mới "${tag}": ${option.shortLabel}`}
        >
          <span>{option.shortLabel}</span>
          <span className="material-symbols-outlined text-[12px] opacity-60">expand_more</span>
        </button>

        {isOpen && (
          <>
            <span className="fixed inset-0 z-40" onMouseDown={() => setOpenNewPosMenu(null)} />
            <span
              role="listbox"
              className="absolute left-0 top-full mt-1.5 z-50 w-64 bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 flex flex-col animate-in fade-in zoom-in-95 duration-100"
            >
              <span className="px-3 pt-0.5 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                Từ loại cho thẻ mới
              </span>
              {POS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={opt.id === currentPos}
                  onClick={() => {
                    setNewRelatedPos((prev) => ({ ...prev, [key]: opt.id }));
                    setOpenNewPosMenu(null);
                  }}
                  className={`w-full px-3 py-1.5 flex items-center gap-2 text-left text-xs transition-colors cursor-pointer ${
                    opt.id === currentPos ? 'bg-slate-50 font-bold text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotColor}`} />
                  <span className="flex-1 whitespace-nowrap">{opt.label}</span>
                  {opt.id === currentPos && (
                    <span className="material-symbols-outlined text-[14px] text-slate-500">check</span>
                  )}
                </button>
              ))}
            </span>
          </>
        )}
      </span>
    );
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const meanings = getMeaningsWithPendingTags();
    // Không tạo thẻ trùng và không ghi đè thẻ có sẵn: người dùng chọn hành động trong khung cảnh báo
    if (exactDuplicateMatch) {
      setModalAlert({
        isOpen: true,
        title: 'Từ vựng đã được ghi chú',
        message: initialVocab
          ? `Đã có một thẻ "${exactDuplicateMatch.word}" cùng từ loại. Hãy đổi từ hoặc từ loại trước khi lưu.`
          : `"${exactDuplicateMatch.word}" đã được ghi chú. Bấm "Xem chi tiết" hoặc gắn thẻ có sẵn vào list / topic ở dòng cảnh báo.`,
        type: 'warning',
      });
      return;
    }
    if (embeddedCollocationDuplicateMatch) {
      const host = embeddedCollocationDuplicateMatch.hostVocab;
      setModalAlert({
        isOpen: true,
        title: 'Collocation đã được ghi chú',
        message: `Cụm collocation "${embeddedCollocationDuplicateMatch.phrase}" đã tồn tại bên trong thẻ "${host.word}". Bấm "Xem chi tiết" hoặc "Chỉnh sửa" ở dòng cảnh báo thay vì tạo thẻ trùng.`,
        type: 'warning',
      });
      return;
    }
    const inlineDupEntries = Object.values(inlineCollocationDuplicates);
    if (inlineDupEntries.length > 0) {
      const firstDup = inlineDupEntries[0];
      const dupMsg =
        firstDup.kind === 'same-form'
          ? `Cụm collocation "${firstDup.phrase}" đang bị nhập lặp lại với Collocation #${firstDup.firstIndex}. Vui lòng xóa dòng trùng trước khi lưu.`
          : firstDup.kind === 'standalone'
          ? `Cụm collocation "${firstDup.phrase}" đã có sẵn thẻ Collocation độc lập trong kho. Bạn có thể bấm "Gom thẻ lẻ vào từ này" hoặc "Xem chi tiết" ngay bên dưới ô nhập.`
          : `Cụm collocation "${firstDup.phrase}" đã tồn tại bên trong thẻ "${firstDup.hostVocab.word}". Vui lòng đổi cụm khác hoặc xóa dòng trùng trước khi lưu.`;
      setModalAlert({
        isOpen: true,
        title: 'Collocation bị trùng lặp',
        message: dupMsg,
        type: 'warning',
      });
      return;
    }
    if (!word.trim()) {
      setModalAlert({
        isOpen: true,
        title: 'Chưa nhập từ vựng',
        message: 'Vui lòng nhập Từ vựng tiếng Anh / Cụm từ trước khi lưu!',
        type: 'warning',
      });
      return;
    }
    const validMeanings = meanings
      .map((m) => (typeof m === 'string' ? m : m.text || '').trim())
      .filter(Boolean);
    if (validMeanings.length === 0) {
      setModalAlert({
        isOpen: true,
        title: 'Chưa nhập nghĩa từ vựng',
        message: 'Vui lòng nhập Nghĩa của từ (nét nghĩa chung) ở Mục 1!',
        type: 'warning',
      });
      return;
    }
    const compiledMeaning = validMeanings.join('; ');

    const allExactSynonyms = meanings
      .map((m) => (typeof m === 'object' ? m.synonyms || '' : '').trim())
      .filter(Boolean)
      .join(', ');
    const allCloseMeanings = meanings
      .map((m) => (typeof m === 'object' ? m.closeMeanings || '' : '').trim())
      .filter(Boolean)
      .join(', ');

    // Ô "Từ đồng nghĩa" riêng chỉ hiển thị với Phrasal Verb; từ loại khác chỉ lấy từ đồng nghĩa của các nét nghĩa
    const legacySynonyms = pos === 'phrasal_verb' ? synonyms || '' : '';
    const effectiveSynonym = Array.from(
      new Map(
        [...allExactSynonyms.split(','), ...legacySynonyms.split(',')]
          .map((w) => w.trim())
          .filter(Boolean)
          .map((w) => [w.toLowerCase(), w])
      ).values()
    ).join(', ');
    const effectiveCloseMeaning = allCloseMeanings || '';

    const currentOption = POS_OPTIONS.find((p) => p.id === pos);
    const posLabel = currentOption ? currentOption.shortLabel : 'Verb';
    const compiledForms = [];

    // 1. Idioms: no patterns, no collocations
    const linkedCollocationUpdates = [];
    const collectLinkedOrInlineCollocations = (forPos, forPosLabel, forCountability) => {
      collocations.forEach((c) => {
        const phraseTrim = (c.collocation || '').trim();
        const meaningTrim = (c.meaning || '').trim();
        const exampleTrim = (c.example || '').trim();
        const noteTrim = (c.note || '').trim();
        if (!phraseTrim && !meaningTrim) return;

        // Nếu đây là thẻ Collocation độc lập bên ngoài -> đồng bộ ngược khi có chỉnh sửa, không nhân bản vào forms của từ gốc
        if (c.linkedVocabId && c.linkedVocab) {
          const isModified =
            phraseTrim !== (c.origPhrase ?? '') ||
            meaningTrim !== (c.origMeaning ?? '') ||
            exampleTrim !== (c.origExample ?? '') ||
            noteTrim !== (c.origNote ?? '');
          if (isModified && phraseTrim) {
            linkedCollocationUpdates.push({
              id: c.linkedVocabId,
              originalVocab: c.linkedVocab,
              word: phraseTrim,
              meaning: meaningTrim || c.origMeaning || '',
              example: exampleTrim,
              note: noteTrim,
            });
          }
          return;
        }

        compiledForms.push({
          type: 'collocation',
          pos: forPos,
          posLabel: forPosLabel,
          countability: forCountability,
          pattern: '',
          collocation: phraseTrim,
          synonym: effectiveSynonym,
          closeMeanings: effectiveCloseMeaning,
          meaning: meaningTrim || compiledMeaning,
          example: exampleTrim,
          note: noteTrim,
        });
      });
    };

    if (pos === 'idiom') {
      compiledForms.push({
        type: 'idiom',
        pos: 'idiom',
        posLabel: 'Idioms',
        countability: null,
        pattern: '',
        collocation: '',
        synonym: effectiveSynonym,
        closeMeanings: effectiveCloseMeaning,
        meaning: compiledMeaning,
        example: '',
        note: '',
      });
    } else if (pos === 'collocation') {
      // 1.5 Collocation: Target Keywords (no pattern)
      const keywordsStr = (collocationKeywords || []).join(', ');
      compiledForms.push({
        type: 'collocation',
        pos: 'collocation',
        posLabel: 'Collocation',
        countability: null,
        pattern: '',
        collocation: keywordsStr || word.trim(),
        phrase: word.trim(),
        anchorWord: anchorWord ? anchorWord.trim() : null,
        synonym: effectiveSynonym,
        closeMeanings: effectiveCloseMeaning,
        meaning: compiledMeaning,
        example: (meanings[0]?.example || '').trim(),
        note: (collocationNote || meanings[0]?.note || '').trim(),
        keywords: keywordsStr,
      });
    } else if (pos === 'phrasal_verb') {
      // 2. Phrasal Verb: giữ nguyên cụm con nếu là thẻ cũ nhiều cụm; thẻ độc lập chuẩn luôn đồng bộ phrase = word.trim()
      if (hasLegacyPhrasalGroupItems) {
        phrasalVerbs.forEach((pv) => {
          const phraseClean = pv.phrase.trim();
          if (phraseClean) {
            compiledForms.push({
              type: 'phrasal_verb',
              pos: 'phrasal_verb',
              posLabel: 'Phrasal Verb',
              countability: null,
              pattern: '',
              collocation: '',
              phrase: phraseClean,
              synonym: effectiveSynonym,
              closeMeanings: effectiveCloseMeaning,
              meaning: compiledMeaning,
              example: (pv.example || '').trim(),
              note: (pv.note || '').trim(),
            });
          }
        });
      }

      if (compiledForms.length === 0) {
        const legacyFirst = phrasalVerbs[0] || {};
        compiledForms.push({
          type: 'phrasal_verb',
          pos: 'phrasal_verb',
          posLabel: 'Phrasal Verb',
          countability: null,
          pattern: '',
          collocation: '',
          phrase: word.trim(),
          synonym: effectiveSynonym,
          closeMeanings: effectiveCloseMeaning,
          meaning: compiledMeaning,
          example: (legacyFirst.example || '').trim(),
          note: (legacyFirst.note || '').trim(),
        });
      }
    } else if (pos === 'n') {
      // 2. Noun: Countability + Collocations only
      collectLinkedOrInlineCollocations('n', 'Noun', countability || '[C]');

      // Fallback base form if user didn't enter specific collocations
      if (compiledForms.length === 0) {
        compiledForms.push({
          type: 'base',
          pos: 'n',
          posLabel: 'Noun',
          countability: countability || '[C]',
          pattern: '',
          collocation: '',
          synonym: effectiveSynonym,
          closeMeanings: effectiveCloseMeaning,
          meaning: compiledMeaning,
          example: '',
          note: '',
        });
      }
    } else {
      // 3. Verb, Adjective, Adverb: Patterns + Collocations
      patterns.forEach((p) => {
        if (p.meaning.trim() || p.pattern.trim()) {
          compiledForms.push({
            type: 'pattern',
            pos: pos,
            posLabel: posLabel,
            countability: null,
            pattern: p.pattern.trim(),
            collocation: '',
            synonym: effectiveSynonym,
            closeMeanings: effectiveCloseMeaning,
            meaning: p.meaning.trim() || compiledMeaning,
            example: p.example.trim(),
            note: p.note.trim(),
          });
        }
      });

      collectLinkedOrInlineCollocations(pos, posLabel, null);

      // Fallback base form if neither pattern nor collocation is filled
      if (compiledForms.length === 0) {
        compiledForms.push({
          type: 'base',
          pos: pos,
          posLabel: posLabel,
          countability: null,
          pattern: '',
          collocation: '',
          synonym: effectiveSynonym,
          closeMeanings: effectiveCloseMeaning,
          meaning: compiledMeaning,
          example: '',
          note: '',
        });
      }
    }

    const matchedList = readingLists.find((r) => String(r.id) === String(selectedReadingList));

    const newVocab = {
      id: initialVocab?.id || Date.now(),
      word: word.trim(),
      meaning: compiledMeaning,
      meanings: validMeanings,
      meaningDetails: meanings
        .map((m) => {
          const text = (typeof m === 'string' ? m : m.text || '').trim();
          if (!text) return null;
          return {
            id: m.id,
            text,
            meaning: text,
            exampleList: cleanTextList(getTextList(m, 'exampleList', 'example')),
            noteList: cleanTextList(getTextList(m, 'noteList', 'note')),
            example: cleanTextList(getTextList(m, 'exampleList', 'example'))[0] || '',
            note: cleanTextList(getTextList(m, 'noteList', 'note'))[0] || '',
            synonyms: (typeof m === 'object' ? m.synonyms || '' : '').trim(),
            closeMeanings: (typeof m === 'object' ? m.closeMeanings || '' : '').trim(),
          };
        })
        .filter(Boolean),
      meaningDetailsJson: JSON.stringify(
        meanings
          .map((m) => {
            const text = (typeof m === 'string' ? m : m.text || '').trim();
            if (!text) return null;
            return {
              id: m.id,
              text,
              meaning: text,
              exampleList: cleanTextList(getTextList(m, 'exampleList', 'example')),
              noteList: cleanTextList(getTextList(m, 'noteList', 'note')),
              example: cleanTextList(getTextList(m, 'exampleList', 'example'))[0] || '',
              note: cleanTextList(getTextList(m, 'noteList', 'note'))[0] || '',
              synonyms: (typeof m === 'object' ? m.synonyms || '' : '').trim(),
              closeMeanings: (typeof m === 'object' ? m.closeMeanings || '' : '').trim(),
            };
          })
          .filter(Boolean)
      ),
      example: (meanings[0]?.example || '').trim(),
      note: (meanings[0]?.note || '').trim(),
      synonyms: effectiveSynonym,
      closeMeanings: effectiveCloseMeaning,
      phonetic: hasPhonetic ? (phonetic.trim() || `/${word.trim()}/`) : '',
      audioUrl: word.trim() ? (audioUrl.trim() || getCanonicalVoiceUrl(word.trim())) : '',
      imageUrl: imageUrl.trim(),
      pos: pos,
      posLabel: posLabel,
      ...(() => {
        // Tự động nhận diện từ đại diện người dùng vừa gõ dù chưa bấm Enter
        const typedRoot = !selectedRootWord && wordFamilySearchInput.trim() ? wordFamilySearchInput.trim() : '';
        const matchedTyped = typedRoot
          ? (wordFamilies || []).find((wf) => wf.rootWord?.toLowerCase() === typedRoot.toLowerCase())
          : null;
        const effectiveWfId = selectedWordFamilyId || matchedTyped?.id || null;
        const effectiveRoot = (selectedRootWord || matchedTyped?.rootWord || typedRoot || '').trim();
        return {
          wordFamilyId: effectiveWfId,
          rootWord: effectiveRoot || null,
          wordFamily: effectiveRoot ? [effectiveRoot] : [],
          companionVocabIdsToGroup: effectiveRoot
            ? companionVocabsToGroup.map((c) => c.id).filter(Boolean)
            : [],
        };
      })(),
      readingListId: selectedReadingList || null,
      noteListIds: selectedReadingLists,
      readingListName: matchedList
        ? matchedList.code || matchedList.title
        : null,
      categories:
        selectedCategories || [],
      anchorWord: anchorWord ? anchorWord.trim() : null,
      forms: compiledForms,
      linkedCollocationUpdates,
      newRelatedVocabs: collectNewRelatedVocabs(meanings),
    };

    onSave(newVocab, initialVocab?.id);
    setNewRelatedPos({});

    // Reset form to fresh state
    setWord('');
    setMeanings([
      {
        id: Date.now(),
        text: '',
        example: '',
        note: '',
        synonyms: '',
        closeMeanings: '',
        showSynonyms: false,
        showCloseMeanings: false,
      },
    ]);
    setPhonetic('');
    setAudioUrl('');
    setImageUrl('');
    setImagePreviewError(false);
    lastFetchedWordRef.current = '';
    setPos('v');
    setCountability('[C]');
    setSelectedWordFamilyId(null);
    setSelectedRootWord('');
    setCompanionVocabsToGroup([]);
    setExcludedCompanionIds({});
    setCustomSuggestedRoot('');
    setDismissedSuggestionKey('');
    setWordFamilySearchInput('');
    setIsFamilyDropdownOpen(false);
    setHoveredFamily(null);
    setSelectedCategories([]);
    setSynonyms('');
    setPatterns([
      {
        id: Date.now() + 1,
        pattern: '',
        meaning: '',
        example: '',
        note: '',
      },
    ]);
    setCollocations([
      {
        id: Date.now() + 2,
        collocation: '',
        meaning: '',
        example: '',
        note: '',
      },
    ]);
    onClose();
  };

  // Luôn trỏ tới handleSubmit của lần render mới nhất (dùng cho Ctrl/Cmd + Enter)
  useLayoutEffect(() => {
    submitRef.current = handleSubmit;
  });

  // Helper info for current POS
  const currentPosConfig = POS_OPTIONS.find((p) => p.id === pos) || POS_OPTIONS[0];

  if (!isOpen) return null;

  return (
    <>
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-[1060px] bg-white rounded-2xl sm:rounded-3xl shadow-[0_25px_60px_-15px_rgba(15,23,42,0.3)] flex flex-col my-auto max-h-[92vh] overflow-hidden border border-slate-200/90 ring-1 ring-black/5 animate-in zoom-in-95 duration-150">
        
        {/* Top Gradient Hairline Accent */}
        <div className="h-1.5 w-full bg-gradient-to-r from-crimson-dark via-crimson-primary to-rose-400 shrink-0"></div>

        {/* Modal Header */}
        <div className="px-6 sm:px-8 pt-5 pb-4 flex items-center justify-between border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-50 to-red-100/60 border border-red-200/60 flex items-center justify-center text-crimson-primary shadow-xs shrink-0">
              <span className="material-symbols-outlined text-[24px]">menu_book</span>
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-headline text-lg sm:text-xl font-bold text-text-high-contrast tracking-tight">
                  {initialVocab ? `Chỉnh Sửa Từ Vựng: ${initialVocab.word}` : 'Thêm Từ Vựng Mới'}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-crimson-soft text-crimson-dark text-[10px] font-extrabold uppercase tracking-wider border border-border-crimson-tint/60">
                  LexiconVocab™
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                Xây dựng cấu trúc từ loại, các pattern cấu trúc &amp; collocations kèm nghĩa tương ứng.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              type="button"
              title="Đóng cửa sổ (ESC)"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="px-6 sm:px-8 py-6 overflow-y-auto flex flex-col gap-6 bg-slate-50/70">
          
          {/* ========================================================= */}
          {/* SECTION 1: CORE WORD, PART OF SPEECH, MEANING & METADATA */}
          {/* ========================================================= */}
          <div className="flex flex-col gap-4">
            
            {/* Section 1 Header (Đồng bộ cấu trúc như Mục 2) */}
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-surface-crimson-subtle text-crimson-primary text-xs font-bold flex items-center justify-center border border-border-crimson-tint/50">
                  1
                </span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-text-high-contrast leading-tight">
                    Thông tin từ gốc &amp; Chủ đề phân loại (Topic Vocabulary)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Cấu hình từ vựng tiếng Anh, từ loại, nét nghĩa chung và gán vào bài đọc tương ứng.
                  </p>
                </div>
              </div>
            </div>

            {/* Section 1 Card */}
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
              
              {/* Field 1: PART OF SPEECH SELECTION */}
              <div className="md:col-span-12 flex flex-col gap-1.5">
                <label className="text-xs font-bold text-text-high-contrast block">
                  Từ loại (Part of Speech) <span className="text-crimson-primary">*</span>
                </label>

                {/* 7 POS Options Pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-0.5">
                  {POS_OPTIONS.map((opt) => {
                    const isActive = pos === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectPos(opt.id)}
                        className={`px-3 py-2.5 rounded-xl text-xs flex flex-col items-center justify-center text-center gap-1 border transition-all cursor-pointer ${
                          isActive
                            ? `${opt.colorActive} scale-[1.02]`
                            : opt.colorInactive
                        }`}
                      >
                        <span className="font-bold tracking-tight text-xs">{opt.shortLabel}</span>
                        <span className="text-[10px] text-slate-400 truncate max-w-full font-normal">
                          {opt.label.split('(')[1]?.replace(')', '') || opt.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Field 2: Word or Phrase */}
              <div className={`${hasPhonetic ? 'md:col-span-6' : 'md:col-span-12'} flex flex-col gap-1.5`}>
                <label className="h-5 text-xs font-bold text-text-high-contrast flex items-center justify-between">
                  <span>
                    Từ vựng / Cụm từ tiếng Anh <span className="text-crimson-primary">*</span>
                  </span>
                  <span className="text-[11px] font-normal text-text-muted">
                    {pos === 'idiom'
                      ? 'e.g. on cloud nine, a hot potato'
                      : pos === 'phrasal_verb'
                      ? 'e.g. take, look, get (động từ gốc)'
                      : pos === 'collocation'
                      ? 'e.g. expand the knowledge, make a decision'
                      : 'e.g. lease, fluctuate, accountant'}
                  </span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={word}
                    onChange={(e) => setWord(e.target.value)}
                    onBlur={() => {
                      if (!hasPhonetic) return;
                      const trimmed = word.trim();
                      // Sửa từ có sẵn mà chưa đổi chữ: giữ phiên âm đã lưu
                      if (
                        initialVocab?.phonetic &&
                        trimmed.toLowerCase() === (initialVocab.word || '').trim().toLowerCase()
                      ) {
                        return;
                      }
                      if (trimmed && (!phonetic || trimmed.toLowerCase() !== lastFetchedWordRef.current.toLowerCase())) {
                        fetchDictionaryData(trimmed);
                      }
                    }}
                    placeholder={
                      pos === 'idiom'
                        ? 'Nhập thành ngữ hoặc cụm từ...'
                        : pos === 'phrasal_verb'
                        ? 'Nhập động từ gốc (e.g. take, look, get)...'
                        : pos === 'collocation'
                        ? 'Nhập cụm collocation (e.g. expand the knowledge)...'
                        : 'Nhập từ vựng tiếng Anh...'
                    }
                    className={`w-full h-11 pl-3.5 pr-8 bg-slate-50/70 hover:bg-white focus:bg-white rounded-xl text-sm font-semibold text-text-high-contrast border transition-all outline-none ${
                      exactDuplicateMatch || embeddedCollocationDuplicateMatch
                        ? 'border-amber-400 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10'
                        : 'border-slate-200 focus:border-crimson-primary focus:ring-4 focus:ring-crimson-primary/10'
                    }`}
                    required
                    autoFocus
                  />
                  {word && (
                    <button
                      type="button"
                      onClick={() => {
                        setWord('');
                        setPhonetic('');
                        setAudioUrl('');
                        lastFetchedWordRef.current = '';
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">cancel</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Field 3: Phonetic IPA & Native Audio (Only for standard POS, omitted for idiom & phrasal_verb) */}
              {hasPhonetic && (
                <div className="md:col-span-6 flex flex-col gap-1.5">
                  <label className="h-5 text-xs font-bold text-text-high-contrast flex items-center justify-between">
                    <span>Phiên âm IPA &amp; Audio</span>
                    {isFetchingDict ? (
                      <span className="text-[11px] font-semibold text-crimson-primary flex items-center gap-1 animate-pulse">
                        <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                        <span>Đang tra phiên âm...</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-normal text-text-muted">
                        {audioUrl ? 'Đã có audio bản xứ' : 'Tự động hoặc sửa trực tiếp'}
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={phonetic}
                      onChange={(e) => setPhonetic(e.target.value)}
                      placeholder={isFetchingDict ? 'Đang tự động lấy phiên âm...' : 'e.g. /liːs/ hoặc gõ sửa trực tiếp...'}
                      className={`w-full h-11 pl-3.5 pr-32 bg-slate-50/70 hover:bg-white focus:bg-white rounded-xl text-xs font-mono font-bold text-crimson-primary border border-slate-200 focus:border-crimson-primary focus:ring-4 focus:ring-crimson-primary/10 transition-all outline-none ${
                        isFetchingDict ? 'border-crimson-primary/40 bg-red-50/20' : ''
                      }`}
                    />
                    {isFetchingDict ? (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-red-50 text-crimson-primary border border-red-200 text-[11px] font-bold flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                        <span>Đang tra...</span>
                      </div>
                    ) : audioUrl ? (
                      <button
                        type="button"
                        onPointerEnter={() => word.trim() && preloadVoice(word.trim())}
                        onClick={() => speakVocabVoice(word.trim())}
                        className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                        title="Nghe thử phát âm chuẩn Mỹ"
                      >
                        <span className="material-symbols-outlined text-[14px]">volume_up</span>
                        <span>Nghe thử bản xứ</span>
                      </button>
                    ) : word.trim() ? (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {!phonetic && (
                          <button
                            type="button"
                            onClick={() => fetchDictionaryData(word)}
                            className="px-2 py-1 rounded-lg bg-red-50 text-crimson-primary hover:bg-red-100 border border-red-200 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-0.5"
                            title="Bấm để tra phiên âm ngay"
                          >
                            <span className="material-symbols-outlined text-[13px]">search</span>
                            <span>Tra IPA</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onPointerEnter={() => word.trim() && preloadVoice(word.trim())}
                          onClick={() => speakVocabVoice(word.trim())}
                          className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200 text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1"
                          title="Nghe thử phát âm chuẩn Mỹ"
                        >
                          <span className="material-symbols-outlined text-[13px]">volume_up</span>
                          <span>Nghe thử</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Thông báo tình trạng từ vựng kéo dài 1 hàng ngang thẳng qua luôn cả ô phiên âm */}
              {exactDuplicateMatch && (() => {
                // Từ (cùng từ loại) đã có thẻ: một dòng cảnh báo cho biết thẻ đang nằm ở đâu,
                // kèm nút gắn thẻ có sẵn vào các list / topic đang chọn trong form
                const dup = exactDuplicateMatch;
                const dupListIds = getVocabNoteListIds(dup);
                const dupCategoryNames = dup.categories || [];
                const listLabel = (id) => {
                  const rl = readingLists.find((r) => String(r.id) === String(id));
                  return rl ? rl.code || rl.shortTitle || rl.title : null;
                };
                const places = [
                  ...dupCategoryNames.map((n) => `Topic ${n}`),
                  ...dupListIds.map(listLabel).filter(Boolean).map((n) => `List ${n}`),
                ];
                const shownPlaces = places.slice(0, 2).join(', ');
                const morePlaces = places.length > 2 ? ` +${places.length - 2}` : '';

                const listsToLink = selectedReadingLists.filter((id) => !dupListIds.includes(String(id)));
                const categoryIdsToLink = selectedCategories
                  .filter((n) => !dupCategoryNames.includes(n))
                  .map((n) => (categories || []).find((c) => c.name === n)?.id)
                  .filter(Boolean);
                const linkCount = listsToLink.length + categoryIdsToLink.length;

                let linkLabel = '';
                if (listsToLink.length > 0 && categoryIdsToLink.length > 0) {
                  linkLabel = `Gắn vào ${linkCount} mục đã chọn`;
                } else if (listsToLink.length > 0) {
                  linkLabel = listsToLink.length === 1 && String(listsToLink[0]) === String(defaultReadingList)
                    ? 'Thêm vào list này'
                    : `Thêm vào ${listsToLink.length} list đã chọn`;
                } else if (categoryIdsToLink.length > 0) {
                  const onlyCurrentTopic = categoryIdsToLink.length === 1
                    && selectedCategories.filter((n) => !dupCategoryNames.includes(n))[0] === defaultCategory;
                  linkLabel = onlyCurrentTopic ? 'Thêm vào topic này' : `Thêm vào ${categoryIdsToLink.length} topic đã chọn`;
                }

                const alreadyInContext =
                  (defaultReadingList && dupListIds.includes(String(defaultReadingList)) && 'list') ||
                  (defaultCategory && dupCategoryNames.includes(defaultCategory) && 'topic') ||
                  null;

                return (
                  <div className="md:col-span-12 -mt-1.5 flex items-center gap-1.5 flex-wrap text-xs animate-in fade-in">
                    <span className="material-symbols-outlined text-[16px] text-amber-600">warning</span>
                    <span className="text-slate-700" title={places.length > 2 ? places.join(', ') : undefined}>
                      <span className="font-bold text-slate-900">{dup.word}</span>
                      {(() => {
                        const opt = POS_OPTIONS.find((o) => o.id === (dup.pos || '').toLowerCase());
                        return opt ? ` (${opt.shortLabel})` : '';
                      })()}
                      {places.length > 0 ? ` đã có trong: ${shownPlaces}${morePlaces}.` : ' đã có trong All Vocabulary.'}
                      {!initialVocab && linkCount === 0 && alreadyInContext && ` Từ này đã có trong ${alreadyInContext} này.`}
                    </span>
                    {onViewExistingVocab && (
                      <button
                        type="button"
                        onClick={() => onViewExistingVocab(dup)}
                        className="font-bold text-slate-900 underline underline-offset-2 hover:text-crimson-primary"
                      >
                        Xem chi tiết
                      </button>
                    )}
                    {!initialVocab && onLinkExisting && linkCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => onLinkExisting(dup, { listIds: listsToLink, categoryIds: categoryIdsToLink })}
                          className="font-bold text-crimson-primary underline underline-offset-2 hover:text-crimson-dark"
                        >
                          {linkLabel}
                        </button>
                      </>
                    )}
                  </div>
                );
              })()}

              {!exactDuplicateMatch && embeddedCollocationDuplicateMatch && (() => {
                const host = embeddedCollocationDuplicateMatch.hostVocab;
                const hostListIds = getVocabNoteListIds(host);
                const hostCategoryNames = host.categories || [];
                const listLabel = (id) => {
                  const rl = readingLists.find((r) => String(r.id) === String(id));
                  return rl ? rl.code || rl.shortTitle || rl.title : null;
                };
                const places = [
                  ...hostCategoryNames.map((n) => `Topic ${n}`),
                  ...hostListIds.map(listLabel).filter(Boolean).map((n) => `List ${n}`),
                ];
                const shownPlaces = places.slice(0, 2).join(', ');
                const morePlaces = places.length > 2 ? ` +${places.length - 2}` : '';

                const listsToLink = selectedReadingLists.filter((id) => !hostListIds.includes(String(id)));
                const categoryIdsToLink = selectedCategories
                  .filter((n) => !hostCategoryNames.includes(n))
                  .map((n) => (categories || []).find((c) => c.name === n)?.id)
                  .filter(Boolean);
                const linkCount = listsToLink.length + categoryIdsToLink.length;
                const hostPosOpt = POS_OPTIONS.find((o) => o.id === (host.pos || '').toLowerCase());

                return (
                  <div className="md:col-span-12 -mt-1.5 flex items-center gap-1.5 flex-wrap text-xs animate-in fade-in">
                    <span className="material-symbols-outlined text-[16px] text-amber-600">warning</span>
                    <span className="text-slate-700" title={places.length > 2 ? places.join(', ') : undefined}>
                      Collocation <span className="font-bold text-slate-900">&quot;{embeddedCollocationDuplicateMatch.phrase}&quot;</span> đã có trong thẻ{' '}
                      <span className="font-bold text-slate-900">{host.word}</span>
                      {hostPosOpt ? ` (${hostPosOpt.shortLabel})` : ''}
                      {places.length > 0 ? ` — ${shownPlaces}${morePlaces}.` : '.'}
                    </span>
                    {onViewExistingVocab && (
                      <button
                        type="button"
                        onClick={() => onViewExistingVocab(host)}
                        className="font-bold text-slate-900 underline underline-offset-2 hover:text-crimson-primary cursor-pointer"
                      >
                        Xem chi tiết
                      </button>
                    )}
                    {onEditLinkedVocab && (
                      <>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => onEditLinkedVocab(host)}
                          className="font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-900 cursor-pointer"
                        >
                          Chỉnh sửa &quot;{host.word}&quot;
                        </button>
                      </>
                    )}
                    {!initialVocab && onLinkExisting && linkCount > 0 && (
                      <>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => onLinkExisting(host, { listIds: listsToLink, categoryIds: categoryIdsToLink })}
                          className="font-bold text-crimson-primary underline underline-offset-2 hover:text-crimson-dark cursor-pointer"
                        >
                          Gắn &quot;{host.word}&quot; vào {linkCount} mục đã chọn
                        </button>
                      </>
                    )}
                  </div>
                );
              })()}

              {!exactDuplicateMatch && !embeddedCollocationDuplicateMatch && differentPosMatches.length > 0 && (
                <div className="md:col-span-12 -mt-1.5 flex items-center animate-in fade-in">
                  <p className="text-xs font-medium text-blue-700 flex items-center gap-1.5 leading-normal">
                    <span className="material-symbols-outlined text-[16px] shrink-0 text-blue-600">info</span>
                    <span>
                      Từ &quot;{word.trim()}&quot; đã có ở dạng {differentPosMatches.map((m) => m.posLabel || m.pos).join(', ')}. Bạn đang tạo thêm từ dạng {currentPosConfig.shortLabel} độc lập mới!
                    </span>
                  </p>
                </div>
              )}


              {/* Field 3.5: Ảnh minh họa (chỉ lưu link, không lưu ảnh) */}
              <div className="md:col-span-12 flex flex-col gap-1.5">
                <label className="text-xs font-bold text-text-high-contrast flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span>Ảnh minh họa</span>
                    <span className="text-[11px] font-normal text-text-muted">
                      (Tùy chọn - dán link ảnh từ Google Hình ảnh hoặc Google Drive)
                    </span>
                  </div>
                </label>
                <div className="flex items-start gap-3">
                  <div className="relative flex-1">
                    <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                      image
                    </span>
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setImagePreviewError(false);
                      }}
                      placeholder="https://... (link ảnh hoặc link chia sẻ Google Drive)"
                      className="w-full h-11 pl-10 pr-9 bg-white rounded-xl text-xs font-medium text-text-high-contrast border border-slate-200 focus:border-crimson-primary focus:ring-4 focus:ring-crimson-primary/10 transition-all outline-none"
                    />
                    {imageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl('');
                          setImagePreviewError(false);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        title="Xóa link ảnh"
                      >
                        <span className="material-symbols-outlined text-[16px]">cancel</span>
                      </button>
                    )}
                    {imageUrl.trim() && !toDisplayImageUrl(imageUrl) && (
                      <p className="mt-1 px-1 text-[11px] text-crimson-primary">Link phải bắt đầu bằng http:// hoặc https://</p>
                    )}
                    {toDisplayImageUrl(imageUrl) && imagePreviewError && (
                      <p className="mt-1 px-1 text-[11px] text-crimson-primary">
                        Không tải được ảnh. Với Google Drive, hãy chia sẻ file ở chế độ &quot;Bất kỳ ai có đường liên kết&quot;.
                      </p>
                    )}
                  </div>
                  {toDisplayImageUrl(imageUrl) && !imagePreviewError && (
                    <img
                      src={toDisplayImageUrl(imageUrl)}
                      alt="Xem trước ảnh minh họa"
                      referrerPolicy="no-referrer"
                      onError={() => setImagePreviewError(true)}
                      className="w-20 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                </div>
              </div>

              {/* Field 4: CORE / GENERAL MEANING OF THE WORD (Supports multiple general meanings) */}
              <div className="md:col-span-12 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-text-high-contrast flex items-center gap-1.5">
                    <span>Nghĩa của từ (Nét nghĩa chung)</span>
                    <span className="text-crimson-primary">*</span>
                    {meanings.length > 1 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-crimson-primary border border-red-200">
                        {meanings.length} nét nghĩa
                      </span>
                    )}
                  </label>
                  
                  {/* Nút + Thêm nét nghĩa thay thế câu chữ tĩnh */}
                  <button
                    type="button"
                    onClick={handleAddMeaning}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-crimson-primary bg-red-50 hover:bg-red-100/90 border border-red-200 transition-all cursor-pointer shadow-2xs active:scale-95"
                    title="Bấm để thêm nét nghĩa thứ 2, thứ 3..."
                  >
                    <span className="material-symbols-outlined text-[16px] font-bold">add</span>
                    <span>Thêm nét nghĩa</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2.5">
                  {meanings.map((m, idx) => {
                    const itemObj =
                      typeof m === 'string'
                        ? {
                            id: idx,
                            text: m,
                            example: '',
                            note: '',
                            synonyms: '',
                            closeMeanings: '',
                            showSynonyms: false,
                            showCloseMeanings: false,
                          }
                        : m;
                    const meaningVal = itemObj.text || '';
                    const hasAnySynonym = !!(itemObj.synonyms || itemObj.closeMeanings);

                    return (
                      <div
                        key={itemObj.id || idx}
                        className={`p-3 rounded-2xl border transition-all duration-200 flex flex-col gap-2.5 ${
                          activeSynonymDropdownIdx === idx
                            ? 'bg-red-50/20 border-red-200 shadow-sm'
                            : hasAnySynonym
                            ? 'bg-slate-50/80 border-slate-200/90 shadow-2xs'
                            : 'bg-slate-50/40 hover:bg-slate-50/70 border-slate-200/80'
                        }`}
                      >
                        {/* Hàng 1: Ô nhập Nghĩa tiếng Việt + Nút Dropdown thêm từ đồng nghĩa + Nút xóa */}
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">
                              translate
                            </span>
                            {idx > 0 && (
                              <span className="absolute left-9 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200/80 text-slate-700">
                                #{idx + 1}
                              </span>
                            )}
                            <input
                              type="text"
                              value={meaningVal}
                              onChange={(e) => handleUpdateMeaning(idx, e.target.value)}
                              placeholder={
                                idx === 0
                                  ? pos === 'v'
                                    ? 'e.g. thuê, mướn tài sản (ngắn hạn hoặc dài hạn)'
                                    : pos === 'n'
                                    ? 'e.g. nhân viên kế toán, kiểm toán / hợp đồng thuê mướn'
                                    : pos === 'adj'
                                    ? 'e.g. có thể chịu trách nhiệm, đáng tin cậy'
                                    : pos === 'adv'
                                    ? 'e.g. một cách đáng kể, rõ rệt'
                                    : 'e.g. cực kỳ vui sướng, hạnh phúc ngập tràn'
                                  : `Nhập nét nghĩa thứ ${idx + 1} (e.g. hợp đồng thuê mướn, sự biến động...)`
                              }
                              className={`w-full h-11 pr-8 bg-white hover:bg-white focus:bg-white rounded-xl text-xs font-semibold text-text-high-contrast border border-slate-200 focus:border-crimson-primary focus:ring-4 focus:ring-crimson-primary/10 transition-all outline-none ${
                                idx > 0 ? 'pl-16' : 'pl-10'
                              }`}
                              required={idx === 0}
                              autoFocus={idx > 0}
                            />
                            {meaningVal && (
                              <button
                                type="button"
                                onClick={() => handleUpdateMeaning(idx, '')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                title="Xóa trắng nội dung nghĩa"
                              >
                                <span className="material-symbols-outlined text-[16px]">cancel</span>
                              </button>
                            )}
                          </div>

                          {/* Nút dropdown thêm từ đồng nghĩa vào cuối mỗi nghĩa chung */}
                          <div className="relative shrink-0" data-synonym-dropdown>
                            <button
                              type="button"
                              onClick={(e) => handleToggleSynonymDropdown(idx, e)}
                              className={`h-11 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95 ${
                                activeSynonymDropdownIdx === idx
                                  ? 'bg-red-50 text-crimson-primary border-red-300 ring-2 ring-crimson-primary/15'
                                  : hasAnySynonym
                                  ? 'bg-white text-slate-700 border-slate-300 hover:border-red-200 hover:text-crimson-primary'
                                  : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-crimson-primary border-slate-200 hover:border-red-200'
                              }`}
                              title="Thêm từ có nghĩa tương đương hoặc từ đồng nghĩa"
                            >
                              <span className="material-symbols-outlined text-[17px] text-crimson-primary">
                                sync_alt
                              </span>
                              <span className="hidden sm:inline">Thêm từ đồng nghĩa</span>
                              <span
                                className={`material-symbols-outlined text-[16px] text-slate-400 transition-transform duration-200 ${
                                  activeSynonymDropdownIdx === idx ? 'rotate-180 text-crimson-primary' : ''
                                }`}
                              >
                                expand_more
                              </span>
                            </button>

                            {/* Dropdown Menu */}
                            {activeSynonymDropdownIdx === idx && (
                              <div className="absolute top-full right-0 mt-1.5 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 z-40 animate-in fade-in zoom-in-95 duration-150">
                                <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                  Chọn loại quan hệ từ vựng
                                </div>

                                {/* Option 2: Từ đồng nghĩa */}
                                <button
                                  type="button"
                                  onClick={() => handleSelectSynonymType(idx, 'synonym')}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-teal-50/70 flex items-start gap-2.5 transition-colors group cursor-pointer"
                                >
                                  <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                                    <span className="material-symbols-outlined text-[16px]">sync_alt</span>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-slate-800 group-hover:text-teal-800 flex items-center gap-1.5">
                                      <span>Từ đồng nghĩa</span>
                                      {itemObj.showSynonyms && (
                                        <span className="material-symbols-outlined text-teal-600 text-[14px]">
                                          check
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                      Từ đồng nghĩa hoàn toàn (Synonyms)
                                    </p>
                                  </div>
                                </button>

                                {/* Option 1: Từ có nghĩa tương đương */}
                                <button
                                  type="button"
                                  onClick={() => handleSelectSynonymType(idx, 'close_meaning')}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-amber-50/70 flex items-start gap-2.5 transition-colors group cursor-pointer border-t border-slate-100/80"
                                >
                                  <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                                    <span className="text-[19px] leading-none font-bold" aria-hidden="true">≈</span>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="text-xs font-bold text-slate-800 group-hover:text-amber-800 flex items-center gap-1.5">
                                      <span>Từ có nghĩa tương đương</span>
                                      {itemObj.showCloseMeanings && (
                                        <span className="material-symbols-outlined text-amber-600 text-[14px]">
                                          check
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                      Nét nghĩa gần tương đồng (e.g. lease, hire, rent)
                                    </p>
                                  </div>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Nút xóa nét nghĩa (Luôn hiển thị ở mọi nét nghĩa, vô hiệu hóa nếu chỉ còn 1 nghĩa) */}
                          {(() => {
                            const isOnlyOne = meanings.length <= 1;
                            return (
                              <button
                                type="button"
                                disabled={isOnlyOne}
                                onClick={() => !isOnlyOne && handleRemoveMeaning(idx)}
                                className={`w-11 h-11 flex items-center justify-center rounded-xl border shrink-0 shadow-2xs transition-all ${
                                  isOnlyOne
                                    ? 'bg-slate-50 text-slate-300 border-slate-200/70 cursor-not-allowed opacity-50 select-none'
                                    : 'bg-white hover:bg-red-50 text-slate-400 hover:text-crimson-primary border border-slate-200 hover:border-red-200 cursor-pointer active:scale-95'
                                }`}
                                title={
                                  isOnlyOne
                                    ? 'Tối thiểu phải có 1 nét nghĩa (không thể xóa)'
                                    : `Xóa nét nghĩa #${idx + 1}`
                                }
                                aria-label={
                                  isOnlyOne
                                    ? 'Nét nghĩa duy nhất không thể xóa'
                                    : `Xóa nét nghĩa #${idx + 1}`
                                }
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            );
                          })()}
                        </div>

                        {/* Hàng 3: Input cho Từ đồng nghĩa hoàn toàn (nếu được kích hoạt) */}
                        {itemObj.showSynonyms && (() => {
                          const currentTags = (itemObj.synonyms || '')
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const inputKey = `${idx}-synonyms`;
                          const inputValue = tagInputValues[inputKey] || '';

                          return (
                            <div className="flex flex-col gap-2 pl-2 sm:pl-3 pt-2 border-t border-slate-200/70 animate-in fade-in slide-in-from-top-1 duration-150">
<div className="flex items-center gap-2">
                              <span className="h-9 w-44 px-3 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200/80 shrink-0 flex items-center justify-center gap-1.5 shadow-2xs">
                                <span className="material-symbols-outlined text-[14px] text-teal-600">
                                  sync_alt
                                </span>
                                <span>Từ đồng nghĩa</span>
                              </span>
                              <div className="flex-1 min-w-0">
<div className="relative" data-word-autocomplete>
                                <div className="h-9 px-3 bg-white rounded-xl border border-teal-300/90 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/10 outline-none transition-all flex items-center gap-2 shadow-2xs">
<span className="material-symbols-outlined text-[17px] text-teal-500 shrink-0">search</span>
                                  {/* Ô nhập từ để tìm gợi ý */}
                                  <input
                                    type="text"
                                    value={inputValue}
                                    onFocus={(e) => {
                                      if (e.target.value.trim()) {
                                        setActiveWordAutocomplete({ idx, field: 'synonyms', query: e.target.value.trim() });
                                      }
                                    }}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setTagInputValues((prev) => ({ ...prev, [inputKey]: val }));
                                      setActiveWordAutocomplete({ idx, field: 'synonyms', query: val.trim() });
                                    }}
                                    onBlur={() => {
                                      if (inputValue.trim()) {
                                        handleAddTag(idx, 'synonyms', inputValue.trim());
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return;
                                      if (e.key === 'Enter' || e.key === ',') {
                                        e.preventDefault();
                                        if (inputValue.trim()) {
                                          handleAddTag(idx, 'synonyms', inputValue.trim());
                                        }
                                      } else if (e.key === 'Escape') {
                                        setActiveWordAutocomplete({ idx: null, field: null, query: '' });
                                      }
                                    }}
                                    placeholder="Tìm từ trong kho hoặc nhập từ mới rồi nhấn Enter..."
                                    className="flex-1 min-w-0 h-7 bg-transparent text-xs font-medium text-slate-800 placeholder-slate-400 outline-none"
                                  />
                                </div>

                                {/* Dropdown gợi ý từ vựng khi gõ Từ đồng nghĩa */}
                                {activeWordAutocomplete.idx === idx &&
                                  activeWordAutocomplete.field === 'synonyms' &&
                                  getWordSuggestions(activeWordAutocomplete.query).length > 0 && (
                                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-teal-200/90 rounded-2xl shadow-xl z-50 overflow-hidden py-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                                      <div className="px-3 py-1 text-[10px] font-bold text-teal-800 bg-teal-50/70 uppercase tracking-wider flex items-center justify-between border-b border-teal-100">
                                        <span className="flex items-center gap-1">
                                          <span className="material-symbols-outlined text-[13px] text-teal-600">
                                            lightbulb
                                          </span>
                                          <span>Gợi ý từ sổ từ của bạn</span>
                                        </span>
                                        <span className="text-[10px] font-normal text-teal-600">
                                          {getWordSuggestions(activeWordAutocomplete.query).length} từ khớp
                                        </span>
                                      </div>
                                      <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
                                        {getWordSuggestions(activeWordAutocomplete.query).map((sug) => (
                                          <button
                                            key={sug.id || sug.word}
                                            type="button"
                                            onMouseDown={(e) => {
                                              e.preventDefault();
                                              handleSelectWordSuggestion(idx, 'synonyms', sug.word);
                                            }}
                                            className="w-full text-left px-3 py-2 flex items-center justify-between hover:bg-teal-50/80 transition-colors cursor-pointer group"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <span className="font-bold text-xs text-slate-800 group-hover:text-teal-800 transition-colors">
                                                {sug.word}
                                              </span>
                                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100/70 text-teal-800 border border-teal-200/80 uppercase">
                                                {sug.pos || sug.forms?.[0]?.pos || 'v'}
                                              </span>
                                              <span className="text-[11px] text-slate-500 truncate max-w-[200px] sm:max-w-[280px]">
                                                {(sug.meaning || sug.meanings?.[0] || sug.forms?.[0]?.meaning || '').split(';')[0]}
                                              </span>
                                            </div>
                                            <span className="material-symbols-outlined text-[15px] text-teal-500 group-hover:text-teal-700 transition-colors shrink-0">
                                              add_circle
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                              </div>

</div>

                              <button
                                type="button"
                                onClick={() => handleRemoveMeaningField(idx, 'synonym')}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Đóng / Xóa mục từ đồng nghĩa này"
                              >
                                <span className="material-symbols-outlined text-[16px]">close</span>
                              </button>
</div>
{currentTags.length > 0 && (
<div className="flex flex-wrap items-center gap-2">
{/* Các thẻ viền xanh ngọc bao bọc từng từ đã chọn */}
                                  {currentTags.map((tag, tIdx) => (
                                    <span
                                      key={tIdx}
                                      className="inline-flex items-center gap-2 h-9 pl-3.5 pr-2 rounded-xl text-[13px] font-semibold bg-white text-slate-800 border border-slate-200 shadow-xs animate-in zoom-in-95 duration-150 shrink-0 group/tag"
                                    >
                                      {renderTagWord(tag)}
                                      {renderNewWordBadge('synonyms', tag)}
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveTag(idx, 'synonyms', tag)}
                                        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                        title={`Xóa "${tag}"`}
                                      >
                                        <span className="material-symbols-outlined text-[15px]">close</span>
                                      </button>
                                    </span>
                                  ))}
</div>
)}
{currentTags.some((t) => !isWordInStore(t) && t.toLowerCase() !== word.trim().toLowerCase()) && (
<p className="px-1 text-[11px] text-slate-400">Từ có nhãn từ loại chưa có trong kho, thẻ mới sẽ được tạo khi lưu.</p>
)}
                            </div>
                          );
                        })()}

                        {/* Hàng 2: Input cho Từ có nghĩa tương đương (nếu được kích hoạt) */}
                        {itemObj.showCloseMeanings && (() => {
                          const currentTags = (itemObj.closeMeanings || '')
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const inputKey = `${idx}-closeMeanings`;
                          const inputValue = tagInputValues[inputKey] || '';

                          return (
                            <div className="flex flex-col gap-2 pl-2 sm:pl-3 pt-2 border-t border-slate-200/70 animate-in fade-in slide-in-from-top-1 duration-150">
<div className="flex items-center gap-2">
                              <span className="h-9 w-44 px-3 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200/80 shrink-0 flex items-center justify-center gap-1.5 shadow-2xs">
                                <span className="text-[17px] text-amber-600 leading-none font-bold" aria-hidden="true">≈</span>
                                <span>Nghĩa tương đương</span>
                              </span>
                              <div className="flex-1 min-w-0">
<div className="relative" data-word-autocomplete>
                                <div className="h-9 px-3 bg-white rounded-xl border border-amber-300/90 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/10 transition-all flex items-center gap-2 shadow-2xs">
<span className="material-symbols-outlined text-[17px] text-amber-500 shrink-0">search</span>
                                  {/* Ô nhập từ để tìm gợi ý */}
                                  <input
                                    type="text"
                                    value={inputValue}
                                    onFocus={(e) => {
                                      if (e.target.value.trim()) {
                                        setActiveWordAutocomplete({ idx, field: 'closeMeanings', query: e.target.value.trim() });
                                      }
                                    }}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setTagInputValues((prev) => ({ ...prev, [inputKey]: val }));
                                      setActiveWordAutocomplete({ idx, field: 'closeMeanings', query: val.trim() });
                                    }}
                                    onBlur={() => {
                                      if (inputValue.trim()) {
                                        handleAddTag(idx, 'closeMeanings', inputValue.trim());
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return;
                                      if (e.key === 'Enter' || e.key === ',') {
                                        e.preventDefault();
                                        if (inputValue.trim()) {
                                          handleAddTag(idx, 'closeMeanings', inputValue.trim());
                                        }
                                      } else if (e.key === 'Escape') {
                                        setActiveWordAutocomplete({ idx: null, field: null, query: '' });
                                      }
                                    }}
                                    placeholder="Tìm từ trong kho hoặc nhập từ mới rồi nhấn Enter..."
                                    className="flex-1 min-w-0 h-7 bg-transparent text-xs font-medium text-slate-800 placeholder-slate-400 outline-none"
                                  />
                                </div>

                                {/* Dropdown gợi ý từ vựng khi gõ Nghĩa tương đương */}
                                {activeWordAutocomplete.idx === idx &&
                                  activeWordAutocomplete.field === 'closeMeanings' &&
                                  getWordSuggestions(activeWordAutocomplete.query).length > 0 && (
                                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-amber-200/90 rounded-2xl shadow-xl z-50 overflow-hidden py-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                                      <div className="px-3 py-1 text-[10px] font-bold text-amber-800 bg-amber-50/70 uppercase tracking-wider flex items-center justify-between border-b border-amber-100">
                                        <span className="flex items-center gap-1">
                                          <span className="material-symbols-outlined text-[13px] text-amber-600">
                                            lightbulb
                                          </span>
                                          <span>Gợi ý từ sổ từ của bạn</span>
                                        </span>
                                        <span className="text-[10px] font-normal text-amber-600">
                                          {getWordSuggestions(activeWordAutocomplete.query).length} từ khớp
                                        </span>
                                      </div>
                                      <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
                                        {getWordSuggestions(activeWordAutocomplete.query).map((sug) => (
                                          <button
                                            key={sug.id || sug.word}
                                            type="button"
                                            onMouseDown={(e) => {
                                              e.preventDefault();
                                              handleSelectWordSuggestion(idx, 'closeMeanings', sug.word);
                                            }}
                                            className="w-full text-left px-3 py-2 flex items-center justify-between hover:bg-amber-50/80 transition-colors cursor-pointer group"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <span className="font-bold text-xs text-slate-800 group-hover:text-amber-800 transition-colors">
                                                {sug.word}
                                              </span>
                                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100/70 text-amber-800 border border-amber-200/80 uppercase">
                                                {sug.pos || sug.forms?.[0]?.pos || 'v'}
                                              </span>
                                              <span className="text-[11px] text-slate-500 truncate max-w-[200px] sm:max-w-[280px]">
                                                {(sug.meaning || sug.meanings?.[0] || sug.forms?.[0]?.meaning || '').split(';')[0]}
                                              </span>
                                            </div>
                                            <span className="material-symbols-outlined text-[15px] text-amber-500 group-hover:text-amber-700 transition-colors shrink-0">
                                              add_circle
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                              </div>

</div>

                              <button
                                type="button"
                                onClick={() => handleRemoveMeaningField(idx, 'close_meaning')}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Đóng / Xóa mục nghĩa tương đương này"
                              >
                                <span className="material-symbols-outlined text-[16px]">close</span>
                              </button>
</div>
{currentTags.length > 0 && (
<div className="flex flex-wrap items-center gap-2">
{/* Các thẻ viền vàng bao bọc từng từ đã chọn */}
                                  {currentTags.map((tag, tIdx) => (
                                    <span
                                      key={tIdx}
                                      className="inline-flex items-center gap-2 h-9 pl-3.5 pr-2 rounded-xl text-[13px] font-semibold bg-white text-slate-800 border border-slate-200 shadow-xs animate-in zoom-in-95 duration-150 shrink-0 group/tag"
                                    >
                                      {renderTagWord(tag)}
                                      {renderNewWordBadge('closeMeanings', tag)}
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveTag(idx, 'closeMeanings', tag)}
                                        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                        title={`Xóa "${tag}"`}
                                      >
                                        <span className="material-symbols-outlined text-[15px]">close</span>
                                      </button>
                                    </span>
                                  ))}
</div>
)}
{currentTags.some((t) => !isWordInStore(t) && t.toLowerCase() !== word.trim().toLowerCase()) && (
<p className="px-1 text-[11px] text-slate-400">Từ có nhãn từ loại chưa có trong kho, thẻ mới sẽ được tạo khi lưu.</p>
)}
                            </div>
                          );
                        })()}

                        {/* Ví dụ (hàng trên) & Ghi chú (hàng dưới) cho nét nghĩa này */}
                        <div className="flex flex-col gap-3 pt-2 border-t border-slate-200/60">
                          {/* Cột 1: Các ví dụ cho nét nghĩa */}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px] text-teal-600">
                                  format_quote
                                </span>
                                <span>Ví dụ cho nét nghĩa {meanings.length > 1 ? `#${idx + 1}` : ''}</span>
                              </label>
                              <span className="text-[10px] text-slate-400 font-normal">Tùy chọn</span>
                            </div>
                            {getTextList(itemObj, 'exampleList', 'example').map((text, tIdx, list) => (
                              <div key={tIdx} className="relative">
                                <input
                                  type="text"
                                  value={text}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateMeaningTextList(idx, 'exampleList', 'example', (l) => l.map((t, i) => (i === tIdx ? val : t)));
                                  }}
                                  placeholder={
                                    tIdx > 0
                                      ? `Ví dụ cho nét nghĩa thứ ${tIdx + 1}...`
                                      : idx === 0
                                      ? 'e.g. They decided to hire a new marketing manager.'
                                      : `Nhập ví dụ minh họa cho nét nghĩa #${idx + 1}...`
                                  }
                                  className="w-full h-10 pl-3 pr-8 bg-white hover:bg-white focus:bg-white rounded-xl text-xs font-medium text-text-high-contrast border border-slate-200 focus:border-crimson-primary focus:ring-3 focus:ring-crimson-primary/10 transition-all outline-none"
                                />
                                {(text || list.length > 1) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateMeaningTextList(idx, 'exampleList', 'example', (l) =>
                                        l.length > 1 ? l.filter((_, i) => i !== tIdx) : ['']
                                      )
                                    }
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                    title={list.length > 1 ? 'Xóa ví dụ này' : 'Xóa nội dung'}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">cancel</span>
                                  </button>
                                )}
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => updateMeaningTextList(idx, 'exampleList', 'example', (l) => [...l, ''])}
                              className="self-start inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold text-slate-500 hover:text-crimson-primary hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px]">add</span>
                              <span>Thêm ví dụ</span>
                            </button>
                          </div>

                          {/* Cột 2: Các ghi chú cho nét nghĩa */}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-[15px] text-amber-600">
                                  sticky_note_2
                                </span>
                                <span>Ghi chú {meanings.length > 1 ? `#${idx + 1}` : ''}</span>
                              </label>
                              <span className="text-[10px] text-slate-400 font-normal">Tùy chọn</span>
                            </div>
                            {getTextList(itemObj, 'noteList', 'note').map((text, tIdx, list) => (
                              <div key={tIdx} className="relative">
                                <input
                                  type="text"
                                  value={text}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateMeaningTextList(idx, 'noteList', 'note', (l) => l.map((t, i) => (i === tIdx ? val : t)));
                                  }}
                                  placeholder={
                                    tIdx > 0
                                      ? `Ghi chú thứ ${tIdx + 1}...`
                                      : idx === 0
                                      ? 'e.g. Thuê người làm việc ngắn hạn, trả lương...'
                                      : `Nhập ghi chú cách dùng cho nét nghĩa #${idx + 1}...`
                                  }
                                  className="w-full h-10 pl-3 pr-8 bg-white hover:bg-white focus:bg-white rounded-xl text-xs font-medium text-text-high-contrast border border-slate-200 focus:border-crimson-primary focus:ring-3 focus:ring-crimson-primary/10 transition-all outline-none"
                                />
                                {(text || list.length > 1) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateMeaningTextList(idx, 'noteList', 'note', (l) =>
                                        l.length > 1 ? l.filter((_, i) => i !== tIdx) : ['']
                                      )
                                    }
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                    title={list.length > 1 ? 'Xóa ghi chú này' : 'Xóa nội dung'}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">cancel</span>
                                  </button>
                                )}
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => updateMeaningTextList(idx, 'noteList', 'note', (l) => [...l, ''])}
                              className="self-start inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-semibold text-slate-500 hover:text-crimson-primary hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px]">add</span>
                              <span>Thêm ghi chú</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              {/* Field 5: Danh sách bài đọc (chọn được nhiều danh sách) */}
              <div className="md:col-span-6 flex flex-col gap-1.5 relative" ref={readingListDropdownRef}>
                <label className="text-xs font-bold text-text-high-contrast flex items-center justify-between">
                  <span>Gán vào danh sách bài đọc</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    {selectedReadingLists.length > 0 ? `Đã chọn ${selectedReadingLists.length}` : 'Không bắt buộc, chọn được nhiều'}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setIsReadingListDropdownOpen((prev) => !prev)}
                  className={`w-full min-h-[46px] px-3.5 py-1.5 bg-white rounded-xl text-xs font-medium text-text-body border transition-all outline-none flex items-center justify-between gap-2 text-left cursor-pointer ${
                    isReadingListDropdownOpen
                      ? 'border-crimson-primary ring-4 ring-crimson-primary/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                    {selectedReadingLists.length === 0 ? (
                      <span className="text-slate-400 text-xs truncate">Chưa gán vào danh sách nào</span>
                    ) : (
                      selectedReadingLists.map((id) => {
                        const rl = readingLists.find((r) => String(r.id) === id);
                        const code = rl?.code || rl?.shortTitle || rl?.title || 'Danh sách';
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md border border-slate-300 bg-white text-[11px] font-bold text-slate-800"
                            title={rl?.title || code}
                          >
                            {code}
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleReadingList(id);
                              }}
                              className="w-4 h-4 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary"
                              title={`Bỏ khỏi ${code}`}
                            >
                              <span className="material-symbols-outlined text-[13px]">close</span>
                            </span>
                          </span>
                        );
                      })
                    )}
                  </div>
                  <span
                    className={`material-symbols-outlined text-slate-400 text-[20px] transition-transform duration-200 shrink-0 ${
                      isReadingListDropdownOpen ? 'rotate-180 text-crimson-primary' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>

                {isReadingListDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-[0_12px_28px_rgba(0,0,0,0.12)] border border-slate-200 max-h-72 overflow-y-auto py-1">
                    <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                      <span>Chọn một hoặc nhiều danh sách</span>
                      <div className="flex items-center gap-3">
                        {selectedReadingLists.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedReadingLists([])}
                            className="text-slate-500 hover:text-slate-900 font-bold"
                          >
                            Bỏ chọn tất cả
                          </button>
                        )}
                        {onOpenAddReadingListModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsReadingListDropdownOpen(false);
                              onOpenAddReadingListModal();
                            }}
                            className="text-crimson-primary hover:underline font-bold"
                          >
                            + Tạo list mới
                          </button>
                        )}
                      </div>
                    </div>

                    {readingLists.length === 0 ? (
                      <div className="p-3 text-center text-xs text-text-muted">Chưa có danh sách bài đọc nào.</div>
                    ) : (
                      readingLists.map((rl) => {
                        const isSelected = selectedReadingLists.includes(String(rl.id));
                        const code = rl.code || rl.shortTitle || 'LIST';
                        const title = rl.title || rl.fullTitle || '';
                        return (
                          <button
                            key={rl.id}
                            type="button"
                            onClick={() => toggleReadingList(rl.id)}
                            className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors text-xs select-none ${
                              isSelected ? 'bg-slate-50 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 overflow-hidden flex-1">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                  isSelected ? 'bg-crimson-primary border-crimson-primary text-white' : 'border-slate-300 bg-white'
                                }`}
                              >
                                {isSelected && <span className="material-symbols-outlined text-[12px]">check</span>}
                              </span>
                              <div className="flex flex-col overflow-hidden">
                                <div className="flex items-center gap-1.5 truncate">
                                  {rl.folderCode && (
                                    <span className="text-[10px] font-bold text-slate-500 shrink-0">{rl.folderCode} /</span>
                                  )}
                                  <span className="font-bold text-xs truncate">{code}</span>
                                </div>
                                {title && title !== code && (
                                  <span className="text-[11px] text-slate-400 truncate">{title}</span>
                                )}
                              </div>
                            </div>
                            {rl.count !== undefined && (
                              <span className="text-[10px] text-slate-400 font-normal shrink-0">{rl.count} từ</span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Field 6: Categories Dropdown */}
              <div className="md:col-span-6 flex flex-col gap-1.5 relative" ref={categoryDropdownRef}>
                <label className="text-xs font-bold text-text-high-contrast flex items-center justify-between">
                  <span>Chủ đề áp dụng (Topic Vocabulary)</span>
                  <span className="text-[11px] font-normal text-text-muted">
                    {selectedCategories.length > 0 ? `Đã chọn (${selectedCategories.length})` : 'Chọn chủ đề'}
                  </span>
                </label>

                {/* Dropdown Trigger Button */}
                <button
                  type="button"
                  onClick={() => setIsCategoryDropdownOpen((prev) => !prev)}
                  className={`w-full min-h-[46px] px-3.5 py-1.5 bg-slate-50/70 hover:bg-white focus:bg-white rounded-xl text-xs font-medium text-text-body border transition-all outline-none flex items-center justify-between gap-2 text-left cursor-pointer ${
                    isCategoryDropdownOpen
                      ? 'border-crimson-primary ring-4 ring-crimson-primary/10 bg-white'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 flex-wrap flex-1 overflow-hidden">
                    {selectedCategories.length === 0 ? (
                      <span className="text-slate-400 text-xs">-- Chọn chủ đề áp dụng --</span>
                    ) : (
                      selectedCategories.map((catName) => (
                        <span
                          key={catName}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-surface-crimson-subtle text-crimson-primary border border-border-crimson-tint/80 text-[11px] font-semibold"
                        >
                          <span>{catName}</span>
                        </span>
                      ))
                    )}
                  </div>
                  <span
                    className={`material-symbols-outlined text-slate-400 text-[20px] transition-transform duration-200 shrink-0 ${
                      isCategoryDropdownOpen ? 'rotate-180 text-crimson-primary' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>

                {/* Dropdown Menu */}
                {isCategoryDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-[0_12px_28px_rgba(0,0,0,0.12)] border border-slate-200/90 py-1.5 max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                    <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-500">Danh sách chủ đề (Topics)</span>
                      <div className="flex items-center gap-2">
                        {onOpenAddCategoryModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsCategoryDropdownOpen(false);
                              onOpenAddCategoryModal();
                            }}
                            className="text-crimson-primary hover:underline font-bold mr-1"
                          >
                            + Tạo mới
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedCategories(categories.map((c) => c.name))}
                          className="text-crimson-primary hover:underline font-semibold"
                        >
                          Chọn tất cả
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategories([])}
                          className="text-slate-500 hover:underline"
                        >
                          Bỏ chọn
                        </button>
                      </div>
                    </div>
                    <div className="divide-y divide-slate-50">
                      {categories.length === 0 ? (
                        <div className="p-3 text-center text-xs text-text-muted">
                          <p>Chưa có chủ đề nào.</p>
                          {onOpenAddCategoryModal && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsCategoryDropdownOpen(false);
                                onOpenAddCategoryModal();
                              }}
                              className="mt-1 text-crimson-primary font-bold hover:underline"
                            >
                              + Bấm vào đây để tạo
                            </button>
                          )}
                        </div>
                      ) : (
                        categories.map((cat) => {
                          const isSelected = selectedCategories.includes(cat.name);
                          return (
                            <label
                              key={cat.id}
                              className={`px-3.5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors text-xs select-none ${
                                isSelected
                                  ? 'bg-rose-50/50 hover:bg-rose-50/80 font-semibold text-text-high-contrast'
                                  : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleCategory(cat.name)}
                                className="w-4 h-4 rounded text-crimson-primary accent-crimson-primary border-slate-300 focus:ring-crimson-primary cursor-pointer"
                              />
                              <span 
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: cat.colorCode || '#E31E24' }}
                              />
                              <span className="flex-1">{cat.name}</span>
                              {cat.count !== undefined && (
                                <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full font-normal">
                                  {cat.count} từ
                                </span>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Field 7: Word Family Tags & Dropdown Search (Row riêng phía dưới) */}
              <div className="md:col-span-12 flex flex-col gap-1.5 relative" ref={familyDropdownRef}>
                <label className="text-xs font-bold text-text-high-contrast flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span>Gia đình từ (Word Family)</span>
                    <span className="text-[11px] font-normal text-text-muted">
                      (Tùy chọn - để trống nếu không thuộc gia đình từ nào)
                    </span>
                  </div>
                  <span className="text-[11px] font-normal text-text-muted">
                    {selectedRootWord ? 'Đã gán cụm từ' : 'Nhập từ đại diện & Enter'}
                  </span>
                </label>

                {/* Input box or Selected Chip */}
                <div
                  onClick={() => {
                    if (!selectedRootWord) {
                      setIsFamilyDropdownOpen(true);
                    }
                  }}
                  className={`min-h-[46px] p-2 bg-slate-50/70 rounded-xl border flex flex-wrap items-center gap-1.5 transition-all cursor-text ${
                    isFamilyDropdownOpen
                      ? 'border-crimson-primary bg-white ring-4 ring-crimson-primary/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {selectedRootWord ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-xs font-bold text-text-high-contrast border border-slate-200/90 shadow-2xs group hover:border-slate-300 transition-colors">
                        <span className="material-symbols-outlined text-[15px] text-crimson-primary">home</span>
                        <span className="text-crimson-primary font-bold">{selectedRootWord}</span>
                        {selectedWordFamilyId && (
                          <span className="text-[10px] font-medium text-text-muted bg-slate-100 px-1.5 py-0.2 rounded">
                            Đã liên kết
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveWordFamily();
                          }}
                          title="Bỏ chọn Word Family (để trống)"
                          className="text-slate-400 group-hover:text-crimson-primary hover:bg-slate-100 rounded p-0.5 transition-colors ml-0.5"
                        >
                          <span className="material-symbols-outlined text-[13px] block">close</span>
                        </button>
                      </span>

                      {companionVocabsToGroup.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                          <span className="material-symbols-outlined text-[14px] text-emerald-600">
                            group_add
                          </span>
                          <span>
                            Gom cùng: {companionVocabsToGroup.map((c) => c.word).join(', ')}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCompanionVocabsToGroup([]);
                            }}
                            title="Không gom các từ cũ này"
                            className="text-emerald-500 hover:text-emerald-800 rounded p-0.5 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[13px] block">close</span>
                          </button>
                        </span>
                      )}
                    </>
                  ) : (
                    <input
                      type="text"
                      value={wordFamilySearchInput}
                      onChange={(e) => {
                        setWordFamilySearchInput(e.target.value);
                        if (!isFamilyDropdownOpen) setIsFamilyDropdownOpen(true);
                      }}
                      onFocus={() => setIsFamilyDropdownOpen(true)}
                      onKeyDown={handleWordFamilyInputKeyDown}
                      placeholder="+ Nhập từ đại diện (ví dụ: account) hoặc tìm kiếm gia đình từ đang có..."
                      className="flex-1 min-w-[240px] bg-transparent text-xs px-2 py-1 outline-none text-text-high-contrast placeholder:text-slate-400"
                    />
                  )}
                </div>

                {/* GỢI Ý WORD FAMILY THÔNG MINH (1 CHẠM) — GIAO DIỆN GỌN SẠCH, KHÔNG DƯ TRỐNG */}
                {!selectedRootWord &&
                  dismissedSuggestionKey !== word.trim().toLowerCase() &&
                  (familySuggestions.matchedFamilies.length > 0 ||
                    familySuggestions.relatedUnassignedVocabs.length > 0) && (
                    <div className="mt-2.5 rounded-xl bg-white border border-slate-200/90 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.07)] overflow-hidden animate-in fade-in duration-150">
                      {/* Tình huống A: Khớp Word Family đã có sẵn */}
                      {familySuggestions.matchedFamilies.length > 0 && (
                        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="w-6 h-6 rounded-lg bg-surface-crimson-subtle text-crimson-primary flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[15px]">home</span>
                            </span>
                            <span className="text-xs font-semibold text-slate-600">
                              Khớp gia đình từ có sẵn:
                            </span>
                            {familySuggestions.matchedFamilies.slice(0, 2).map(({ family }) => {
                              const previewWords = (
                                family.memberVocabs?.map((m) => m.word) ||
                                family.words ||
                                []
                              ).slice(0, 3);
                              return (
                                <button
                                  key={family.id || family.rootWord}
                                  type="button"
                                  onClick={() => handleSelectFamily(family)}
                                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-900 text-slate-900 hover:text-white border border-slate-200 hover:border-slate-900 text-xs font-bold shadow-2xs transition-all cursor-pointer active:scale-95 group/sug"
                                >
                                  <span className="text-crimson-primary group-hover/sug:text-red-300">
                                    {family.rootWord}
                                  </span>
                                  {previewWords.length > 0 && (
                                    <span className="text-[11px] font-medium text-slate-400 group-hover/sug:text-slate-300">
                                      · {previewWords.join(', ')}
                                    </span>
                                  )}
                                  <span className="material-symbols-outlined text-[14px] text-slate-400 group-hover/sug:text-white">
                                    add
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => setDismissedSuggestionKey(word.trim().toLowerCase())}
                            className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            title="Ẩn gợi ý"
                          >
                            <span className="material-symbols-outlined text-[15px]">close</span>
                          </button>
                        </div>
                      )}

                      {/* Tình huống B: Phát hiện từ cùng họ chưa có family (vd: accountant <-> accounting) */}
                      {familySuggestions.relatedUnassignedVocabs.length > 0 && (() => {
                        const selectedCompanionCount =
                          familySuggestions.relatedUnassignedVocabs.filter(
                            ({ vocab: rv }) => !excludedCompanionIds[String(rv.id || rv.word)]
                          ).length;
                        const activeRootText = (
                          customSuggestedRoot || familySuggestions.suggestedRootWord
                        ).trim();

                        return (
                          <div
                            className={
                              familySuggestions.matchedFamilies.length > 0
                                ? 'border-t border-slate-100'
                                : ''
                            }
                          >
                            {/* Thanh tiêu đề + chỉnh gốc inline + nút hành động gọn về bên phải */}
                            <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="w-6 h-6 rounded-lg bg-surface-crimson-subtle text-crimson-primary flex items-center justify-center shrink-0">
                                  <span className="material-symbols-outlined text-[15px]">home</span>
                                </span>
                                <span className="text-xs font-bold text-slate-800">
                                  Gợi ý gom từ cùng họ
                                </span>
                                <span className="text-slate-300 select-none">·</span>
                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                                  <span className="font-medium">Gốc:</span>
                                  <input
                                    type="text"
                                    value={customSuggestedRoot}
                                    onChange={(e) => setCustomSuggestedRoot(e.target.value)}
                                    placeholder="root"
                                    className="w-24 px-1.5 py-0.5 rounded-md bg-white border border-slate-200 focus:border-crimson-primary text-xs font-extrabold text-crimson-primary outline-none transition-colors"
                                  />
                                </label>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={handleApplyCompanionSuggestion}
                                  disabled={!activeRootText}
                                  className="h-7 px-3 rounded-lg bg-slate-900 hover:bg-crimson-primary text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer active:scale-95 disabled:opacity-45"
                                >
                                  <span className="material-symbols-outlined text-[14px]">group_add</span>
                                  <span>
                                    {selectedCompanionCount > 0
                                      ? `Gom ${selectedCompanionCount + 1} từ vào "${activeRootText}"`
                                      : `Tạo cụm "${activeRootText}"`}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setDismissedSuggestionKey(word.trim().toLowerCase())}
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer"
                                  title="Bỏ qua gợi ý cho từ này"
                                >
                                  <span className="material-symbols-outlined text-[15px]">close</span>
                                </button>
                              </div>
                            </div>

                            {/* Hàng chip trực quan: từ hiện tại + các từ cùng họ tìm thấy */}
                            <div className="px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100/90 text-slate-700 text-xs font-bold border border-slate-200/70">
                                <span>{word.trim()}</span>
                                <span className="text-[10px] font-semibold text-slate-400">
                                  đang nhập
                                </span>
                              </span>

                              <span className="material-symbols-outlined text-[15px] text-slate-300 select-none">
                                add
                              </span>

                              {familySuggestions.relatedUnassignedVocabs.map(({ vocab: relVocab }) => {
                                const key = String(relVocab.id || relVocab.word);
                                const isChecked = !excludedCompanionIds[key];
                                const posLow = (relVocab.pos || '').toLowerCase();
                                const posBadgeCls =
                                  posLow === 'n'
                                    ? 'bg-pos-noun-bg text-pos-noun-text'
                                    : posLow === 'v'
                                    ? 'bg-pos-verb-bg text-pos-verb-text'
                                    : posLow === 'adj'
                                    ? 'bg-pos-adj-bg text-pos-adj-text'
                                    : posLow === 'adv'
                                    ? 'bg-pos-adv-bg text-pos-adv-text'
                                    : 'bg-slate-100 text-slate-600';

                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() =>
                                      setExcludedCompanionIds((prev) => ({
                                        ...prev,
                                        [key]: isChecked,
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all cursor-pointer ${
                                      isChecked
                                        ? 'bg-white border-slate-300 text-slate-900 font-bold shadow-2xs hover:border-crimson-primary/60'
                                        : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                                    }`}
                                    title={
                                      isChecked
                                        ? 'Bấm để bỏ chọn gom từ này'
                                        : 'Bấm để chọn gom từ này'
                                    }
                                  >
                                    <span
                                      className={`material-symbols-outlined text-[15px] ${
                                        isChecked ? 'text-emerald-600' : 'text-slate-300'
                                      }`}
                                    >
                                      {isChecked ? 'check_circle' : 'radio_button_unchecked'}
                                    </span>
                                    <span>{relVocab.word}</span>
                                    {relVocab.pos && (
                                      <span
                                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${posBadgeCls}`}
                                      >
                                        {relVocab.pos}
                                      </span>
                                    )}
                                    {relVocab.meaning && (
                                      <span className="text-[11px] font-normal text-slate-500 max-w-[160px] truncate">
                                        {relVocab.meaning}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                {/* Dropdown Menu when searching / adding word family */}
                {isFamilyDropdownOpen && !selectedRootWord && (
                  <div className="absolute top-full left-0 w-full max-w-2xl mt-1.5 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in duration-150">
                    <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-slate-100 max-h-[320px]">
                      {/* Left list: Existing word families matching search */}
                      <div className="sm:w-3/5 p-2 flex flex-col gap-1 overflow-y-auto max-h-[280px]">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center justify-between">
                          <span>Gia đình từ ({filteredWordFamilies.length})</span>
                          {wordFamilySearchInput.trim() && (
                            <span className="text-crimson-primary font-normal lowercase truncate max-w-[120px]">
                              "{wordFamilySearchInput.trim()}"
                            </span>
                          )}
                        </div>

                        {filteredWordFamilies.length === 0 ? (
                          <div className="px-3 py-3 text-center text-xs text-text-muted">
                            {wordFamilies.length === 0
                              ? 'Chưa có cụm Word Family nào trong hệ thống.'
                              : 'Không tìm thấy gia đình từ nào khớp.'}
                          </div>
                        ) : (
                          filteredWordFamilies.map((wf) => {
                            const isHovered = hoveredFamily?.id === wf.id;
                            const memberCount = wf.memberVocabs?.length || wf.words?.length || 0;
                            return (
                              <div
                                key={wf.id}
                                onMouseEnter={() => setHoveredFamily(wf)}
                                onClick={() => handleSelectFamily(wf)}
                                className={`px-2.5 py-2 rounded-lg cursor-pointer flex items-center justify-between text-xs transition-colors ${
                                  isHovered
                                    ? 'bg-surface-crimson-subtle text-crimson-primary font-bold'
                                    : 'hover:bg-slate-50 text-text-high-contrast'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 overflow-hidden">
                                  <span className="material-symbols-outlined text-[15px] text-crimson-primary shrink-0">
                                    home
                                  </span>
                                  <span className="truncate">{wf.rootWord}</span>
                                  <span className="text-[10px] font-medium text-text-muted bg-slate-100 px-1.5 py-0.2 rounded shrink-0">
                                    {memberCount} từ
                                  </span>
                                </div>
                                <span className="material-symbols-outlined text-[14px] text-slate-400">
                                  chevron_right
                                </span>
                              </div>
                            );
                          })
                        )}

                        {/* Option: Create new word family with typed word */}
                        {wordFamilySearchInput.trim() && (
                          <div
                            onClick={() => handleCreateNewFamily(wordFamilySearchInput.trim())}
                            className="mt-1 px-2.5 py-2 rounded-lg cursor-pointer bg-slate-50 hover:bg-surface-crimson-subtle border border-dashed border-slate-200 hover:border-crimson-primary/40 text-text-high-contrast hover:text-crimson-primary flex items-center gap-1.5 text-xs font-semibold transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px] text-crimson-primary">add_circle</span>
                            <span className="truncate">
                              Tạo gia đình từ mới: <strong className="text-crimson-primary font-bold">"{wordFamilySearchInput.trim()}"</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Right list: Preview of words in hovered family */}
                      <div className="sm:w-2/5 p-2.5 bg-slate-50/60 flex flex-col gap-1.5 overflow-y-auto max-h-[280px]">
                        {hoveredFamily ? (
                          <>
                            <div className="flex items-center justify-between pb-1 border-b border-slate-200/80">
                              <span className="text-[11px] font-bold text-crimson-primary uppercase truncate">
                                {hoveredFamily.rootWord}
                              </span>
                              <span className="text-[10px] font-semibold text-text-muted bg-white px-1.5 py-0.2 rounded border border-slate-200 shrink-0">
                                {hoveredFamily.memberVocabs?.length || hoveredFamily.words?.length || 0} từ
                              </span>
                            </div>

                            <span className="text-[10px] font-bold text-text-muted uppercase">Các từ trong family:</span>

                            <div className="flex flex-col gap-1">
                              {hoveredFamily.memberVocabs && hoveredFamily.memberVocabs.length > 0 ? (
                                hoveredFamily.memberVocabs.map((m) => (
                                  <div
                                    key={m.id || m.word}
                                    className="p-1.5 rounded-md bg-white border border-slate-200/80 text-[11px] shadow-2xs"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-bold text-text-high-contrast truncate">{m.word}</span>
                                      {m.pos && (
                                        <span className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase shrink-0 ${
                                          m.pos === 'v' ? 'bg-red-50 text-red-600' :
                                          m.pos === 'n' ? 'bg-blue-50 text-blue-600' :
                                          m.pos === 'adj' ? 'bg-emerald-50 text-emerald-600' :
                                          'bg-purple-50 text-purple-600'
                                        }`}>
                                          {m.pos}
                                        </span>
                                      )}
                                    </div>
                                    {m.meaning && (
                                      <p className="text-[10px] text-text-muted mt-0.5 line-clamp-1">
                                        {m.meaning}
                                      </p>
                                    )}
                                  </div>
                                ))
                              ) : hoveredFamily.words && hoveredFamily.words.length > 0 ? (
                                hoveredFamily.words.map((w, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded bg-white border border-slate-200 text-xs font-medium text-text-body"
                                  >
                                    {w}
                                  </span>
                                ))
                              ) : (
                                <p className="text-[10px] text-text-muted italic">Chưa có từ nào</p>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-center p-3 text-text-muted">
                            <span className="material-symbols-outlined text-xl text-slate-300 mb-1">touch_app</span>
                            <p className="text-[10px] leading-relaxed">
                              Rê chuột vào một gia đình từ để xem các từ đang có
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>


            </div>
          </div>
        </div>

          {/* ========================================================= */}
          {/* SECTION 2: DYNAMICALLY CONFIGURED BASED ON SECTION 1 POS  */}
          {/* ========================================================= */}
          <div className="flex flex-col gap-4">
            
            {/* Section 2 Header */}
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-surface-crimson-subtle text-crimson-primary text-xs font-bold flex items-center justify-center border border-border-crimson-tint/50">
                  2
                </span>
                <div>
                  <h3 className="font-headline font-bold text-sm text-text-high-contrast leading-tight">
                    {pos === 'v' && 'Cấu trúc Động từ: Pattern & Collocations'}
                    {pos === 'n' && 'Cấu trúc Danh từ: Tính đếm & Collocations'}
                    {pos === 'adj' && 'Cấu trúc Tính từ: Pattern & Collocations'}
                    {pos === 'adv' && 'Cấu trúc Trạng từ: Pattern & Collocations'}
                    {pos === 'phrasal_verb' && 'Cụm Phrasal Verb theo động từ gốc'}
                    {pos === 'idiom' && 'Cấu trúc Idioms (Thành ngữ / Cụm từ)'}
                    {pos === 'collocation' && 'Cấu trúc Collocation'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {pos === 'v' && 'Động từ xuất hiện mục Pattern cấu trúc ngữ pháp và Collocations cố định.'}
                    {pos === 'n' && 'Danh từ xuất hiện mục Tính đếm (Countability) và Collocations.'}
                    {pos === 'adj' && 'Tính từ xuất hiện mục Pattern cấu trúc và Collocations.'}
                    {pos === 'adv' && 'Trạng từ xuất hiện mục Pattern cấu trúc và Collocations.'}
                    {pos === 'phrasal_verb' && 'Mỗi Phrasal Verb là 1 thẻ độc lập và được tự động gom theo động từ gốc (vd: pick up, pick on, pick at → gốc pick).'}
                    {pos === 'idiom' && 'Thành ngữ / Cụm từ không cần cấu trúc thêm Pattern hay Collocation.'}
                    {pos === 'collocation' && 'Cụm từ phối hợp: gắn các từ khóa liên quan trong cụm để liên kết đối chiếu khi học.'}
                  </p>
                </div>
              </div>

              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${currentPosConfig.badgeColor}`}>
                {currentPosConfig.shortLabel}
              </span>
            </div>

            {/* CASE 1: IDIOMS (Không có gì cả) */}
            {pos === 'idiom' && (
              <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex items-start gap-4 animate-in fade-in duration-150">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-300/60 shadow-2xs">
                  <span className="material-symbols-outlined text-[26px]">auto_stories</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-amber-950">
                      Chế độ Idioms (Thành ngữ / Cụm từ hay)
                    </h4>
                    <span className="px-2 py-0.2 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-extrabold uppercase">
                      Lưu trực tiếp
                    </span>
                  </div>
                  <p className="text-xs text-amber-900/80 leading-relaxed">
                    Theo cấu hình của bạn, đối với <strong>Idioms (Thành ngữ / Cụm từ)</strong> sẽ <strong>không có mục Pattern hay Collocation</strong>.
                    Toàn bộ cụm từ và nét nghĩa chung đã được lưu trữ hoàn chỉnh tại <strong>Mục 1</strong>. Bạn có thể nhấn <strong>&quot;Lưu Từ Vựng&quot;</strong> ngay bây giờ!
                  </p>
                </div>
              </div>
            )}

            {/* CASE 2: PHRASAL VERB (Tự động nhận diện động từ gốc & đối chiếu các cụm cùng gốc trong kho) */}
            {pos === 'phrasal_verb' && (
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col gap-4 animate-in fade-in duration-150">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <span className="material-symbols-outlined text-[18px]">extension</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900">
                          {phrasalClusterPreview.rootVerb ? (
                            <>
                              Động từ gốc:{' '}
                              <span className="text-teal-700 font-extrabold">
                                {phrasalClusterPreview.rootVerb}
                              </span>
                            </>
                          ) : (
                            'Tự động gom cụm theo động từ gốc'
                          )}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                          Tự động vào mục Phrasal Verbs
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {phrasalClusterPreview.rootVerb
                          ? phrasalClusterPreview.siblings.length > 0
                            ? `Trong kho đã có ${phrasalClusterPreview.siblings.length} cụm Phrasal Verb khác cùng gốc "${phrasalClusterPreview.rootVerb}".`
                            : `Đây sẽ là cụm đầu tiên của gốc "${phrasalClusterPreview.rootVerb}". Các cụm như "${phrasalClusterPreview.rootVerb} up", "${phrasalClusterPreview.rootVerb} on"... sẽ tự động gom cùng nhau.`
                          : 'Nhập cụm động từ ở Mục 1 (ví dụ: pick up, pick on, pick at), hệ thống sẽ tự nhận diện động từ gốc và gom cụm.'}
                      </p>
                    </div>
                  </div>

                  {phrasalClusterPreview.baseVerbVocab && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 shrink-0">
                      <span className="px-1.5 py-0.2 rounded bg-crimson-primary text-white text-[9.5px] font-bold uppercase">
                        Verb
                      </span>
                      <span>
                        Đã có động từ gốc <strong>{phrasalClusterPreview.baseVerbVocab.word}</strong>
                      </span>
                    </span>
                  )}
                </div>

                {/* Danh sách đối chiếu các Phrasal Verb cùng gốc đã có trong kho */}
                {phrasalClusterPreview.siblings.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Đã có trong cụm &ldquo;{phrasalClusterPreview.rootVerb}&rdquo; ({phrasalClusterPreview.siblings.length})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {phrasalClusterPreview.siblings.map((sib) => {
                        const { prefix, verbPart, restPart } = splitPhrasalVerbDisplay(sib.phrase);
                        return (
                          <div
                            key={sib.key}
                            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 min-w-0"
                          >
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs truncate">
                                {prefix && <span className="text-slate-400">{prefix}</span>}
                                <span className="font-bold text-slate-900">{verbPart}</span>
                                {restPart && (
                                  <span className="font-extrabold text-teal-700"> {restPart}</span>
                                )}
                              </span>
                              {sib.meaning && (
                                <span className="text-[11px] text-slate-500 truncate">
                                  {sib.meaning}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Tương thích dữ liệu cũ: chỉ hiện nếu thẻ cũ có lưu synonyms riêng ngoài Mục 1 */}
                {Boolean(initialVocab) && synonyms.trim() && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3 border-t border-slate-100">
                    <span className="text-xs font-bold text-slate-700 shrink-0 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-teal-600">sync_alt</span>
                      <span>Từ đồng nghĩa (dữ liệu cũ):</span>
                    </span>
                    <input
                      type="text"
                      value={synonyms}
                      onChange={(e) => setSynonyms(e.target.value)}
                      placeholder="e.g. assume, depart, adopt..."
                      className="flex-1 h-9 px-3.5 bg-slate-50/70 hover:bg-white focus:bg-white rounded-xl text-xs font-medium text-slate-800 border border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/10 transition-all outline-none"
                    />
                  </div>
                )}

                {/* Tương thích dữ liệu cũ: chỉ hiện nếu đang sửa 1 thẻ cũ có nhiều cụm con trong forms */}
                {hasLegacyPhrasalGroupItems && (
                  <div className="pt-3 border-t border-slate-100 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Cụm con đã lưu trong thẻ cũ ({phrasalVerbs.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleAddPhrasalVerb}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[15px]">add</span>
                        <span>Thêm cụm</span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-2.5">
                      {phrasalVerbs.map((pv, pvIdx) => (
                        <div
                          key={pv.id}
                          className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-teal-800">
                              Cụm #{pvIdx + 1} {pv.phrase ? `· ${pv.phrase}` : ''}
                            </span>
                            {phrasalVerbs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeletePhrasalVerb(pv.id)}
                                className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition-colors cursor-pointer"
                                title="Xóa cụm con này"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={pv.phrase}
                              onChange={(e) => handleUpdatePhrasalVerb(pv.id, 'phrase', e.target.value)}
                              placeholder="Cụm Phrasal Verb..."
                              className="h-9 px-3 bg-white rounded-lg text-xs font-semibold text-teal-900 border border-slate-200 focus:border-teal-500 outline-none"
                            />
                            <input
                              type="text"
                              value={pv.note}
                              onChange={(e) => handleUpdatePhrasalVerb(pv.id, 'note', e.target.value)}
                              placeholder="Ghi chú ngữ cảnh..."
                              className="h-9 px-3 bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-teal-500 outline-none"
                            />
                          </div>
                          <input
                            type="text"
                            value={pv.example}
                            onChange={(e) => handleUpdatePhrasalVerb(pv.id, 'example', e.target.value)}
                            placeholder="Ví dụ thực tế..."
                            className="h-8 px-3 bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-teal-500 outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CASE 3: COLLOCATION (Từ khóa liên kết & Ngữ cảnh) */}
            {pos === 'collocation' && (
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col gap-4 animate-in fade-in duration-150">
                
                {/* Header Info Banner */}
                <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200/80 shadow-2xs">
                    <span className="material-symbols-outlined text-[20px]">link</span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <h4 className="text-xs font-bold text-slate-900">
                      Cấu trúc Collocation
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Lưu trữ cụm từ độc lập. Các từ khóa gốc trong cụm sẽ được đề xuất ngay dưới đây để liên kết 2 chiều khi học.
                    </p>
                  </div>
                </div>

                {/* TỪ KHÓA GỐC LIÊN QUAN (TARGET WORDS) */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Từ khóa gốc liên quan (Target Words):
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Tự động liên kết khi tra cứu từ đơn
                    </span>
                  </div>

                  {/* Khung chứa các từ khóa đã chọn & Ô nhập từ khóa tự do */}
                  <div className="min-h-10 p-2 rounded-xl bg-slate-50/70 border border-slate-200/90 flex flex-wrap items-center gap-1.5 focus-within:border-indigo-400 focus-within:bg-white transition-all">
                    {collocationKeywords.map((kw) => {
                      const details = getKeywordDetails(kw);
                      const isAnchor = (anchorWord || '').toLowerCase() === kw.toLowerCase();
                      return (
                        <span
                          key={kw}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border shadow-2xs transition-all ${
                            isAnchor
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-indigo-900 border-indigo-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setAnchorWord(isAnchor ? '' : kw)}
                            className="cursor-pointer flex items-center"
                            title={isAnchor ? 'Từ gốc chính' : 'Nhấn để đặt làm từ gốc chính'}
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              {isAnchor ? 'star' : 'star_outline'}
                            </span>
                          </button>
                          <span>{kw}</span>
                          {details?.posLabel && (
                            <span
                              className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase ${
                                isAnchor
                                  ? 'bg-white/20 text-white'
                                  : details.badgeColor || 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {details.posLabel}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveKeyword(kw)}
                            className={`w-4 h-4 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              isAnchor ? 'hover:bg-indigo-700 text-white' : 'hover:bg-slate-100 text-slate-400 hover:text-red-500'
                            }`}
                            title={`Xóa từ khóa "${kw}"`}
                          >
                            <span className="material-symbols-outlined text-[12px]">close</span>
                          </button>
                        </span>
                      );
                    })}

                    {/* Input to type extra custom keyword */}
                    <input
                      type="text"
                      value={customKeywordInput}
                      onChange={(e) => setCustomKeywordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return;
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomKeyword();
                        }
                      }}
                      placeholder={collocationKeywords.length === 0 ? "Gõ từ khóa & Enter..." : "+ Thêm từ khác..."}
                      className="flex-1 min-w-[130px] h-7 bg-transparent text-xs font-medium text-slate-800 placeholder-slate-400 outline-none"
                    />

                    {customKeywordInput.trim() && (
                      <button
                        type="button"
                        onClick={handleAddCustomKeyword}
                        className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        Thêm
                      </button>
                    )}
                  </div>

                  {/* ĐỀ XUẤT TỪ CỤM TỪ (SUGGESTIONS FROM PHRASE) */}
                  {scannedVocabDetails.length > 0 ? (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        <span>Đề xuất từ cụm từ:</span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          (Nhấn để chọn / bỏ chọn liên kết)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {scannedVocabDetails.map((item) => {
                          const isSelected = collocationKeywords.some(
                            (k) =>
                              k.toLowerCase() === item.matchedWord.toLowerCase() ||
                              k.toLowerCase() === item.token.toLowerCase()
                          );
                          return (
                            <button
                              key={item.token}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  handleRemoveKeyword(item.matchedWord);
                                } else {
                                  handleAddKeyword(item.matchedWord);
                                }
                              }}
                              className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border cursor-pointer active:scale-95 ${
                                isSelected
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-300 shadow-2xs font-bold'
                                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                {isSelected ? 'check' : 'add'}
                              </span>
                              <span>{item.matchedWord}</span>
                              {item.inStore && item.posLabel && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                                    isSelected
                                      ? 'bg-indigo-200/80 text-indigo-900'
                                      : item.badgeColor || 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  {item.posLabel}
                                </span>
                              )}
                              {item.inStore && (
                                <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5">
                                  <span className="material-symbols-outlined text-[12px]">inventory_2</span>
                                  <span>trong kho</span>
                                </span>
                              )}
                              {item.inStore && item.meaning && (
                                <span className="text-[10px] text-slate-400 font-normal hidden sm:inline max-w-[130px] truncate">
                                  - {item.meaning.split(';')[0]}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic pt-0.5">
                      Khi bạn nhập cụm từ tiếng Anh ở Mục 1, hệ thống sẽ tự động quét kho từ vựng và đề xuất các từ khóa gốc tại đây.
                    </p>
                  )}

                  {/* GỢI Ý GOM THẲNG COLLOCATION VÀO THẺ TỪ GỐC ĐÃ CÓ TRONG KHO */}
                  {onMergeCollocation && mergeableRootTargets.length > 0 && (
                    <div className="mt-2 pt-3 border-t border-slate-100 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <span className="material-symbols-outlined text-[16px] text-indigo-600">
                            call_merge
                          </span>
                          <span>Gom thẳng vào từ gốc đã có thay vì giữ thẻ riêng</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Không cần tạo thêm thẻ lẻ bên ngoài
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {mergeableRootTargets.map((target) => {
                          const isBusy = mergingTargetId === target.id;
                          return (
                            <button
                              key={target.id}
                              type="button"
                              disabled={Boolean(mergingTargetId)}
                              onClick={() => handleMergeDirectlyIntoRoot(target)}
                              className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <span
                                className={`material-symbols-outlined text-[15px] ${
                                  isBusy ? 'animate-spin' : ''
                                }`}
                              >
                                {isBusy ? 'progress_activity' : 'call_merge'}
                              </span>
                              <span>
                                {isBusy
                                  ? 'Đang gom...'
                                  : `Gom vào "${target.word}"`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* GHI CHÚ COLLOCATION (TÙY CHỌN) */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Ghi chú cấu trúc / Ngữ cảnh sử dụng (Tùy chọn):
                    </span>
                    <span className="text-[11px] text-slate-400">Không bắt buộc</span>
                  </div>
                  <input
                    type="text"
                    value={collocationNote}
                    onChange={(e) => setCollocationNote(e.target.value)}
                    placeholder="e.g. Đi với giới từ to/for, dùng trong văn phong học thuật..."
                    className="h-9 px-3.5 bg-slate-50/70 hover:bg-white focus:bg-white rounded-xl text-xs font-medium text-slate-800 border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none"
                  />
                </div>

              </div>
            )}

            {/* CASES 4, 5, 6, 7: V, N, ADJ, ADV */}
            {pos !== 'idiom' && pos !== 'phrasal_verb' && pos !== 'collocation' && (
              <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col gap-5">
                
                {/* --- COUNTABILITY BLOCK (Chỉ hiển thị cho NOUN) --- */}
                {pos === 'n' && (
                  <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-blue-600 text-[18px]">data_array</span>
                      <div>
                        <span className="text-xs font-bold text-text-high-contrast">
                          Tính đếm của Danh từ (Countability):
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Xác định danh từ là đếm được hay không đếm được trong tiếng Anh.
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex rounded-xl bg-white p-1 border border-blue-200/80 gap-1 shadow-2xs self-start sm:self-auto">
                      {[
                        { val: '[C]', label: 'Đếm được [C]' },
                        { val: '[U]', label: 'Không đếm được [U]' },
                        { val: '[C/U]', label: 'Cả hai [C/U]' },
                      ].map((c) => (
                        <button
                          key={c.val}
                          type="button"
                          onClick={() => setCountability(c.val)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            countability === c.val
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}


                {/* --- KHỐI PATTERN (Hiển thị cho VERB, ADJECTIVE, ADVERB - Ẩn đối với NOUN) --- */}
                {pos !== 'n' && (
                  <div className="flex flex-col gap-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-surface-crimson-subtle text-crimson-primary flex items-center justify-center border border-border-crimson-tint/60 shadow-2xs">
                          <span className="material-symbols-outlined text-[16px]">account_tree</span>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-text-high-contrast">
                              1. Mẫu Pattern cấu trúc (Grammar Patterns)
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {pos === 'v' && 'Các cấu trúc ngữ pháp như: + sth from sb, + to V, + sb into doing sth...'}
                            {pos === 'adj' && 'Các cấu trúc tính từ như: be adj to V, be adj that + clause, be adj about sth...'}
                            {pos === 'adv' && 'Các cấu trúc vị trí như: adv + V, V + adv, be + adv + adj...'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddPattern}
                        className="px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:border-crimson-primary text-xs font-bold text-crimson-primary shadow-2xs transition-all flex items-center gap-1 active:scale-[0.98] cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">add</span>
                        <span>Thêm Pattern</span>
                      </button>
                    </div>

                    {/* List of Patterns */}
                    <div className="flex flex-col gap-3 pt-1">
                      {patterns.map((pat, pIdx) => (
                        <div
                          key={pat.id}
                          className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex flex-col gap-3 hover:border-slate-300 transition-all"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold font-mono border border-slate-200/70">
                                Pattern #{pIdx + 1}
                              </span>
                              {pat.pattern && (
                                <span className="text-xs font-mono font-semibold text-crimson-primary">
                                  {pat.pattern}
                                </span>
                              )}
                              {pat.meaning && (
                                <span className="text-xs text-slate-500 font-medium truncate max-w-[340px]">
                                  — {pat.meaning}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeletePattern(pat.id)}
                              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-medium"
                              title="Xóa pattern này"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                              <span className="hidden sm:inline">Xóa</span>
                            </button>
                          </div>

                          {/* Row 1: Formula & Meaning */}
                          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                            <div className="md:col-span-2 flex flex-col gap-1">
                              <label className="text-[11px] font-bold text-text-high-contrast flex items-center justify-between">
                                <span>Mẫu Pattern cấu trúc</span>
                                <span className="text-[10px] text-slate-400 font-normal">Công thức</span>
                              </label>
                              <div className="relative">
                                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[15px]">
                                  account_tree
                                </span>
                                <input
                                  type="text"
                                  value={pat.pattern}
                                  onChange={(e) =>
                                    handleUpdatePattern(pat.id, 'pattern', e.target.value)
                                  }
                                  placeholder={
                                    pos === 'v'
                                      ? 'e.g. + sth from sb, + to V...'
                                      : pos === 'adj'
                                      ? 'e.g. be + adj + to V...'
                                      : 'e.g. adv + V...'
                                  }
                                  className="w-full h-9 pl-9 pr-3 bg-slate-50/70 hover:bg-white focus:bg-white rounded-lg text-xs font-mono font-semibold text-crimson-primary border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all outline-none"
                                />
                              </div>
                            </div>

                            <div className="md:col-span-3 flex flex-col gap-1">
                              <label className="text-[11px] font-bold text-text-high-contrast flex items-center justify-between">
                                <span>Nghĩa của Pattern này</span>
                                <span className="text-[10px] text-slate-400 font-normal">Bỏ trống sẽ dùng nghĩa ở Mục 1</span>
                              </label>
                              <div className="relative">
                                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[15px]">
                                  translate
                                </span>
                                <input
                                  type="text"
                                  value={pat.meaning}
                                  onChange={(e) =>
                                    handleUpdatePattern(pat.id, 'meaning', e.target.value)
                                  }
                                  placeholder={meaning ? `Mặc định: ${meaning}` : 'e.g. thuê, mướn dài hạn từ ai đó'}
                                  className="w-full h-9 pl-9 pr-3 bg-slate-50/70 hover:bg-white focus:bg-white rounded-lg text-xs font-semibold text-text-high-contrast border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all outline-none"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Row 2: Note & Example */}
                          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                            <div className="md:col-span-2 flex flex-col gap-1">
                              <label className="text-[11px] font-medium text-slate-500">
                                Ghi chú ngữ cảnh
                              </label>
                              <input
                                type="text"
                                value={pat.note}
                                onChange={(e) =>
                                  handleUpdatePattern(pat.id, 'note', e.target.value)
                                }
                                placeholder="e.g. Có hợp đồng pháp lý rõ ràng."
                                className="w-full h-8 px-3 bg-slate-50/50 hover:bg-white focus:bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all outline-none"
                              />
                            </div>

                            <div className="md:col-span-3 flex flex-col gap-1">
                              <label className="text-[11px] font-medium text-slate-500">
                                Ví dụ thực tế cho pattern này
                              </label>
                              <input
                                type="text"
                                value={pat.example}
                                onChange={(e) =>
                                  handleUpdatePattern(pat.id, 'example', e.target.value)
                                }
                                placeholder="e.g. They decided to lease the office space from a commercial developer."
                                className="w-full h-8 px-3 bg-slate-50/50 hover:bg-white focus:bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/10 transition-all outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      ))}

                      {patterns.length === 0 && (
                        <div className="py-4 px-3 rounded-lg border border-dashed border-slate-200 bg-white/60 text-center flex items-center justify-center gap-2 text-xs text-slate-400">
                          <span>Chưa có mẫu pattern nào.</span>
                          <button
                            type="button"
                            onClick={handleAddPattern}
                            className="text-crimson-primary font-bold hover:underline"
                          >
                            + Thêm pattern
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* --- KHỐI COLLOCATIONS (Hiển thị cho VERB, NOUN, ADJECTIVE, ADVERB) --- */}
                <div className="flex flex-col gap-3 p-4 rounded-xl bg-indigo-50/30 border border-indigo-100/90 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100/70 text-collocation-indigo flex items-center justify-center border border-indigo-200/50 shadow-2xs">
                        <span className="material-symbols-outlined text-[16px]">link</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-text-high-contrast">
                            {pos === 'n' ? 'Mục Collocations chuẩn (Cụm từ cố định)' : '2. Collocations chuẩn (Cụm từ cố định)'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Mỗi collocation là cụm từ đi kèm có nghĩa tiếng Việt riêng biệt.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddCollocation}
                      className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 hover:border-collocation-indigo text-xs font-bold text-collocation-indigo shadow-2xs transition-all flex items-center gap-1 active:scale-[0.98] cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      <span>Thêm Collocation</span>
                    </button>
                  </div>

                  {/* List of Collocations */}
                  <div className="flex flex-col gap-3 pt-1">
                    {collocations.map((col, cIdx) => {
                      const colDup = inlineCollocationDuplicates[col.id] || null;
                      const matchedStandalone =
                        col.linkedVocab ||
                        (!colDup &&
                          col.collocation &&
                          standaloneCollocationMap.get(normalizeCollocationPhrase(col.collocation))) ||
                        null;

                      return (
                      <div
                        key={col.id}
                        className={`p-3.5 sm:p-4 rounded-xl bg-white border shadow-2xs flex flex-col gap-3 transition-all ${
                          colDup
                            ? 'border-amber-300 ring-1 ring-amber-200/70'
                            : 'border-indigo-100 hover:border-indigo-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-collocation-indigo text-[11px] font-bold border border-indigo-200/70 shrink-0">
                              Collocation #{cIdx + 1}
                            </span>
                            {matchedStandalone && (
                              <button
                                type="button"
                                onClick={() => onPreviewVocab && onPreviewVocab(matchedStandalone)}
                                title={`Đã có thẻ Collocation độc lập "${matchedStandalone.word}" bên ngoài — bấm để xem nhanh`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
                              >
                                <span className="material-symbols-outlined text-[12px]">link</span>
                                <span>Đã có thẻ độc lập</span>
                              </button>
                            )}
                            {col.collocation && (
                              <span className="text-xs font-semibold text-collocation-indigo">
                                {col.collocation}
                              </span>
                            )}
                            {col.meaning && (
                              <span className="text-xs text-slate-500 font-medium truncate max-w-[340px]">
                                — {col.meaning}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {matchedStandalone && onEditLinkedVocab && (
                              <button
                                type="button"
                                onClick={() => onEditLinkedVocab(matchedStandalone)}
                                className="text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                                title={`Mở chỉnh sửa toàn bộ thẻ Collocation độc lập "${matchedStandalone.word}"`}
                              >
                                <span className="material-symbols-outlined text-[14px]">edit</span>
                                <span className="hidden sm:inline">Mở thẻ gốc</span>
                              </button>
                            )}
                            {!col.linkedVocabId && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCollocation(col.id)}
                                className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                                title="Xóa collocation này"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                                <span className="hidden sm:inline">Xóa</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Row 1: Collocation Text & Meaning */}
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                          <div className="md:col-span-2 flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-text-high-contrast flex items-center justify-between">
                              <span>Cụm Collocation</span>
                              <span className="text-[10px] text-slate-400 font-normal">Cụm từ</span>
                            </label>
                            <div className="relative">
                              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[15px]">
                                link
                              </span>
                              <input
                                type="text"
                                value={col.collocation}
                                onChange={(e) =>
                                  handleUpdateCollocation(col.id, 'collocation', e.target.value)
                                }
                                placeholder={
                                  pos === 'n'
                                    ? 'e.g. lease agreement, sign a lease...'
                                    : 'e.g. lease commercial space...'
                                }
                                className={`w-full h-9 pl-9 pr-3 bg-slate-50/70 hover:bg-white focus:bg-white rounded-lg text-xs font-semibold text-collocation-indigo border transition-all outline-none ${
                                  colDup
                                    ? 'border-amber-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10'
                                    : 'border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="md:col-span-3 flex flex-col gap-1">
                            <label className="text-[11px] font-bold text-text-high-contrast flex items-center justify-between">
                              <span>Nghĩa của Collocation này</span>
                              <span className="text-[10px] text-slate-400 font-normal">Bỏ trống sẽ dùng nghĩa ở Mục 1</span>
                            </label>
                            <div className="relative">
                              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[15px]">
                                translate
                              </span>
                              <input
                                type="text"
                                value={col.meaning}
                                onChange={(e) =>
                                  handleUpdateCollocation(col.id, 'meaning', e.target.value)
                                }
                                placeholder={meaning ? `Mặc định: ${meaning}` : 'e.g. hợp đồng thuê mướn tài sản (có cam kết)'}
                                className="w-full h-9 pl-9 pr-3 bg-slate-50/70 hover:bg-white focus:bg-white rounded-lg text-xs font-semibold text-text-high-contrast border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Cảnh báo trùng Collocation ngay bên trong dòng đang nhập */}
                        {colDup && (
                          <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-700 pt-0.5 animate-in fade-in">
                            <span className="material-symbols-outlined text-[15px] text-amber-600 shrink-0">
                              warning
                            </span>
                            {colDup.kind === 'same-form' && (
                              <span>
                                Cụm <span className="font-bold text-slate-900">&quot;{colDup.phrase}&quot;</span> bị trùng với{' '}
                                <span className="font-bold text-slate-900">Collocation #{colDup.firstIndex}</span> ở trên.
                              </span>
                            )}
                            {colDup.kind === 'standalone' && (
                              <>
                                <span>
                                  Cụm <span className="font-bold text-slate-900">&quot;{colDup.phrase}&quot;</span> đã có thẻ Collocation độc lập trong kho.
                                </span>
                                {onPreviewVocab && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewVocab(colDup.vocab)}
                                    className="font-bold text-slate-900 underline underline-offset-2 hover:text-crimson-primary cursor-pointer"
                                  >
                                    Xem chi tiết
                                  </button>
                                )}
                                {initialVocab?.id && onMergeCollocation && (
                                  <>
                                    <span className="text-slate-300">·</span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await onMergeCollocation(initialVocab, colDup.vocab);
                                        if (ok) handleDeleteCollocation(col.id);
                                      }}
                                      className="font-bold text-indigo-700 underline underline-offset-2 hover:text-indigo-900 cursor-pointer"
                                    >
                                      Gom thẻ lẻ vào từ này
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                            {colDup.kind === 'embedded' && (
                              <>
                                <span>
                                  Cụm <span className="font-bold text-slate-900">&quot;{colDup.phrase}&quot;</span> đã tồn tại trong thẻ{' '}
                                  <span className="font-bold text-slate-900">{colDup.hostVocab.word}</span>.
                                </span>
                                {onPreviewVocab && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewVocab(colDup.hostVocab)}
                                    className="font-bold text-slate-900 underline underline-offset-2 hover:text-crimson-primary cursor-pointer"
                                  >
                                    Xem thẻ &quot;{colDup.hostVocab.word}&quot;
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* Row 2: Note & Example */}
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                          <div className="md:col-span-2 flex flex-col gap-1">
                            <label className="text-[11px] font-medium text-slate-500">
                              Ghi chú ngữ cảnh
                            </label>
                            <input
                              type="text"
                              value={col.note}
                              onChange={(e) =>
                                handleUpdateCollocation(col.id, 'note', e.target.value)
                              }
                              placeholder="e.g. Thường đi với động từ sign, terminate, renew."
                              className="w-full h-8 px-3 bg-slate-50/50 hover:bg-white focus:bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none"
                            />
                          </div>

                          <div className="md:col-span-3 flex flex-col gap-1">
                            <label className="text-[11px] font-medium text-slate-500">
                              Ví dụ thực tế cho collocation này
                            </label>
                            <input
                              type="text"
                              value={col.example}
                              onChange={(e) =>
                                handleUpdateCollocation(col.id, 'example', e.target.value)
                              }
                              placeholder="e.g. Both parties signed a five-year commercial lease agreement."
                              className="w-full h-8 px-3 bg-slate-50/50 hover:bg-white focus:bg-white rounded-lg text-xs text-text-body border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 transition-all outline-none"
                            />
                          </div>
                        </div>
                      </div>
                      );
                    })}

                    {collocations.length === 0 && (
                      <div className="py-4 px-3 rounded-lg border border-dashed border-indigo-200 bg-white/60 text-center flex items-center justify-center gap-2 text-xs text-slate-400">
                        <span>Chưa có collocation nào.</span>
                        <button
                          type="button"
                          onClick={handleAddCollocation}
                          className="text-collocation-indigo font-bold hover:underline"
                        >
                          + Thêm collocation
                        </button>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )}

          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 sm:px-8 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-4 shrink-0">
          
          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 font-medium select-none">
              <span>Nhấn</span>
              <kbd className="inline-flex items-center px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200 font-mono text-[10px] font-semibold shadow-2xs">
                Ctrl + Enter
              </kbd>
              <span>để lưu</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-50 transition-colors"
            >
              Hủy
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-crimson-dark to-crimson-primary hover:brightness-105 active:scale-[0.98] text-white text-xs font-bold shadow-md shadow-crimson-primary/20 transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[18px]">check</span>
              <span>{initialVocab ? 'Cập Nhật Thay Đổi' : 'Lưu Từ Vựng'}</span>
            </button>
          </div>

        </div>

      </div>
    </div>

      {/* Modal Thông Báo / Cảnh Báo Form (Popup Center) */}
      <NotificationModal
        isOpen={modalAlert.isOpen}
        onClose={() => setModalAlert((prev) => ({ ...prev, isOpen: false }))}
        title={modalAlert.title}
        message={modalAlert.message}
        type={modalAlert.type}
        isAlertOnly={true}
        confirmText="Đã hiểu"
        zIndex="z-[70]"
      />
    </>
  );
}