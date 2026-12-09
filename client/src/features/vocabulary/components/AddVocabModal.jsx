import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import NotificationModal from '../../../components/NotificationModal';
import { resolveVocabRelations } from '../../../utils/vocabRelations';
import { toDisplayImageUrl } from '../../../utils/imageUrl';
import { getVocabNoteListIds } from '../../../utils/vocabLists';
import { fetchPhoneticAndAudio } from '../../../utils/phoneticUtils';
import { resolveWordPos, suggestBaseForm } from '../../../utils/posDetector';
import { speakVocabVoice, preloadVoice, getCanonicalVoiceUrl } from '../../../utils/voiceEngine';
import { commitActiveInputThen } from '../../../utils/submitShortcut';
import { findWordFamilySuggestionsForWord } from '../../../utils/wordFamilyMatcher';
import { getTopicIcon } from '../../../utils/topicIcons';
import {
  PHRASAL_PARTICLES,
  getSameRootPhrasalVerbs,
  normalizePhrasalKey,
  splitPhrasalVerbDisplay,
} from '../../../utils/phrasalVerbGrouper';
import {
  loadVocabDraft,
  saveVocabDraft,
  markVocabDraftOpenState,
  clearVocabDraft,
  formatDraftTime,
} from '../utils/vocabDraftStorage';
import { useMobileModalViewportRef, isTouchDevice } from '../../../hooks/useMediaQuery'; // [MOBILE]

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
    viLabel: 'Động từ',
    colorActive: 'bg-crimson-primary text-white border-crimson-primary shadow-[0_6px_16px_-4px_rgba(227,30,36,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-crimson-primary text-white border-crimson-primary',
    dotColor: 'bg-crimson-primary',
  },
  {
    id: 'n',
    label: 'Noun (Danh từ)',
    shortLabel: 'Noun',
    viLabel: 'Danh từ',
    colorActive: 'bg-blue-600 text-white border-blue-600 shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-blue-600 text-white border-blue-600',
    dotColor: 'bg-blue-600',
  },
  {
    id: 'adj',
    label: 'Adjective (Tính từ)',
    shortLabel: 'Adjective',
    viLabel: 'Tính từ',
    colorActive: 'bg-emerald-600 text-white border-emerald-600 shadow-[0_6px_16px_-4px_rgba(5,150,105,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-emerald-600 text-white border-emerald-600',
    dotColor: 'bg-emerald-600',
  },
  {
    id: 'adv',
    label: 'Adverb (Trạng từ)',
    shortLabel: 'Adverb',
    viLabel: 'Trạng từ',
    colorActive: 'bg-violet-600 text-white border-violet-600 shadow-[0_6px_16px_-4px_rgba(124,58,237,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-violet-600 text-white border-violet-600',
    dotColor: 'bg-violet-600',
  },
  {
    id: 'phrasal_verb',
    label: 'Phrasal Verb (Cụm động từ)',
    shortLabel: 'Phrasal Verb',
    viLabel: 'Cụm động từ',
    colorActive: 'bg-teal-600 text-white border-teal-600 shadow-[0_6px_16px_-4px_rgba(13,148,136,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-teal-600 text-white border-teal-600',
    dotColor: 'bg-teal-600',
  },
  {
    id: 'idiom',
    label: 'Idioms (Thành ngữ)',
    shortLabel: 'Idioms',
    viLabel: 'Thành ngữ',
    colorActive: 'bg-amber-600 text-white border-amber-600 shadow-[0_6px_16px_-4px_rgba(217,119,6,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-amber-600 text-white border-amber-600',
    dotColor: 'bg-amber-600',
  },
  {
    id: 'collocation',
    label: 'Collocation (Cụm từ phối hợp)',
    shortLabel: 'Collocation',
    viLabel: 'Cụm phối hợp',
    colorActive: 'bg-indigo-600 text-white border-indigo-600 shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)] font-bold',
    colorInactive: 'bg-white hover:bg-slate-50/90 text-slate-800 hover:text-slate-950 border-slate-200/90 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)] font-semibold',
    badgeColor: 'bg-indigo-600 text-white border-indigo-600',
    dotColor: 'bg-indigo-600',
  },
];

const IS_MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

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
  prefillWord = '',
  prefillContext = null,
  onClose,
  onSave,
  readingLists = [],
  categories = [],
  vocabList = [],
  wordFamilies = [],
  defaultCategory = null,
  defaultReadingList = null,
  defaultPos = null,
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
  // Từ loại người dùng chọn cho các thẻ sẽ được tạo mới, key: `${field}::${từ viết thường}`
  const [newRelatedPos, setNewRelatedPos] = useState({});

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
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [restoredDraftAt, setRestoredDraftAt] = useState(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState(null);
  const [hydrationTrigger, setHydrationTrigger] = useState(0);
  const isHydratedRef = useRef(false);
  const prevOpenSessionKeyRef = useRef(null);
  const latestDraftSnapshotRef = useRef(null);

  // Theo dõi trạng thái kết nối mạng thời gian thực để cảnh báo và không làm mất dữ liệu đang nhập
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let reconnectTimer = null;

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => setJustReconnected(false), 4000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, []);

  const lastFetchedWordRef = useRef('');
  // Ghi nhận người dùng đã tự tay chọn từ loại chưa để kết quả tra từ điển không ghi đè lựa chọn thủ công
  const userTouchedPosRef = useRef(false);
  const prefillContextRef = useRef(prefillContext);
  // Từ đang nhập và trạng thái mở modal mới nhất, để bỏ qua kết quả tra từ điển về muộn của từ khác
  const currentWordRef = useRef('');
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    currentWordRef.current = word;
    isOpenRef.current = isOpen;
    prefillContextRef.current = prefillContext;
  }, [word, isOpen, prefillContext]);

  // Auto-fetch phonetic IPA and human audio MP3 with multi-source fallback (hỗ trợ tách dấu cách cho cụm từ như "sewing machine")
  const fetchDictionaryData = async (wordToSearch) => {
    if (!hasPhonetic) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const query = (wordToSearch || word).trim();
    if (!query) return;

    setIsFetchingDict(true);
    try {
      const {
        phonetic: foundPhonetic,
        audio: foundAudio,
        partOfSpeechList: foundPosList = [],
      } = await fetchPhoneticAndAudio(query);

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
      // Tự động chọn từ loại chuẩn từ từ điển + ngữ cảnh 2 chiều + NLP compromise khi đang tạo mới và người dùng chưa tự chọn tay
      if (!initialVocab && !userTouchedPosRef.current && foundPosList.length > 0) {
        const bestPos = resolveWordPos(query, prefillContextRef.current, foundPosList);
        if (bestPos) {
          setPos(bestPos);
          if (bestPos === 'n') {
            setCountability((prev) => prev || '[C]');
          }
        }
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
        clearVocabDraft();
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

  const applyDraftData = useCallback((d) => {
    if (!d || typeof d !== 'object') return;
    setWord(typeof d.word === 'string' ? d.word : '');
    setPos(typeof d.pos === 'string' && d.pos ? d.pos : 'v');
    setPhonetic(typeof d.phonetic === 'string' ? d.phonetic : '');
    setAudioUrl(typeof d.audioUrl === 'string' ? d.audioUrl : '');
    setImageUrl(typeof d.imageUrl === 'string' ? d.imageUrl : '');
    setImagePreviewError(false);
    setCountability(typeof d.countability === 'string' && d.countability ? d.countability : '[C]');
    if (d.word && d.phonetic) {
      lastFetchedWordRef.current = d.word.trim().toLowerCase();
    } else {
      lastFetchedWordRef.current = '';
    }
    if (Array.isArray(d.meanings) && d.meanings.length > 0) {
      setMeanings(d.meanings);
    }
    setTagInputValues(d.tagInputValues && typeof d.tagInputValues === 'object' ? d.tagInputValues : {});
    setNewRelatedPos(d.newRelatedPos && typeof d.newRelatedPos === 'object' ? d.newRelatedPos : {});
    if (Array.isArray(d.selectedReadingLists)) {
      setSelectedReadingLists(d.selectedReadingLists.map(String));
    }
    if (Array.isArray(d.selectedCategories)) {
      setSelectedCategories(d.selectedCategories);
    }
    setSelectedWordFamilyId(d.selectedWordFamilyId ?? null);
    setSelectedRootWord(typeof d.selectedRootWord === 'string' ? d.selectedRootWord : '');
    setWordFamilySearchInput(typeof d.wordFamilySearchInput === 'string' ? d.wordFamilySearchInput : '');
    setSynonyms(typeof d.synonyms === 'string' ? d.synonyms : '');
    if (Array.isArray(d.patterns) && d.patterns.length > 0) {
      setPatterns(d.patterns);
    }
    if (Array.isArray(d.collocations) && d.collocations.length > 0) {
      setCollocations(d.collocations);
    }
    if (Array.isArray(d.phrasalVerbs) && d.phrasalVerbs.length > 0) {
      setPhrasalVerbs(d.phrasalVerbs);
    }
    setAnchorWord(typeof d.anchorWord === 'string' ? d.anchorWord : '');
    setCollocationKeywords(Array.isArray(d.collocationKeywords) ? d.collocationKeywords : []);
    setCustomKeywordInput(typeof d.customKeywordInput === 'string' ? d.customKeywordInput : '');
    setCollocationNote(typeof d.collocationNote === 'string' ? d.collocationNote : '');
  }, []);

  const resetCreateForm = useCallback(() => {
    lastFetchedWordRef.current = '';
    userTouchedPosRef.current = Boolean(defaultPos);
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
    setTagInputValues({});
    setNewRelatedPos({});
    setPhonetic('');
    setAudioUrl('');
    setImageUrl('');
    setImagePreviewError(false);
    setPos(defaultPos || 'v');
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
  }, [defaultCategory, defaultReadingList, defaultPos]);

  // Populate form if editing, or reset/restore draft if creating new
  useEffect(() => {
    if (!isOpen) {
      isHydratedRef.current = false;
      prevOpenSessionKeyRef.current = null;
      setSaveError('');
      setIsSaving(false);
      return;
    }

    const normalizedPrefillWord = typeof prefillWord === 'string' ? prefillWord.trim() : '';
    const sessionKey = initialVocab
      ? initialVocab.id
        ? `edit:${initialVocab.id}`
        : `prefill:${initialVocab.word || ''}`
      : normalizedPrefillWord
      ? `create-prefill:${normalizedPrefillWord}`
      : 'create';

    // Không reset lại form đang nhập khi readingLists/vocabList tải xong nền sau F5
    if (prevOpenSessionKeyRef.current === sessionKey) {
      return;
    }
    prevOpenSessionKeyRef.current = sessionKey;
    isHydratedRef.current = false;
    setSaveError('');

    const savedDraft = loadVocabDraft();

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

      const currentPos = initialVocab.pos || initialVocab.forms?.[0]?.pos || 'v';
      const isStandaloneCollocationOrPhrasal =
        currentPos === 'collocation' || currentPos === 'collocations' || currentPos === 'phrasal_verb';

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
              // Thẻ Collocation / Phrasal Verb độc lập lưu ví dụ chính của nét nghĩa vào forms[0].example -> KHÔNG được lọc bỏ
              if (!text || isStandaloneCollocationOrPhrasal) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.example || '').trim().toLowerCase() === clean
              );
            };

            const isPatternOrCollocationNote = (text) => {
              if (!text || isStandaloneCollocationOrPhrasal) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.note || '').trim().toLowerCase() === clean
              );
            };

            const fallbackPrimaryEx =
              idx === 0 && isStandaloneCollocationOrPhrasal
                ? (initialVocab.example || initialVocab.forms?.[0]?.example || '').trim()
                : '';
            const rawEx = (m.example || fallbackPrimaryEx || '').trim();
            const rawNt = (m.note || (typeof m.notes === 'string' ? m.notes : '') || '').trim();
            const cleanEx = isPatternOrCollocationExample(rawEx) ? '' : rawEx;
            const cleanNt = isPatternOrCollocationNote(rawNt) ? '' : rawNt;

            const filteredExList =
              Array.isArray(m.exampleList) && m.exampleList.length > 0
                ? cleanTextList(m.exampleList).filter((t) => !isPatternOrCollocationExample(t))
                : [];
            const filteredNtList =
              Array.isArray(m.noteList) && m.noteList.length > 0
                ? cleanTextList(m.noteList).filter((t) => !isPatternOrCollocationNote(t))
                : [];

            return {
              id: m.id || Date.now() + idx,
              text: m.text || m.meaning || '',
              example: cleanEx || filteredExList[0] || '',
              note: cleanNt || filteredNtList[0] || '',
              exampleList: filteredExList.length > 0 ? filteredExList : [cleanEx],
              noteList: filteredNtList.length > 0 ? filteredNtList : [cleanNt],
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
              if (!text || isStandaloneCollocationOrPhrasal) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.example || '').trim().toLowerCase() === clean
              );
            };

            const isPatternOrCollocationNote = (text) => {
              if (!text || isStandaloneCollocationOrPhrasal) return false;
              const clean = text.trim().toLowerCase();
              return (initialVocab.forms || []).some(
                (f) => (f.pattern || f.collocation || f.type === 'phrasal_verb') && (f.note || '').trim().toLowerCase() === clean
              );
            };

            const fallbackPrimaryEx =
              idx === 0 && isStandaloneCollocationOrPhrasal
                ? (initialVocab.example || initialVocab.forms?.[0]?.example || '').trim()
                : '';
            const rawEx = (typeof m === 'string' ? fallbackPrimaryEx : (m.example || fallbackPrimaryEx || '')).trim();
            const rawNt = typeof m === 'string' ? '' : (m.note || (typeof m.notes === 'string' ? m.notes : '') || '').trim();
            const cleanEx = isPatternOrCollocationExample(rawEx) ? '' : rawEx;
            const cleanNt = isPatternOrCollocationNote(rawNt) ? '' : rawNt;

            if (typeof m === 'string') {
              return {
                id: Date.now() + idx,
                text: m,
                example: cleanEx,
                note: '',
                exampleList: [cleanEx],
                noteList: [''],
                synonyms: idx === 0 ? fallbackSyn : '',
                closeMeanings: idx === 0 ? fallbackClose : '',
                showSynonyms: idx === 0 && !!fallbackSyn,
                showCloseMeanings: idx === 0 && !!fallbackClose,
              };
            }
            const filteredExList =
              Array.isArray(m.exampleList) && m.exampleList.length > 0
                ? cleanTextList(m.exampleList).filter((t) => !isPatternOrCollocationExample(t))
                : [];
            const filteredNtList =
              Array.isArray(m.noteList) && m.noteList.length > 0
                ? cleanTextList(m.noteList).filter((t) => !isPatternOrCollocationNote(t))
                : [];
            return {
              id: m.id || Date.now() + idx,
              text: m.text || m.meaning || '',
              example: cleanEx || filteredExList[0] || '',
              note: cleanNt || filteredNtList[0] || '',
              exampleList: filteredExList.length > 0 ? filteredExList : [cleanEx],
              noteList: filteredNtList.length > 0 ? filteredNtList : [cleanNt],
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
            ? parts.map((p, idx) => {
                const primaryEx =
                  idx === 0
                    ? (initialVocab.example || (isStandaloneCollocationOrPhrasal ? initialVocab.forms?.[0]?.example : '') || '').trim()
                    : '';
                const primaryNt =
                  idx === 0 ? (initialVocab.note || initialVocab.notes || '').trim() : '';
                return {
                  id: Date.now() + idx,
                  text: p,
                  example: primaryEx,
                  note: primaryNt,
                  exampleList: [primaryEx],
                  noteList: [primaryNt],
                  synonyms: idx === 0 ? fallbackSyn : '',
                  closeMeanings: idx === 0 ? fallbackClose : '',
                  showSynonyms: idx === 0 && !!fallbackSyn,
                  showCloseMeanings: idx === 0 && !!fallbackClose,
                };
              })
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

      // Nếu có bản nháp đang chỉnh sửa dở cho đúng thẻ từ này -> khôi phục lên trên
      if (
        initialVocab.id &&
        savedDraft &&
        savedDraft.mode === 'edit' &&
        String(savedDraft.editId) === String(initialVocab.id)
      ) {
        applyDraftData(savedDraft.data);
        setRestoredDraftAt(savedDraft.updatedAt || Date.now());
        setLastDraftSavedAt(savedDraft.updatedAt || Date.now());
        markVocabDraftOpenState(true);
      } else {
        setRestoredDraftAt(null);
        setLastDraftSavedAt(null);
      }
    } else if (normalizedPrefillWord) {
      // Mở form thêm mới có điền sẵn từ bôi đen từ bài đọc (vẫn giữ defaultReadingList, tự nhận diện từ loại theo ngữ cảnh + NLP, tự điền câu ngữ cảnh vào Ví dụ, tự tra phiên âm & kiểm tra trùng)
      resetCreateForm();
      setWord(normalizedPrefillWord);
      const instantPos = resolveWordPos(normalizedPrefillWord, prefillContext);
      if (instantPos) {
        setPos(instantPos);
      }
      const prefillSentence =
        typeof prefillContext?.sentence === 'string'
          ? prefillContext.sentence.replace(/\s+/g, ' ').trim()
          : '';
      if (
        prefillSentence &&
        prefillSentence.toLowerCase() !== normalizedPrefillWord.toLowerCase()
      ) {
        setMeanings((prev) =>
          prev.map((m, idx) =>
            idx === 0 ? { ...m, example: prefillSentence, exampleList: [prefillSentence] } : m
          )
        );
      }
      setRestoredDraftAt(null);
      setLastDraftSavedAt(null);
    } else if (savedDraft && savedDraft.mode === 'create') {
      // Khôi phục bản nháp thêm mới chưa lưu (sau F5, mất mạng hoặc đóng nhầm)
      resetCreateForm();
      applyDraftData(savedDraft.data);
      setRestoredDraftAt(savedDraft.updatedAt || Date.now());
      setLastDraftSavedAt(savedDraft.updatedAt || Date.now());
      markVocabDraftOpenState(true);
    } else {
      resetCreateForm();
      setRestoredDraftAt(null);
      setLastDraftSavedAt(null);
    }

    // Bật cờ auto-save sau khi hoàn tất nạp dữ liệu ban đầu
    const hydrateTimer = setTimeout(() => {
      isHydratedRef.current = true;
    }, 0);
    return () => clearTimeout(hydrateTimer);
  }, [isOpen, initialVocab, prefillWord, prefillContext, defaultCategory, defaultReadingList, applyDraftData, resetCreateForm, hydrationTrigger]);

  // Luôn giữ bản chụp mới nhất của form để flush tức thì khi F5 / đóng tab / đóng modal
  const isPrefillOnlyNew = Boolean(initialVocab && !initialVocab.id);
  const currentDraftMode = initialVocab?.id ? 'edit' : 'create';

  useLayoutEffect(() => {
    latestDraftSnapshotRef.current = {
      mode: currentDraftMode,
      editId: initialVocab?.id ? String(initialVocab.id) : null,
      editWord: initialVocab?.word || '',
      data: {
        word,
        pos,
        phonetic,
        audioUrl,
        imageUrl,
        countability,
        meanings,
        tagInputValues,
        newRelatedPos,
        selectedReadingLists,
        selectedCategories,
        selectedWordFamilyId,
        selectedRootWord,
        wordFamilySearchInput,
        synonyms,
        patterns,
        collocations: collocations.map((c) => ({
          id: c.id,
          collocation: c.collocation || '',
          meaning: c.meaning || '',
          example: c.example || '',
          note: c.note || '',
          linkedVocabId: c.linkedVocabId || null,
          origPhrase: c.origPhrase || null,
          origMeaning: c.origMeaning || null,
          origExample: c.origExample || null,
          origNote: c.origNote || null,
        })),
        phrasalVerbs,
        anchorWord,
        collocationKeywords,
        customKeywordInput,
        collocationNote,
      },
    };
  });

  // Tự động lưu nháp vào localStorage (debounce 250ms) mỗi khi người dùng gõ
  useEffect(() => {
    if (!isOpen || !isHydratedRef.current || isPrefillOnlyNew) return;
    const timer = setTimeout(() => {
      const snap = latestDraftSnapshotRef.current;
      if (!snap) return;
      const saved = saveVocabDraft({ ...snap, wasOpen: true });
      if (saved) {
        setLastDraftSavedAt(Date.now());
      } else {
        setLastDraftSavedAt(null);
        setRestoredDraftAt(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    isPrefillOnlyNew,
    word,
    pos,
    phonetic,
    audioUrl,
    imageUrl,
    countability,
    meanings,
    tagInputValues,
    newRelatedPos,
    selectedReadingLists,
    selectedCategories,
    selectedWordFamilyId,
    selectedRootWord,
    wordFamilySearchInput,
    synonyms,
    patterns,
    collocations,
    phrasalVerbs,
    anchorWord,
    collocationKeywords,
    customKeywordInput,
    collocationNote,
  ]);

  // Flush bản nháp ngay lập tức nếu người dùng bấm F5 / Cmd+R / tắt tab
  useEffect(() => {
    if (!isOpen || isPrefillOnlyNew) return undefined;
    const flushBeforeUnload = () => {
      const snap = latestDraftSnapshotRef.current;
      if (snap && isHydratedRef.current) {
        saveVocabDraft({ ...snap, wasOpen: true });
      }
    };
    window.addEventListener('beforeunload', flushBeforeUnload);
    window.addEventListener('pagehide', flushBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', flushBeforeUnload);
      window.removeEventListener('pagehide', flushBeforeUnload);
    };
  }, [isOpen, isPrefillOnlyNew]);

  // Đóng modal chủ động: vẫn giữ bản nháp nhưng đánh dấu wasOpen = false để F5 sau đó không tự bật lại
  const handleRequestClose = useCallback(() => {
    if (isSaving) return;
    if (!isPrefillOnlyNew && isHydratedRef.current && latestDraftSnapshotRef.current) {
      saveVocabDraft({ ...latestDraftSnapshotRef.current, wasOpen: false });
    }
    onClose();
  }, [isSaving, isPrefillOnlyNew, onClose]);

  const handleDiscardDraft = () => {
    clearVocabDraft();
    setRestoredDraftAt(null);
    setLastDraftSavedAt(null);
    setSaveError('');
    if (initialVocab?.id) {
      prevOpenSessionKeyRef.current = null;
      isHydratedRef.current = false;
      setHydrationTrigger((v) => v + 1);
    } else {
      resetCreateForm();
    }
  };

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
      // [MOBILE] Vuốt cuộn trên điện thoại không phát mousedown nên dropdown cứ nổi lơ lửng, chồng lên nội dung
      // đang cuộn. Đóng dropdown ngay khi ngón tay chạm vào vùng ngoài dropdown.
      document.addEventListener('touchstart', handleClickOutside, { passive: true });
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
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
          handleRequestClose();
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
    handleRequestClose,
  ]);

  // Handle POS switch in Section 1
  const handleSelectPos = (newPos) => {
    userTouchedPosRef.current = true;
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

  // Gợi ý dạng nguyên mẫu / số ít (vd: ideas -> idea, played -> play) khi thêm từ mới; mặc định vẫn giữ nguyên từ đang nhập nếu không chọn
  const baseFormSuggestion = useMemo(() => {
    if (initialVocab?.id) return '';
    return suggestBaseForm(word, pos);
  }, [initialVocab?.id, word, pos]);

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
            {/* [MOBILE] onTouchStart: chạm/vuốt ra ngoài trên điện thoại cũng đóng menu */}
            <span className="fixed inset-0 z-40" onMouseDown={() => setOpenNewPosMenu(null)} onTouchStart={() => setOpenNewPosMenu(null)} />
            <span
              role="listbox"
              className="absolute left-0 top-full mt-1.5 z-50 w-64 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 flex flex-col"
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
                    opt.id === currentPos ? 'bg-slate-100 font-bold text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotColor}`} />
                  <span className="flex-1 whitespace-nowrap">{opt.label}</span>
                  {opt.id === currentPos && (
                    <span className="material-symbols-outlined text-[14px] text-slate-600">check</span>
                  )}
                </button>
              ))}
            </span>
          </>
        )}
      </span>
    );
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (isSaving) return;
    setSaveError('');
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
        message: 'Vui lòng nhập từ vựng hoặc cụm từ tiếng Anh trước khi lưu.',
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
        title: 'Chưa nhập nghĩa',
        message: 'Vui lòng nhập ít nhất một nét nghĩa tiếng Việt trước khi lưu.',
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
      word: word.trim().toLowerCase(),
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

    // Lưu bản nháp an toàn trước khi gửi lên server để không mất dữ liệu nếu rớt mạng giữa chừng
    if (!isPrefillOnlyNew && latestDraftSnapshotRef.current) {
      saveVocabDraft({ ...latestDraftSnapshotRef.current, wasOpen: true });
    }

    setIsSaving(true);
    try {
      const saveResult = await onSave(newVocab, initialVocab?.id);
      if (saveResult && saveResult.ok === false) {
        setSaveError(
          saveResult.error ||
            'Không thể lưu lên máy chủ do mất kết nối mạng. Bản nháp vẫn được giữ nguyên trên máy — hãy thử lưu lại khi có mạng.'
        );
        return;
      }

      clearVocabDraft();
      setRestoredDraftAt(null);
      setLastDraftSavedAt(null);
      setSaveError('');
      resetCreateForm();
      onClose();
    } catch (err) {
      setSaveError(
        err?.message ||
          'Lưu từ vựng thất bại do lỗi mạng. Dữ liệu đang nhập vẫn được giữ an toàn trong bản nháp.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Luôn trỏ tới handleSubmit của lần render mới nhất (dùng cho Ctrl/Cmd + Enter)
  useLayoutEffect(() => {
    submitRef.current = handleSubmit;
  });

  // Helper info for current POS
  const currentPosConfig = POS_OPTIONS.find((p) => p.id === pos) || POS_OPTIONS[0];
  const showWordFamilyField =
    (pos !== 'idiom' && pos !== 'collocation' && pos !== 'phrasal_verb') || Boolean(selectedRootWord);

  // [MOBILE] Đồng bộ trực tiếp lớp phủ modal với visualViewport (0 re-render, không giật khi mở bàn phím hoặc chuyển ô)
  const modalOverlayRef = useMobileModalViewportRef(isOpen);
  const prevTouchInputRef = useRef(null);

  // [MOBILE] Giữ nguyên focus ô đang nhập để bàn phím iOS không bị tự đóng khi bấm chọn Từ loại / Danh sách / Chủ đề / Tính đếm
  const keepKeyboardOnTap = (action) => ({
    onMouseDown: (e) => e.preventDefault(),
    onTouchStart: () => {
      const active = document.activeElement;
      prevTouchInputRef.current =
        active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') ? active : null;
    },
    onClick: (e) => {
      const prevInput = prevTouchInputRef.current;
      prevTouchInputRef.current = null;
      action(e);
      if (prevInput && prevInput.isConnected) {
        prevInput.focus({ preventScroll: true });
      }
    },
  });

  if (!isOpen) return null;

  return (
    <>
    {/* [MOBILE] Lớp phủ tối luôn phủ kín màn hình; chỉ khung modal bám visualViewport qua ref (0 re-render), bỏ backdrop-blur nặng GPU trên mobile */}
    <div
      ref={modalOverlayRef}
      data-no-auto-focus-scroll="true"
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-sm max-sm:bg-slate-900/65 max-sm:backdrop-blur-none overflow-y-auto max-sm:p-2 max-sm:overflow-hidden max-sm:items-start"
    >
      <div className="relative w-full max-w-[1020px] bg-white rounded-2xl shadow-[0_24px_60px_-16px_rgba(15,23,42,0.32)] flex flex-col my-auto max-h-[92vh] overflow-hidden border border-slate-200/90 max-sm:my-0 max-sm:h-full max-sm:max-h-full">

        {/* Modal Header (chiều cao cố định trên mobile để không giật layout khi bật/tắt bàn phím) */}
        <div className="px-6 sm:px-8 py-4 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white shrink-0 max-sm:px-4 max-sm:py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 max-sm:w-9 max-sm:h-9 rounded-xl bg-crimson-primary text-white shadow-xs flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[21px] max-sm:text-[19px]">
                {initialVocab ? 'edit_note' : 'library_add'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-headline text-lg sm:text-xl max-sm:text-base font-extrabold text-slate-900 tracking-[-0.015em] truncate">
                  {initialVocab ? `Chỉnh sửa: ${initialVocab.word}` : 'Thêm từ vựng mới'}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 transition-colors duration-200 ${currentPosConfig.badgeColor}`}
                >
                  <span>{currentPosConfig.shortLabel}</span>
                  {word.trim() && (
                    <span className="hidden sm:inline max-w-[140px] truncate text-white/90 font-semibold">
                      · {word.trim()}
                    </span>
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate max-sm:hidden">
                Nhập từ vựng, nét nghĩa và các cấu trúc đi kèm.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <kbd className="[@media(hover:none)]:hidden hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-medium text-slate-500 bg-slate-100 rounded-md border border-slate-200">
              ESC
            </kbd>
            <button
              onClick={handleRequestClose}
              disabled={isSaving}
              className="touch-target w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
              type="button"
              title="Đóng cửa sổ (ESC)"
              aria-label="Đóng cửa sổ"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Thanh trạng thái mất mạng / vừa kết nối lại / đã khôi phục bản nháp */}
        {!isOnline && (
          <div className="px-6 sm:px-8 py-2.5 bg-amber-50 border-b border-amber-200/90 flex items-center gap-2 text-xs text-amber-950 shrink-0">
            <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0">wifi_off</span>
            <span className="font-medium">
              Mất kết nối mạng — nội dung bạn đang nhập vẫn tự động lưu nháp trên máy. Hãy bấm lưu lại khi có mạng.
            </span>
          </div>
        )}

        {isOnline && justReconnected && (
          <div className="px-6 sm:px-8 py-2 bg-slate-900 text-white flex items-center gap-2 text-xs shrink-0">
            <span className="material-symbols-outlined text-[16px] text-emerald-400 shrink-0">wifi</span>
            <span className="font-medium">Đã kết nối mạng trở lại — bạn có thể bấm lưu từ vựng ngay.</span>
          </div>
        )}

        {restoredDraftAt && (
          <div className="px-6 sm:px-8 py-2 bg-slate-100/90 border-b border-slate-200/80 flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 text-slate-700 min-w-0">
              <span className="material-symbols-outlined text-[16px] text-slate-500 shrink-0">history</span>
              <span className="truncate">
                Đã khôi phục bản nháp chưa lưu
                {formatDraftTime(restoredDraftAt) ? ` (lưu lúc ${formatDraftTime(restoredDraftAt)})` : ''}.
              </span>
            </div>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="text-xs font-semibold text-slate-600 hover:text-crimson-primary underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Xóa nháp
            </button>
          </div>
        )}

        {/* Scrollable Content Body */}
        {/* [MOBILE] flex-1 min-h-0: co giãn đúng phần còn lại giữa Header và Footer khi bàn phím bật, cuộn lên xuống thoải mái */}
        {/* [MOBILE] data-mobile-scroll-body: hook useMobileModalViewportRef cuộn ô đang nhập vào vùng nhìn thấy trong phần thân này */}
        <div
          data-mobile-scroll-body
          style={{ WebkitOverflowScrolling: 'touch' }}
          className="flex-1 min-h-0 px-6 sm:px-8 py-5 sm:py-6 max-sm:px-3.5 max-sm:py-4 overflow-y-auto overscroll-contain flex flex-col gap-5 sm:gap-6 bg-slate-50/85"
        >

          {/* ========================================================= */}
          {/* SECTION 1: THÔNG TIN CỐT LÕI (TỪ LOẠI, TỪ VỰNG, NGHĨA)    */}
          {/* ========================================================= */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-crimson-primary shrink-0">
                  menu_book
                </span>
                <h3 className="font-headline font-extrabold text-sm text-crimson-primary tracking-tight">
                  Thông tin cơ bản
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Trường có <span className="text-crimson-primary font-bold">*</span> là bắt buộc
              </span>
            </div>

            <div className="p-5 sm:p-6 max-sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-5 max-sm:gap-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">

                {/* 1. Chọn từ loại */}
                <div className="md:col-span-12 flex flex-col gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2">
                    <span>
                      Từ loại <span className="text-crimson-primary">*</span>
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 hidden sm:inline">
                      Chọn đúng từ loại để gợi ý cấu trúc phù hợp
                    </span>
                  </label>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {POS_OPTIONS.map((opt, optIdx) => {
                      const isActive = pos === opt.id;
                      const isLastOddMobile = optIdx === POS_OPTIONS.length - 1;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          {...keepKeyboardOnTap(() => handleSelectPos(opt.id))}
                          className={`px-2.5 py-2.5 max-sm:py-2 rounded-xl text-xs flex flex-col items-center justify-center text-center gap-0.5 border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                            isLastOddMobile ? 'max-sm:col-span-2' : ''
                          } ${isActive ? opt.colorActive : opt.colorInactive}`}
                        >
                          <span className="font-bold tracking-tight text-xs leading-tight">
                            {opt.shortLabel}
                          </span>
                          <span
                            className={`text-[10px] truncate max-w-full font-medium ${
                              isActive ? 'text-white/90' : 'text-slate-500'
                            }`}
                          >
                            {opt.viLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Khối tâm điểm: Từ vựng tiếng Anh & Phiên âm IPA */}
                <div className="md:col-span-12 p-4 max-sm:p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/90 grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4">
                  {/* 2. Từ vựng / Cụm từ tiếng Anh */}
                  <div className={`${hasPhonetic ? 'md:col-span-7' : 'md:col-span-12'} flex flex-col gap-1.5`}>
                    <label className="text-xs font-bold text-slate-900 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span>
                          Từ vựng tiếng Anh <span className="text-crimson-primary">*</span>
                        </span>
                      </span>
                      <span className="text-[11px] font-normal text-slate-500 truncate">
                        {pos === 'idiom'
                          ? 'vd: on cloud nine, a hot potato'
                          : pos === 'phrasal_verb'
                          ? 'vd: pick up, look after, get over'
                          : pos === 'collocation'
                          ? 'vd: expand the knowledge, make a decision'
                          : 'vd: lease, fluctuate, accountant'}
                      </span>
                    </label>
                    <div
                      className={`flex items-center gap-1.5 w-full h-12 pl-3.5 pr-2.5 bg-white rounded-xl border shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all ${
                        exactDuplicateMatch || embeddedCollocationDuplicateMatch
                          ? 'border-amber-400 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/20'
                          : 'border-slate-300/90 hover:border-slate-400 focus-within:border-crimson-primary focus-within:ring-2 focus-within:ring-crimson-primary/20'
                      }`}
                    >
                      <div className="relative flex-1 min-w-0 h-full flex items-center">
                        <input
                          type="text"
                          value={word}
                          maxLength={150} // [INPUT] trùng giới hạn server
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
                              ? 'Nhập cụm động từ (vd: pick up, look after)...'
                              : pos === 'collocation'
                              ? 'Nhập cụm collocation (vd: make a decision)...'
                              : 'Nhập từ vựng tiếng Anh...'
                          }
                          className="w-full h-full bg-transparent font-headline text-base sm:text-lg font-extrabold tracking-tight text-slate-950 placeholder:font-body placeholder:text-sm placeholder:text-slate-400 placeholder:font-normal outline-none"
                          required
                          autoFocus={!isTouchDevice()}
                        />
                        {baseFormSuggestion && (
                          <div className="pointer-events-none absolute inset-0 flex items-center overflow-hidden">
                            <span
                              aria-hidden="true"
                              className="invisible whitespace-pre font-headline text-base sm:text-lg font-extrabold tracking-tight"
                            >
                              {word}
                            </span>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setWord(baseFormSuggestion);
                                setPhonetic('');
                                setAudioUrl('');
                                lastFetchedWordRef.current = '';
                              }}
                              title={`Đổi sang "${baseFormSuggestion}"`}
                              className="pointer-events-auto relative z-10 ml-2 inline-flex items-center gap-1 font-headline text-base sm:text-lg font-semibold tracking-tight text-slate-400 hover:text-slate-600 transition-colors cursor-pointer whitespace-nowrap select-none"
                            >
                              <span>→</span>
                              <span>{baseFormSuggestion}</span>
                            </button>
                          </div>
                        )}
                      </div>
                      {word && (
                        <button
                          type="button"
                          onClick={() => {
                            setWord('');
                            setPhonetic('');
                            setAudioUrl('');
                            lastFetchedWordRef.current = '';
                          }}
                          className="shrink-0 text-slate-400 hover:text-slate-600 p-1 cursor-pointer flex items-center justify-center"
                          title="Xóa từ đang nhập"
                        >
                          <span className="material-symbols-outlined text-[17px]">cancel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 3. Phiên âm IPA & Audio (chỉ hiển thị cho Verb, Noun, Adjective, Adverb) */}
                  {hasPhonetic && (
                    <div className="md:col-span-5 flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-800 flex items-center justify-between gap-2">
                        <span>Phiên âm IPA</span>
                        {isFetchingDict ? (
                          <span className="text-[11px] font-semibold text-crimson-primary flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                            <span>Đang tra...</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-normal text-slate-500 truncate">
                            {audioUrl ? 'Đã có âm thanh' : 'Tự động hoặc nhập tay'}
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={phonetic}
                          maxLength={150} // [INPUT] trùng giới hạn server
                          onChange={(e) => setPhonetic(e.target.value)}
                          placeholder={isFetchingDict ? 'Đang lấy phiên âm...' : 'vd: /liːs/'}
                          className={`w-full h-12 pl-3.5 pr-28 bg-white rounded-xl text-sm font-mono font-semibold text-slate-800 placeholder:text-slate-400 placeholder:font-sans placeholder:text-xs placeholder:font-normal border shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all outline-none ${
                            isFetchingDict
                              ? 'border-crimson-primary/40'
                              : 'border-slate-300/90 hover:border-slate-400 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/20'
                          }`}
                        />
                        {isFetchingDict ? (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold flex items-center gap-1">
                            <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                            <span>Đang tra</span>
                          </div>
                        ) : audioUrl ? (
                          <button
                            type="button"
                            onPointerEnter={() => word.trim() && preloadVoice(word.trim())}
                            onClick={() => speakVocabVoice(word.trim())}
                            className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-crimson-primary text-white text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                            title="Nghe thử phát âm"
                          >
                            <span className="material-symbols-outlined text-[15px]">volume_up</span>
                            <span>Nghe thử</span>
                          </button>
                        ) : word.trim() ? (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {!phonetic && (
                              <button
                                type="button"
                                onClick={() => fetchDictionaryData(word)}
                                className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-0.5"
                                title="Tra phiên âm ngay"
                              >
                                <span className="material-symbols-outlined text-[13px]">search</span>
                                <span>Tra IPA</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onPointerEnter={() => word.trim() && preloadVoice(word.trim())}
                              onClick={() => speakVocabVoice(word.trim())}
                              className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-crimson-primary text-white text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                              title="Nghe thử phát âm"
                            >
                              <span className="material-symbols-outlined text-[14px]">volume_up</span>
                              <span>Nghe</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>

                {/* Cảnh báo trùng lặp thời gian thực */}
                {exactDuplicateMatch && (() => {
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
                    <div className="md:col-span-12 -mt-1.5 flex items-center gap-1.5 flex-wrap text-xs">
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
                          className="font-bold text-slate-900 underline underline-offset-2 hover:text-crimson-primary cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      )}
                      {!initialVocab && onLinkExisting && linkCount > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              clearVocabDraft();
                              onLinkExisting(dup, { listIds: listsToLink, categoryIds: categoryIdsToLink });
                            }}
                            className="font-bold text-crimson-primary underline underline-offset-2 hover:text-crimson-dark cursor-pointer"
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
                    <div className="md:col-span-12 -mt-1.5 flex items-center gap-1.5 flex-wrap text-xs">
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
                            onClick={() => {
                              clearVocabDraft();
                              onLinkExisting(host, { listIds: listsToLink, categoryIds: categoryIdsToLink });
                            }}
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
                  <div className="md:col-span-12 -mt-1.5 flex items-center">
                    <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5 leading-normal">
                      <span className="material-symbols-outlined text-[16px] shrink-0 text-blue-600">info</span>
                      <span>
                        Từ &quot;{word.trim()}&quot; đã có ở dạng {differentPosMatches.map((m) => m.posLabel || m.pos).join(', ')}. Bạn đang tạo thêm thẻ dạng {currentPosConfig.shortLabel}.
                      </span>
                    </p>
                  </div>
                )}

                {/* 4. Nghĩa của từ (đưa ngay dưới Từ vựng & Phiên âm theo đúng luồng nhập liệu) */}
                <div className="md:col-span-12 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-900 flex items-center gap-2">
                      <span>
                        Nghĩa của từ <span className="text-crimson-primary">*</span>
                      </span>
                      {meanings.length > 1 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-white tabular-nums">
                          {meanings.length} nét nghĩa
                        </span>
                      )}
                    </label>

                    <button
                      type="button"
                      onClick={handleAddMeaning}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-900 hover:text-white bg-white hover:bg-slate-900 border border-slate-300 hover:border-slate-900 shadow-2xs transition-colors cursor-pointer active:scale-[0.98]"
                      title="Thêm nét nghĩa khác cho từ này"
                    >
                      <span className="material-symbols-outlined text-[15px]">add</span>
                      <span>Thêm nét nghĩa</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-3">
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
                      const synonymCount =
                        (itemObj.synonyms ? itemObj.synonyms.split(',').filter((s) => s.trim()).length : 0) +
                        (itemObj.closeMeanings ? itemObj.closeMeanings.split(',').filter((s) => s.trim()).length : 0);
                      const hasAnySynonym = synonymCount > 0;

                      return (
                        <div
                          key={itemObj.id || idx}
                          className={`p-3.5 max-sm:p-3 rounded-2xl border transition-colors flex flex-col gap-3 ${
                            activeSynonymDropdownIdx === idx
                              ? 'bg-slate-50 border-slate-300'
                              : 'bg-slate-50/75 border-slate-200/85'
                          }`}
                        >
                          {/* Hàng 1: Ô nhập nghĩa + nút thêm từ đồng nghĩa + nút xóa (chỉ hiện khi >= 2 nét nghĩa) */}
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1 min-w-0">
                              <span
                                aria-hidden="true"
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-mono font-bold tracking-wide pointer-events-none select-none"
                              >
                                {idx > 0 ? `VI ${idx + 1}` : 'VI'}
                              </span>
                              <input
                                type="text"
                                value={meaningVal}
                                onChange={(e) => handleUpdateMeaning(idx, e.target.value)}
                                placeholder={
                                  idx === 0
                                    ? pos === 'v'
                                      ? 'vd: thuê, mướn tài sản (ngắn hạn hoặc dài hạn)'
                                      : pos === 'n'
                                      ? 'vd: nhân viên kế toán, hợp đồng thuê mướn'
                                      : pos === 'adj'
                                      ? 'vd: có trách nhiệm, đáng tin cậy'
                                      : pos === 'adv'
                                      ? 'vd: một cách đáng kể, rõ rệt'
                                      : pos === 'phrasal_verb'
                                      ? 'vd: đón ai đó, học lỏm, nhặt lên'
                                      : pos === 'collocation'
                                      ? 'vd: đưa ra quyết định, mở rộng kiến thức'
                                      : 'vd: cực kỳ vui sướng, hạnh phúc ngập tràn'
                                    : `Nhập nét nghĩa #${idx + 1}...`
                                }
                                className={`w-full h-11 pr-8 bg-white rounded-xl text-sm font-bold text-slate-900 placeholder:text-slate-400 placeholder:text-xs placeholder:font-normal border border-slate-300/85 hover:border-slate-400 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/20 transition-all outline-none shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                                  idx > 0 ? 'pl-14' : 'pl-11'
                                }`}
                                required={idx === 0}
                                autoFocus={idx > 0}
                              />
                              {meaningVal && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateMeaning(idx, '')}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                  title="Xóa nội dung nghĩa"
                                >
                                  <span className="material-symbols-outlined text-[15px]">cancel</span>
                                </button>
                              )}
                            </div>

                            {/* Dropdown thêm từ đồng nghĩa / nghĩa tương đương */}
                            <div className="relative shrink-0" data-synonym-dropdown>
                              <button
                                type="button"
                                onClick={(e) => handleToggleSynonymDropdown(idx, e)}
                                className={`h-11 px-3 max-sm:px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  activeSynonymDropdownIdx === idx
                                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                    : hasAnySynonym
                                    ? 'bg-white text-slate-900 border-slate-900 hover:bg-slate-50 shadow-2xs'
                                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                                }`}
                                title="Thêm từ đồng nghĩa hoặc nghĩa tương đương"
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  sync_alt
                                </span>
                                <span className="hidden sm:inline">Đồng nghĩa</span>
                                {hasAnySynonym && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none ${
                                      activeSynonymDropdownIdx === idx
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-900 text-white'
                                    }`}
                                  >
                                    {synonymCount}
                                  </span>
                                )}
                                <span
                                  className={`material-symbols-outlined text-[16px] transition-transform duration-200 ${
                                    activeSynonymDropdownIdx === idx
                                      ? 'rotate-180 text-white/80'
                                      : hasAnySynonym
                                      ? 'text-slate-600'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  expand_more
                                </span>
                              </button>

                              {activeSynonymDropdownIdx === idx && (
                                <div className="absolute top-full right-0 mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40">
                                  <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    Chọn loại liên kết
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleSelectSynonymType(idx, 'synonym')}
                                    className="w-full px-3 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 transition-colors cursor-pointer"
                                  >
                                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                                      <span className="material-symbols-outlined text-[16px]">sync_alt</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                        <span>Từ đồng nghĩa</span>
                                        {itemObj.showSynonyms && (
                                          <span className="material-symbols-outlined text-crimson-primary text-[14px]">
                                            check
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                        Các từ có nghĩa tương đồng hoàn toàn
                                      </p>
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleSelectSynonymType(idx, 'close_meaning')}
                                    className="w-full px-3 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 transition-colors cursor-pointer border-t border-slate-100"
                                  >
                                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                                      <span className="text-[17px] leading-none font-bold" aria-hidden="true">≈</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                        <span>Nghĩa tương đương</span>
                                        {itemObj.showCloseMeanings && (
                                          <span className="material-symbols-outlined text-crimson-primary text-[14px]">
                                            check
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                        Nét nghĩa gần nhau (vd: lease, hire, rent)
                                      </p>
                                    </div>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Chỉ hiển thị nút xóa khi có từ 2 nét nghĩa trở lên */}
                            {meanings.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMeaning(idx)}
                                className="w-11 h-11 flex items-center justify-center rounded-xl border bg-white hover:bg-slate-100 text-slate-400 hover:text-crimson-primary border-slate-200 hover:border-slate-300 transition-colors cursor-pointer shrink-0"
                                title={`Xóa nét nghĩa #${idx + 1}`}
                                aria-label={`Xóa nét nghĩa #${idx + 1}`}
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            )}
                          </div>

                          {/* Từ đồng nghĩa (nếu bật) */}
                          {itemObj.showSynonyms && (() => {
                            const currentTags = (itemObj.synonyms || '')
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const inputKey = `${idx}-synonyms`;
                            const inputValue = tagInputValues[inputKey] || '';

                            return (
                              <div className="flex flex-col gap-2 pt-2.5 border-t border-slate-200/70">
                                <div className="flex items-center gap-2">
                                  <span className="h-9 px-3 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 shrink-0 inline-flex items-center gap-1.5">
                                    <span className="material-symbols-outlined text-[14px] text-slate-500">
                                      sync_alt
                                    </span>
                                    <span>Từ đồng nghĩa</span>
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="relative" data-word-autocomplete>
                                      <div className="h-9 px-3 bg-white rounded-lg border border-slate-200 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 outline-none transition-all flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[16px] text-slate-400 shrink-0">search</span>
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
                                          placeholder="Tìm từ trong kho hoặc nhập mới rồi nhấn Enter..."
                                          className="flex-1 min-w-0 h-7 bg-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                                        />
                                      </div>

                                      {activeWordAutocomplete.idx === idx &&
                                        activeWordAutocomplete.field === 'synonyms' &&
                                        getWordSuggestions(activeWordAutocomplete.query).length > 0 && (
                                          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden py-1">
                                            <div className="px-3 py-1 text-[10px] font-bold text-slate-400 bg-slate-50 uppercase tracking-wider flex items-center justify-between border-b border-slate-100">
                                              <span>Gợi ý trong kho</span>
                                              <span className="tabular-nums">
                                                {getWordSuggestions(activeWordAutocomplete.query).length} từ
                                              </span>
                                            </div>
                                            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 max-lg:overscroll-contain max-lg:touch-pan-y">
                                              {getWordSuggestions(activeWordAutocomplete.query).map((sug) => (
                                                <button
                                                  key={sug.id || sug.word}
                                                  type="button"
                                                  onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    handleSelectWordSuggestion(idx, 'synonyms', sug.word);
                                                  }}
                                                  className="w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer group"
                                                >
                                                  <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-bold text-xs text-slate-900">
                                                      {sug.word}
                                                    </span>
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 uppercase">
                                                      {sug.pos || sug.forms?.[0]?.pos || 'v'}
                                                    </span>
                                                    <span className="text-[11px] text-slate-500 truncate max-w-[200px] sm:max-w-[280px]">
                                                      {(sug.meaning || sug.meanings?.[0] || sug.forms?.[0]?.meaning || '').split(';')[0]}
                                                    </span>
                                                  </div>
                                                  <span className="material-symbols-outlined text-[15px] text-slate-400 group-hover:text-slate-800 shrink-0">
                                                    add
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
                                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                    title="Đóng mục từ đồng nghĩa"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                  </button>
                                </div>

                                {currentTags.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {currentTags.map((tag, tIdx) => (
                                      <span
                                        key={tIdx}
                                        className="inline-flex items-center gap-2 h-8 pl-3 pr-1.5 rounded-lg text-xs font-semibold bg-white text-slate-800 border border-slate-200 shrink-0"
                                      >
                                        {renderTagWord(tag)}
                                        {renderNewWordBadge('synonyms', tag)}
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveTag(idx, 'synonyms', tag)}
                                          className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary hover:bg-slate-100 transition-colors cursor-pointer"
                                          title={`Xóa "${tag}"`}
                                        >
                                          <span className="material-symbols-outlined text-[14px]">close</span>
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {currentTags.some((t) => !isWordInStore(t) && t.toLowerCase() !== word.trim().toLowerCase()) && (
                                  <p className="text-[11px] text-slate-400">
                                    Từ chưa có trong kho sẽ được tạo thẻ mới khi lưu (bấm nhãn từ loại để đổi).
                                  </p>
                                )}
                              </div>
                            );
                          })()}

                          {/* Nghĩa tương đương (nếu bật) */}
                          {itemObj.showCloseMeanings && (() => {
                            const currentTags = (itemObj.closeMeanings || '')
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const inputKey = `${idx}-closeMeanings`;
                            const inputValue = tagInputValues[inputKey] || '';

                            return (
                              <div className="flex flex-col gap-2 pt-2.5 border-t border-slate-200/70">
                                <div className="flex items-center gap-2">
                                  <span className="h-9 px-3 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 shrink-0 inline-flex items-center gap-1.5">
                                    <span className="text-[15px] text-slate-500 leading-none font-bold" aria-hidden="true">≈</span>
                                    <span>Nghĩa tương đương</span>
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <div className="relative" data-word-autocomplete>
                                      <div className="h-9 px-3 bg-white rounded-lg border border-slate-200 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 transition-all flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[16px] text-slate-400 shrink-0">search</span>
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
                                          placeholder="Tìm từ trong kho hoặc nhập mới rồi nhấn Enter..."
                                          className="flex-1 min-w-0 h-7 bg-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                                        />
                                      </div>

                                      {activeWordAutocomplete.idx === idx &&
                                        activeWordAutocomplete.field === 'closeMeanings' &&
                                        getWordSuggestions(activeWordAutocomplete.query).length > 0 && (
                                          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden py-1">
                                            <div className="px-3 py-1 text-[10px] font-bold text-slate-400 bg-slate-50 uppercase tracking-wider flex items-center justify-between border-b border-slate-100">
                                              <span>Gợi ý trong kho</span>
                                              <span className="tabular-nums">
                                                {getWordSuggestions(activeWordAutocomplete.query).length} từ
                                              </span>
                                            </div>
                                            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 max-lg:overscroll-contain max-lg:touch-pan-y">
                                              {getWordSuggestions(activeWordAutocomplete.query).map((sug) => (
                                                <button
                                                  key={sug.id || sug.word}
                                                  type="button"
                                                  onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    handleSelectWordSuggestion(idx, 'closeMeanings', sug.word);
                                                  }}
                                                  className="w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer group"
                                                >
                                                  <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-bold text-xs text-slate-900">
                                                      {sug.word}
                                                    </span>
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 uppercase">
                                                      {sug.pos || sug.forms?.[0]?.pos || 'v'}
                                                    </span>
                                                    <span className="text-[11px] text-slate-500 truncate max-w-[200px] sm:max-w-[280px]">
                                                      {(sug.meaning || sug.meanings?.[0] || sug.forms?.[0]?.meaning || '').split(';')[0]}
                                                    </span>
                                                  </div>
                                                  <span className="material-symbols-outlined text-[15px] text-slate-400 group-hover:text-slate-800 shrink-0">
                                                    add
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
                                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                    title="Đóng mục nghĩa tương đương"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">close</span>
                                  </button>
                                </div>

                                {currentTags.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {currentTags.map((tag, tIdx) => (
                                      <span
                                        key={tIdx}
                                        className="inline-flex items-center gap-2 h-8 pl-3 pr-1.5 rounded-lg text-xs font-semibold bg-white text-slate-800 border border-slate-200 shrink-0"
                                      >
                                        {renderTagWord(tag)}
                                        {renderNewWordBadge('closeMeanings', tag)}
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveTag(idx, 'closeMeanings', tag)}
                                          className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary hover:bg-slate-100 transition-colors cursor-pointer"
                                          title={`Xóa "${tag}"`}
                                        >
                                          <span className="material-symbols-outlined text-[14px]">close</span>
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {currentTags.some((t) => !isWordInStore(t) && t.toLowerCase() !== word.trim().toLowerCase()) && (
                                  <p className="text-[11px] text-slate-400">
                                    Từ chưa có trong kho sẽ được tạo thẻ mới khi lưu (bấm nhãn từ loại để đổi).
                                  </p>
                                )}
                              </div>
                            );
                          })()}

                          {/* Ví dụ & Ghi chú xếp 2 cột gọn gàng trên desktop */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-slate-200/80">
                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-[15px] text-slate-500">
                                    format_quote
                                  </span>
                                  <span>Ví dụ {meanings.length > 1 ? `#${idx + 1}` : ''}</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => updateMeaningTextList(idx, 'exampleList', 'example', (l) => [...l, ''])}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-bold text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">add</span>
                                  <span>Thêm</span>
                                </button>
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
                                        ? `Ví dụ thứ ${tIdx + 1}...`
                                        : idx === 0
                                        ? 'vd: They decided to hire a new marketing manager.'
                                        : `Nhập ví dụ cho nét nghĩa #${idx + 1}...`
                                    }
                                    className="w-full h-10 pl-3 pr-8 bg-white rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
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
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                  <span className="material-symbols-outlined text-[15px] text-slate-500">
                                    sticky_note_2
                                  </span>
                                  <span>Ghi chú {meanings.length > 1 ? `#${idx + 1}` : ''}</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => updateMeaningTextList(idx, 'noteList', 'note', (l) => [...l, ''])}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-bold text-slate-600 hover:text-slate-950 hover:bg-slate-200/70 transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[13px]">add</span>
                                  <span>Thêm</span>
                                </button>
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
                                        ? 'vd: Thuê người làm việc ngắn hạn, trả lương...'
                                        : `Nhập ghi chú cho nét nghĩa #${idx + 1}...`
                                    }
                                    className="w-full h-10 pl-3 pr-8 bg-white rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 placeholder:font-normal border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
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
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* SECTION 2: PHÂN LOẠI & MINH HỌA (LIST, TOPIC, ẢNH, FAMILY)*/}
          {/* ========================================================= */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-crimson-primary shrink-0">
                  bookmarks
                </span>
                <h3 className="font-headline font-extrabold text-sm text-crimson-primary tracking-tight">
                  Phân loại &amp; Minh họa
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                {selectedReadingLists.length + selectedCategories.length > 0
                  ? `${selectedReadingLists.length} danh sách · ${selectedCategories.length} chủ đề`
                  : 'Tùy chọn bổ sung'}
              </span>
            </div>

            <div className="p-5 sm:p-6 max-sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">

                {/* 5. Danh sách bài đọc (đồng bộ kiểu dáng với Chủ đề) */}
                <div className="md:col-span-6 flex flex-col gap-1.5 relative" ref={readingListDropdownRef}>
                  <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Danh sách bài đọc</span>
                    {selectedReadingLists.length > 0 && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        Đã chọn {selectedReadingLists.length}
                      </span>
                    )}
                  </label>

                  <button
                    type="button"
                    {...keepKeyboardOnTap(() => setIsReadingListDropdownOpen((prev) => !prev))}
                    className={`w-full min-h-[40px] px-3 py-1.5 bg-white rounded-xl text-xs font-medium text-slate-700 border transition-all outline-none flex items-center justify-between gap-2 text-left cursor-pointer ${
                      isReadingListDropdownOpen
                        ? 'border-crimson-primary ring-2 ring-crimson-primary/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                      {selectedReadingLists.length === 0 ? (
                        <span className="text-slate-400 text-xs truncate">Chưa chọn danh sách</span>
                      ) : (
                        selectedReadingLists.map((id) => {
                          const rl = readingLists.find((r) => String(r.id) === id);
                          const code = rl?.code || rl?.shortTitle || rl?.title || 'Danh sách';
                          return (
                            <span
                              key={id}
                              className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md border border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-800"
                              title={rl?.title || code}
                            >
                              <span className="truncate max-w-[160px]">{code}</span>
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleReadingList(id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    toggleReadingList(id);
                                  }
                                }}
                                className="w-4 h-4 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary cursor-pointer"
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
                      className={`material-symbols-outlined text-slate-400 text-[18px] transition-transform duration-200 shrink-0 ${
                        isReadingListDropdownOpen ? 'rotate-180 text-crimson-primary' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </button>

                  {isReadingListDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.12)] border border-slate-200 max-h-72 overflow-y-auto py-1 max-lg:overscroll-contain max-lg:touch-pan-y">
                      <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                        <span>Chọn danh sách bài đọc</span>
                        <div className="flex items-center gap-3">
                          {selectedReadingLists.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedReadingLists([])}
                              className="text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
                            >
                              Bỏ chọn
                            </button>
                          )}
                          {onOpenAddReadingListModal && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsReadingListDropdownOpen(false);
                                onOpenAddReadingListModal();
                              }}
                              className="text-crimson-primary hover:underline font-semibold cursor-pointer"
                            >
                              + Tạo mới
                            </button>
                          )}
                        </div>
                      </div>

                      {readingLists.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">Chưa có danh sách bài đọc nào.</div>
                      ) : (
                        readingLists.map((rl) => {
                          const isSelected = selectedReadingLists.includes(String(rl.id));
                          const code = rl.code || rl.shortTitle || 'LIST';
                          const title = rl.title || rl.fullTitle || '';
                          return (
                            <button
                              key={rl.id}
                              type="button"
                              {...keepKeyboardOnTap(() => toggleReadingList(rl.id))}
                              className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors text-xs select-none cursor-pointer ${
                                isSelected ? 'bg-slate-50 text-slate-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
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
                                      <span className="text-[10px] font-semibold text-slate-400 shrink-0">{rl.folderCode} /</span>
                                    )}
                                    <span className="font-semibold text-xs truncate">{code}</span>
                                  </div>
                                  {title && title !== code && (
                                    <span className="text-[11px] text-slate-400 font-normal truncate">{title}</span>
                                  )}
                                </div>
                              </div>
                              {rl.count !== undefined && (
                                <span className="text-[10px] text-slate-400 font-normal shrink-0 tabular-nums">{rl.count} từ</span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* 6. Chủ đề (đồng bộ 100% kiểu dáng với Danh sách bài đọc, hỗ trợ nút × bỏ chọn) */}
                <div className="md:col-span-6 flex flex-col gap-1.5 relative" ref={categoryDropdownRef}>
                  <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Chủ đề</span>
                    {selectedCategories.length > 0 && (
                      <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                        Đã chọn {selectedCategories.length}
                      </span>
                    )}
                  </label>

                  <button
                    type="button"
                    {...keepKeyboardOnTap(() => setIsCategoryDropdownOpen((prev) => !prev))}
                    className={`w-full min-h-[40px] px-3 py-1.5 bg-white rounded-xl text-xs font-medium text-slate-700 border transition-all outline-none flex items-center justify-between gap-2 text-left cursor-pointer ${
                      isCategoryDropdownOpen
                        ? 'border-crimson-primary ring-2 ring-crimson-primary/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
                      {selectedCategories.length === 0 ? (
                        <span className="text-slate-400 text-xs truncate">Chưa chọn chủ đề</span>
                      ) : (
                        selectedCategories.map((catName) => {
                          const matchedCat = categories.find((c) => c.name === catName);
                          return (
                            <span
                              key={catName}
                              className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-md border border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-800"
                            >
                              <span
                                className="material-symbols-outlined text-[14px] shrink-0"
                                style={{ color: matchedCat?.colorCode || '#E31E24' }}
                              >
                                {getTopicIcon(matchedCat)}
                              </span>
                              <span className="truncate max-w-[160px]">{catName}</span>
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleCategory(catName);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleToggleCategory(catName);
                                  }
                                }}
                                className="w-4 h-4 rounded flex items-center justify-center text-slate-400 hover:text-crimson-primary cursor-pointer"
                                title={`Bỏ chủ đề ${catName}`}
                              >
                                <span className="material-symbols-outlined text-[13px]">close</span>
                              </span>
                            </span>
                          );
                        })
                      )}
                    </div>
                    <span
                      className={`material-symbols-outlined text-slate-400 text-[18px] transition-transform duration-200 shrink-0 ${
                        isCategoryDropdownOpen ? 'rotate-180 text-crimson-primary' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </button>

                  {isCategoryDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.12)] border border-slate-200 py-1 max-h-60 overflow-y-auto max-lg:overscroll-contain max-lg:touch-pan-y">
                      <div className="px-3.5 py-1.5 border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                        <span>Chọn chủ đề</span>
                        <div className="flex items-center gap-2.5">
                          {onOpenAddCategoryModal && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsCategoryDropdownOpen(false);
                                onOpenAddCategoryModal();
                              }}
                              className="text-crimson-primary hover:underline font-semibold cursor-pointer"
                            >
                              + Tạo mới
                            </button>
                          )}
                          {categories.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedCategories(categories.map((c) => c.name))}
                              className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                            >
                              Tất cả
                            </button>
                          )}
                          {selectedCategories.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedCategories([])}
                              className="text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
                            >
                              Bỏ chọn
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="divide-y divide-slate-50">
                        {categories.length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-400">
                            <p>Chưa có chủ đề nào.</p>
                            {onOpenAddCategoryModal && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCategoryDropdownOpen(false);
                                  onOpenAddCategoryModal();
                                }}
                                className="mt-1 text-crimson-primary font-semibold hover:underline cursor-pointer"
                              >
                                + Tạo chủ đề mới
                              </button>
                            )}
                          </div>
                        ) : (
                          categories.map((cat) => {
                            const isSelected = selectedCategories.includes(cat.name);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                {...keepKeyboardOnTap(() => handleToggleCategory(cat.name))}
                                className={`w-full px-3.5 py-2 flex items-center gap-2.5 text-left cursor-pointer transition-colors text-xs select-none ${
                                  isSelected
                                    ? 'bg-slate-50 font-semibold text-slate-900'
                                    : 'hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                    isSelected
                                      ? 'bg-crimson-primary border-crimson-primary text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {isSelected && <span className="material-symbols-outlined text-[12px]">check</span>}
                                </span>
                                <span
                                  className="material-symbols-outlined text-[16px] shrink-0"
                                  style={{ color: cat.colorCode || '#E31E24' }}
                                >
                                  {getTopicIcon(cat)}
                                </span>
                                <span className="flex-1 truncate">{cat.name}</span>
                                {cat.count !== undefined && (
                                  <span className="text-[10px] text-slate-400 font-normal shrink-0 tabular-nums">
                                    {cat.count} từ
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 7. Ảnh minh họa (chuyển xuống nhóm bổ sung, không ngắt luồng nhập nghĩa) */}
                <div className={`${showWordFamilyField ? 'md:col-span-6' : 'md:col-span-12'} flex flex-col gap-1.5`}>
                  <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span>Ảnh minh họa</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      Link ảnh hoặc Google Drive
                    </span>
                  </label>
                  <div className="flex items-start gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[17px] pointer-events-none">
                        image
                      </span>
                      <input
                        type="url"
                        value={imageUrl}
                        maxLength={2000} // [INPUT] trùng giới hạn server
                        onChange={(e) => {
                          setImageUrl(e.target.value);
                          setImagePreviewError(false);
                        }}
                        placeholder="https://..."
                        className="w-full h-10 pl-9 pr-8 bg-white rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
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
                          <span className="material-symbols-outlined text-[15px]">cancel</span>
                        </button>
                      )}
                    </div>
                    {toDisplayImageUrl(imageUrl) && !imagePreviewError && (
                      <img
                        src={toDisplayImageUrl(imageUrl)}
                        alt="Xem trước ảnh minh họa"
                        referrerPolicy="no-referrer"
                        onError={() => setImagePreviewError(true)}
                        className="w-16 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    )}
                  </div>
                  {imageUrl.trim() && !toDisplayImageUrl(imageUrl) && (
                    <p className="text-[11px] text-crimson-primary">Link phải bắt đầu bằng http:// hoặc https://</p>
                  )}
                  {toDisplayImageUrl(imageUrl) && imagePreviewError && (
                    <p className="text-[11px] text-crimson-primary">
                      Không tải được ảnh. Với Google Drive, hãy bật quyền xem cho bất kỳ ai có đường liên kết.
                    </p>
                  )}
                </div>

                {/* 8. Gia đình từ (chỉ hiện cho từ đơn: Verb, Noun, Adjective, Adverb) */}
                {showWordFamilyField && (
                  <div className="md:col-span-6 flex flex-col gap-1.5 relative" ref={familyDropdownRef}>
                    <label className="text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span>Word Family</span>
                      <span className="text-[11px] font-normal text-slate-400">
                        {selectedRootWord ? 'Đã gắn cụm từ' : 'Nhập từ gốc & Enter'}
                      </span>
                    </label>

                    <div
                      onClick={() => {
                        if (!selectedRootWord) {
                          setIsFamilyDropdownOpen(true);
                        }
                      }}
                      className={`min-h-[40px] px-3 py-1.5 bg-white rounded-xl border flex flex-wrap items-center gap-1.5 transition-all cursor-text ${
                        isFamilyDropdownOpen
                          ? 'border-crimson-primary ring-2 ring-crimson-primary/15'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {selectedRootWord ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-xs font-bold text-slate-900 border border-slate-200">
                            <span className="material-symbols-outlined text-[14px] text-crimson-primary">home</span>
                            <span>{selectedRootWord}</span>
                            {selectedWordFamilyId && (
                              <span className="text-[10px] font-medium text-slate-500">
                                · Đã liên kết
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveWordFamily();
                              }}
                              title="Bỏ chọn Word Family"
                              className="text-slate-400 hover:text-crimson-primary rounded p-0.5 transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[13px] block">close</span>
                            </button>
                          </span>

                          {companionVocabsToGroup.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold">
                              <span className="material-symbols-outlined text-[13px]">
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
                                className="text-white/70 hover:text-white rounded p-0.5 transition-colors cursor-pointer"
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
                          placeholder="Tìm hoặc nhập từ gốc (vd: account)..."
                          className="flex-1 min-w-[160px] bg-transparent text-xs outline-none text-slate-900 placeholder:text-slate-400"
                        />
                      )}
                    </div>

                    {/* Dropdown Word Family */}
                    {isFamilyDropdownOpen && !selectedRootWord && (
                      <div className="absolute top-full right-0 w-full sm:w-[520px] mt-1.5 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                        <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-slate-100 max-h-[300px]">
                          <div className="sm:w-3/5 p-2 flex flex-col gap-1 overflow-y-auto max-h-[280px] max-lg:overscroll-contain max-lg:touch-pan-y">
                            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                              <span>Word Family ({filteredWordFamilies.length})</span>
                              {wordFamilySearchInput.trim() && (
                                <span className="text-crimson-primary font-normal lowercase truncate max-w-[120px]">
                                  &quot;{wordFamilySearchInput.trim()}&quot;
                                </span>
                              )}
                            </div>

                            {filteredWordFamilies.length === 0 ? (
                              <div className="px-3 py-3 text-center text-xs text-slate-400">
                                {wordFamilies.length === 0
                                  ? 'Chưa có cụm Word Family nào.'
                                  : 'Không tìm thấy cụm phù hợp.'}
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
                                        ? 'bg-slate-100 text-slate-900 font-bold'
                                        : 'hover:bg-slate-50 text-slate-700'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 overflow-hidden">
                                      <span className="material-symbols-outlined text-[15px] text-crimson-primary shrink-0">
                                        home
                                      </span>
                                      <span className="truncate">{wf.rootWord}</span>
                                      <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0 tabular-nums">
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

                            {wordFamilySearchInput.trim() && (
                              <div
                                onClick={() => handleCreateNewFamily(wordFamilySearchInput.trim())}
                                className="mt-1 px-2.5 py-2 rounded-lg cursor-pointer bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 text-slate-800 flex items-center gap-1.5 text-xs font-semibold transition-colors"
                              >
                                <span className="material-symbols-outlined text-[15px] text-crimson-primary">add_circle</span>
                                <span className="truncate">
                                  Tạo cụm mới: <strong className="text-crimson-primary font-bold">&quot;{wordFamilySearchInput.trim()}&quot;</strong>
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="sm:w-2/5 p-2.5 bg-slate-50/70 flex flex-col gap-1.5 overflow-y-auto max-h-[280px] max-lg:overscroll-contain max-lg:touch-pan-y">
                            {hoveredFamily ? (
                              <>
                                <div className="flex items-center justify-between pb-1 border-b border-slate-200/80">
                                  <span className="text-[11px] font-bold text-slate-900 uppercase truncate">
                                    {hoveredFamily.rootWord}
                                  </span>
                                  <span className="text-[10px] font-semibold text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200 shrink-0 tabular-nums">
                                    {hoveredFamily.memberVocabs?.length || hoveredFamily.words?.length || 0} từ
                                  </span>
                                </div>

                                <div className="flex flex-col gap-1">
                                  {hoveredFamily.memberVocabs && hoveredFamily.memberVocabs.length > 0 ? (
                                    hoveredFamily.memberVocabs.map((m) => (
                                      <div
                                        key={m.id || m.word}
                                        className="p-1.5 rounded-md bg-white border border-slate-200/80 text-[11px]"
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="font-bold text-slate-900 truncate">{m.word}</span>
                                          {m.pos && (
                                            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 bg-slate-100 text-slate-600">
                                              {m.pos}
                                            </span>
                                          )}
                                        </div>
                                        {m.meaning && (
                                          <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                                            {m.meaning}
                                          </p>
                                        )}
                                      </div>
                                    ))
                                  ) : hoveredFamily.words && hoveredFamily.words.length > 0 ? (
                                    hoveredFamily.words.map((w, idx) => (
                                      <span
                                        key={idx}
                                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-xs font-medium text-slate-700"
                                      >
                                        {w}
                                      </span>
                                    ))
                                  ) : (
                                    <p className="text-[10px] text-slate-400 italic">Chưa có từ nào</p>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div className="h-full flex flex-col items-center justify-center text-center p-3 text-slate-400">
                                <span className="material-symbols-outlined text-xl text-slate-300 mb-1">touch_app</span>
                                <p className="text-[10px] leading-relaxed">
                                  Rê chuột vào một cụm để xem thành viên
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Gợi ý Word Family thông minh (full width bên dưới khi phát hiện từ cùng họ) */}
                {showWordFamilyField &&
                  !selectedRootWord &&
                  dismissedSuggestionKey !== word.trim().toLowerCase() &&
                  (familySuggestions.matchedFamilies.length > 0 ||
                    familySuggestions.relatedUnassignedVocabs.length > 0) && (
                    <div className="md:col-span-12 rounded-xl bg-slate-50 border border-slate-200/90 overflow-hidden">
                      {familySuggestions.matchedFamilies.length > 0 && (
                        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">home</span>
                            <span className="text-xs font-semibold text-slate-700">
                              Khớp Word Family có sẵn:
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
                                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-900 text-slate-900 hover:text-white border border-slate-200 hover:border-slate-900 text-xs font-bold transition-colors cursor-pointer group/sug"
                                >
                                  <span className="text-crimson-primary group-hover/sug:text-rose-300">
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
                                ? 'border-t border-slate-200/80'
                                : ''
                            }
                          >
                            <div className="px-3.5 py-2 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">home</span>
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
                                    className="w-24 px-2 py-0.5 rounded-md bg-white border border-slate-200 focus:border-crimson-primary text-xs font-bold text-slate-900 outline-none transition-colors"
                                  />
                                </label>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={handleApplyCompanionSuggestion}
                                  disabled={!activeRootText}
                                  className="h-7 px-3 rounded-lg bg-slate-900 hover:bg-crimson-primary text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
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
                                  title="Bỏ qua gợi ý"
                                >
                                  <span className="material-symbols-outlined text-[15px]">close</span>
                                </button>
                              </div>
                            </div>

                            <div className="px-3.5 py-2.5 flex flex-wrap items-center gap-2 bg-white">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold border border-slate-200">
                                <span>{word.trim()}</span>
                                <span className="text-[10px] font-medium text-slate-500">
                                  đang nhập
                                </span>
                              </span>

                              <span className="material-symbols-outlined text-[15px] text-slate-300 select-none">
                                add
                              </span>

                              {familySuggestions.relatedUnassignedVocabs.map(({ vocab: relVocab }) => {
                                const key = String(relVocab.id || relVocab.word);
                                const isChecked = !excludedCompanionIds[key];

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
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                                      isChecked
                                        ? 'bg-white border-slate-300 text-slate-900 font-semibold hover:border-slate-400'
                                        : 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                                    }`}
                                    title={isChecked ? 'Bỏ chọn gom từ này' : 'Chọn gom từ này'}
                                  >
                                    <span
                                      className={`material-symbols-outlined text-[15px] ${
                                        isChecked ? 'text-slate-900' : 'text-slate-300'
                                      }`}
                                    >
                                      {isChecked ? 'check_circle' : 'radio_button_unchecked'}
                                    </span>
                                    <span>{relVocab.word}</span>
                                    {relVocab.pos && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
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

              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* SECTION 3: CẤU TRÚC THEO TỪ LOẠI (Ẩn hoàn toàn với Idioms)*/}
          {/* ========================================================= */}
          {pos !== 'idiom' && (
            <div className="flex flex-col gap-2.5">
              {/* Section 3 Header */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-crimson-primary shrink-0">
                    {pos === 'phrasal_verb'
                      ? 'extension'
                      : pos === 'collocation'
                      ? 'link'
                      : 'hub'}
                  </span>
                  <h3 className="font-headline font-extrabold text-sm text-crimson-primary tracking-tight">
                    {pos === 'v' && 'Pattern & Collocation'}
                    {pos === 'n' && 'Tính đếm & Collocation'}
                    {pos === 'adj' && 'Pattern & Collocation'}
                    {pos === 'adv' && 'Pattern & Collocation'}
                    {pos === 'phrasal_verb' && 'Cụm cùng động từ gốc'}
                    {pos === 'collocation' && 'Từ gốc liên kết & ghi chú'}
                  </h3>
                </div>

                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${currentPosConfig.badgeColor}`}>
                  {currentPosConfig.shortLabel}
                </span>
              </div>

              {/* PHRASAL VERB */}
              {pos === 'phrasal_verb' && (
                <div className="p-5 sm:p-6 max-sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[18px]">extension</span>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">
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
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {phrasalClusterPreview.rootVerb
                            ? phrasalClusterPreview.siblings.length > 0
                              ? `Trong kho đã có ${phrasalClusterPreview.siblings.length} cụm Phrasal Verb khác cùng gốc "${phrasalClusterPreview.rootVerb}".`
                              : `Đây là cụm đầu tiên của gốc "${phrasalClusterPreview.rootVerb}". Các cụm khác như "${phrasalClusterPreview.rootVerb} up", "${phrasalClusterPreview.rootVerb} on" sẽ tự gom nhóm.`
                            : 'Nhập cụm động từ ở phần trên (vd: pick up, look after), hệ thống tự nhận diện động từ gốc và gom cụm.'}
                        </p>
                      </div>
                    </div>

                    {phrasalClusterPreview.baseVerbVocab && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 shrink-0">
                        <span className="px-1.5 py-0.5 rounded bg-crimson-primary text-white text-[9.5px] font-bold uppercase">
                          Verb
                        </span>
                        <span>
                          Đã có động từ <strong>{phrasalClusterPreview.baseVerbVocab.word}</strong>
                        </span>
                      </span>
                    )}
                  </div>

                  {phrasalClusterPreview.siblings.length > 0 && (
                    <div className="pt-3.5 border-t border-slate-100 flex flex-col gap-2">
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

                  {/* Tương thích dữ liệu cũ: chỉ hiện nếu thẻ cũ có lưu synonyms riêng */}
                  {Boolean(initialVocab) && synonyms.trim() && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3.5 border-t border-slate-100">
                      <span className="text-xs font-bold text-slate-700 shrink-0">
                        Từ đồng nghĩa (dữ liệu cũ):
                      </span>
                      <input
                        type="text"
                        value={synonyms}
                        maxLength={1000} // [INPUT] trùng giới hạn server
                        onChange={(e) => setSynonyms(e.target.value)}
                        placeholder="vd: assume, depart, adopt..."
                        className="flex-1 h-10 px-3 bg-white rounded-xl text-xs font-medium text-slate-800 border border-slate-200 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                      />
                    </div>
                  )}

                  {/* Tương thích dữ liệu cũ: chỉ hiện nếu đang sửa thẻ cũ có nhiều cụm con */}
                  {hasLegacyPhrasalGroupItems && (
                    <div className="pt-3.5 border-t border-slate-100 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700">
                          Cụm con trong thẻ cũ ({phrasalVerbs.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleAddPhrasalVerb}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[15px]">add</span>
                          <span>Thêm cụm</span>
                        </button>
                      </div>
                      <div className="flex flex-col gap-2.5">
                        {phrasalVerbs.map((pv, pvIdx) => (
                          <div
                            key={pv.id}
                            className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 flex flex-col gap-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-700">
                                Cụm #{pvIdx + 1} {pv.phrase ? `· ${pv.phrase}` : ''}
                              </span>
                              {phrasalVerbs.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeletePhrasalVerb(pv.id)}
                                  className="text-slate-400 hover:text-crimson-primary p-1 rounded-lg transition-colors cursor-pointer"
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
                                placeholder="Cụm động từ..."
                                className="h-10 px-3 bg-white rounded-xl text-xs font-semibold text-slate-900 border border-slate-200 focus:border-crimson-primary outline-none"
                              />
                              <input
                                type="text"
                                value={pv.note}
                                onChange={(e) => handleUpdatePhrasalVerb(pv.id, 'note', e.target.value)}
                                placeholder="Ghi chú ngữ cảnh..."
                                className="h-10 px-3 bg-white rounded-xl text-xs text-slate-700 border border-slate-200 focus:border-crimson-primary outline-none"
                              />
                            </div>
                            <input
                              type="text"
                              value={pv.example}
                              onChange={(e) => handleUpdatePhrasalVerb(pv.id, 'example', e.target.value)}
                              placeholder="Ví dụ thực tế..."
                              className="h-10 px-3 bg-white rounded-xl text-xs text-slate-700 border border-slate-200 focus:border-crimson-primary outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* COLLOCATION */}
              {pos === 'collocation' && (
                <div className="p-5 sm:p-6 max-sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-5">
                  {/* Từ gốc liên kết */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Từ gốc liên kết
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Tự động đối chiếu khi tra cứu từ đơn
                      </span>
                    </div>

                    <div className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 flex flex-wrap items-center gap-1.5 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/15 transition-all">
                      {collocationKeywords.map((kw) => {
                        const details = getKeywordDetails(kw);
                        const isAnchor = (anchorWord || '').toLowerCase() === kw.toLowerCase();
                        return (
                          <span
                            key={kw}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                              isAnchor
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-100 text-slate-800 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setAnchorWord(isAnchor ? '' : kw)}
                              className="cursor-pointer flex items-center"
                              title={isAnchor ? 'Từ gốc chính' : 'Đặt làm từ gốc chính'}
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                {isAnchor ? 'star' : 'star_outline'}
                              </span>
                            </button>
                            <span>{kw}</span>
                            {details?.posLabel && (
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                  isAnchor
                                    ? 'bg-white/20 text-white'
                                    : 'bg-white text-slate-600 border border-slate-200'
                                }`}
                              >
                                {details.posLabel}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveKeyword(kw)}
                              className={`w-4 h-4 rounded flex items-center justify-center cursor-pointer transition-colors ${
                                isAnchor ? 'hover:bg-indigo-700 text-white' : 'hover:bg-slate-200 text-slate-400 hover:text-crimson-primary'
                              }`}
                              title={`Xóa từ khóa "${kw}"`}
                            >
                              <span className="material-symbols-outlined text-[12px]">close</span>
                            </button>
                          </span>
                        );
                      })}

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
                        placeholder={collocationKeywords.length === 0 ? 'Gõ từ gốc rồi nhấn Enter...' : '+ Thêm từ khác...'}
                        className="flex-1 min-w-[130px] h-7 bg-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none"
                      />

                      {customKeywordInput.trim() && (
                        <button
                          type="button"
                          onClick={handleAddCustomKeyword}
                          className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          Thêm
                        </button>
                      )}
                    </div>

                    {scannedVocabDetails.length > 0 ? (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-slate-500">
                          Đề xuất từ cụm từ (bấm để chọn hoặc bỏ chọn):
                        </span>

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
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors border cursor-pointer ${
                                  isSelected
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  {isSelected ? 'check' : 'add'}
                                </span>
                                <span>{item.matchedWord}</span>
                                {item.inStore && item.posLabel && (
                                  <span
                                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                      isSelected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {item.posLabel}
                                  </span>
                                )}
                                {item.inStore && item.meaning && (
                                  <span
                                    className={`text-[10px] font-normal hidden sm:inline max-w-[140px] truncate ${
                                      isSelected ? 'text-white/75' : 'text-slate-400'
                                    }`}
                                  >
                                    · {item.meaning.split(';')[0]}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        Nhập cụm từ ở phần trên để tự động gợi ý các từ gốc liên kết.
                      </p>
                    )}

                    {onMergeCollocation && mergeableRootTargets.length > 0 && (
                      <div className="mt-2 pt-3.5 border-t border-slate-100 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                            <span className="material-symbols-outlined text-[16px] text-indigo-600">
                              call_merge
                            </span>
                            <span>Gom trực tiếp vào thẻ từ gốc đã có</span>
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Không cần giữ thẻ lẻ bên ngoài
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
                                className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <span
                                  className={`material-symbols-outlined text-[15px] ${
                                    isBusy ? 'animate-spin' : ''
                                  }`}
                                >
                                  {isBusy ? 'progress_activity' : 'call_merge'}
                                </span>
                                <span>
                                  {isBusy ? 'Đang gom...' : `Gom vào "${target.word}"`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Ghi chú ngữ cảnh cho Collocation */}
                  <div className="flex flex-col gap-1.5 pt-4 border-t border-slate-100">
                    <label className="text-xs font-bold text-slate-800">
                      Ghi chú ngữ cảnh sử dụng
                    </label>
                    <input
                      type="text"
                      value={collocationNote}
                      onChange={(e) => setCollocationNote(e.target.value)}
                      placeholder="vd: Đi với giới từ to/for, dùng trong văn phong học thuật..."
                      className="h-10 px-3.5 bg-white rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all outline-none"
                    />
                  </div>
                </div>
              )}

              {/* VERB, NOUN, ADJECTIVE, ADVERB (Phẳng hóa, bỏ khung pastel lồng nhau) */}
              {pos !== 'phrasal_verb' && pos !== 'collocation' && (
                <div className="p-5 sm:p-6 max-sm:p-4 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] flex flex-col gap-6 max-sm:gap-5">

                  {/* Tính đếm danh từ (chỉ hiện cho Noun) */}
                  {pos === 'n' && (
                    <div className="px-4 py-3.5 max-sm:px-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-blue-600" />
                          <span>Tính đếm danh từ</span>
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Xác định danh từ đếm được hay không đếm được.
                        </p>
                      </div>

                      <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 gap-1 self-start sm:self-auto max-sm:grid max-sm:grid-cols-3 max-sm:w-full">
                        {[
                          { val: '[C]', label: 'Đếm được [C]', shortLabel: 'Đếm [C]' },
                          { val: '[U]', label: 'Không đếm được [U]', shortLabel: 'K.đếm [U]' },
                          { val: '[C/U]', label: 'Cả hai [C/U]', shortLabel: 'Cả [C/U]' },
                        ].map((c) => (
                          <button
                            key={c.val}
                            type="button"
                            {...keepKeyboardOnTap(() => setCountability(c.val))}
                            className={`px-3 max-sm:px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-center whitespace-nowrap ${
                              countability === c.val
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                            }`}
                          >
                            <span className="max-sm:hidden">{c.label}</span>
                            <span className="hidden max-sm:inline">{c.shortLabel}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Khối Pattern (Verb, Adjective, Adverb) */}
                  {pos !== 'n' && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[16px] text-crimson-primary">
                              account_tree
                            </span>
                            <span>Pattern cấu trúc</span>
                            {patterns.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-crimson-primary text-white text-[10px] font-bold tabular-nums leading-none">
                                {patterns.length}
                              </span>
                            )}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {pos === 'v' && 'vd: + sth from sb, + to V, + sb into doing sth'}
                            {pos === 'adj' && 'vd: be adj to V, be adj that + clause, be adj about sth'}
                            {pos === 'adv' && 'vd: adv + V, V + adv, be + adv + adj'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleAddPattern}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-900 border border-slate-300 hover:border-slate-900 text-xs font-bold text-slate-900 hover:text-white shadow-2xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 active:scale-[0.98]"
                        >
                          <span className="material-symbols-outlined text-[15px]">add</span>
                          <span>Thêm pattern</span>
                        </button>
                      </div>

                      <div className="flex flex-col gap-3">
                        {patterns.map((pat, pIdx) => (
                          <div
                            key={pat.id}
                            className="p-4 max-sm:p-3.5 rounded-xl bg-slate-50/75 border border-slate-200/85 flex flex-col gap-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-white text-crimson-primary text-[11px] font-bold font-mono border border-slate-200 shrink-0 shadow-2xs">
                                  Pattern #{pIdx + 1}
                                </span>
                                {pat.pattern && (
                                  <span className="text-xs font-mono font-semibold text-crimson-primary truncate">
                                    {pat.pattern}
                                  </span>
                                )}
                                {pat.meaning && (
                                  <span className="text-xs text-slate-500 font-medium truncate">
                                    — {pat.meaning}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeletePattern(pat.id)}
                                className="text-slate-400 hover:text-crimson-primary hover:bg-white px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
                                title="Xóa pattern này"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                                <span className="hidden sm:inline">Xóa</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                              <div className="md:col-span-2 flex flex-col gap-1">
                                <label className="text-[11px] font-semibold text-slate-700">
                                  Công thức pattern
                                </label>
                                <input
                                  type="text"
                                  value={pat.pattern}
                                  onChange={(e) =>
                                    handleUpdatePattern(pat.id, 'pattern', e.target.value)
                                  }
                                  placeholder={
                                    pos === 'v'
                                      ? 'vd: + sth from sb, + to V...'
                                      : pos === 'adj'
                                      ? 'vd: be + adj + to V...'
                                      : 'vd: adv + V...'
                                  }
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs font-mono font-semibold text-crimson-primary placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                                />
                              </div>

                              <div className="md:col-span-3 flex flex-col gap-1">
                                <label className="text-[11px] font-semibold text-slate-700">
                                  Nghĩa của pattern
                                </label>
                                <input
                                  type="text"
                                  value={pat.meaning}
                                  onChange={(e) =>
                                    handleUpdatePattern(pat.id, 'meaning', e.target.value)
                                  }
                                  placeholder={meaning ? `Mặc định: ${meaning}` : 'vd: thuê, mướn dài hạn từ ai đó'}
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                                />
                              </div>
                            </div>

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
                                  placeholder="vd: Có hợp đồng pháp lý rõ ràng."
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                                />
                              </div>

                              <div className="md:col-span-3 flex flex-col gap-1">
                                <label className="text-[11px] font-medium text-slate-500">
                                  Ví dụ
                                </label>
                                <input
                                  type="text"
                                  value={pat.example}
                                  onChange={(e) =>
                                    handleUpdatePattern(pat.id, 'example', e.target.value)
                                  }
                                  placeholder="vd: They decided to lease the office space from a commercial developer."
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/15 transition-all outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        ))}

                        {patterns.length === 0 && (
                          <div className="py-4 px-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center flex items-center justify-center gap-2 text-xs text-slate-400">
                            <span>Chưa có mẫu pattern nào.</span>
                            <button
                              type="button"
                              onClick={handleAddPattern}
                              className="text-crimson-primary font-semibold hover:underline cursor-pointer"
                            >
                              + Thêm pattern
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Khối Collocation (Verb, Noun, Adjective, Adverb) */}
                  <div className={`flex flex-col gap-3 ${pos !== 'n' ? 'pt-5 border-t border-slate-100' : ''}`}>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-collocation-indigo">
                            link
                          </span>
                          <span>Collocation đi kèm</span>
                          {collocations.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold tabular-nums leading-none">
                              {collocations.length}
                            </span>
                          )}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Các cụm từ cố định thường đi cùng từ này.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddCollocation}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-900 border border-slate-300 hover:border-slate-900 text-xs font-bold text-slate-900 hover:text-white shadow-2xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 active:scale-[0.98]"
                      >
                        <span className="material-symbols-outlined text-[15px]">add</span>
                        <span>Thêm collocation</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-3">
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
                            className={`p-4 max-sm:p-3.5 rounded-xl bg-slate-50/75 border flex flex-col gap-3 transition-colors ${
                              colDup
                                ? 'border-amber-300 ring-1 ring-amber-200/70'
                                : 'border-slate-200/85'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-white text-collocation-indigo text-[11px] font-bold border border-slate-200 shrink-0 shadow-2xs">
                                  Collocation #{cIdx + 1}
                                </span>
                                {matchedStandalone && (
                                  <button
                                    type="button"
                                    onClick={() => onPreviewVocab && onPreviewVocab(matchedStandalone)}
                                    title={`Đã có thẻ Collocation độc lập "${matchedStandalone.word}" — bấm để xem nhanh`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold transition-colors cursor-pointer shrink-0"
                                  >
                                    <span className="material-symbols-outlined text-[12px]">link</span>
                                    <span>Đã có thẻ độc lập</span>
                                  </button>
                                )}
                                {col.collocation && (
                                  <span className="text-xs font-semibold text-indigo-700 truncate">
                                    {col.collocation}
                                  </span>
                                )}
                                {col.meaning && (
                                  <span className="text-xs text-slate-500 font-medium truncate">
                                    — {col.meaning}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {matchedStandalone && onEditLinkedVocab && (
                                  <button
                                    type="button"
                                    onClick={() => onEditLinkedVocab(matchedStandalone)}
                                    className="text-slate-600 hover:text-indigo-700 hover:bg-white px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                                    title={`Mở chỉnh sửa thẻ "${matchedStandalone.word}"`}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">edit</span>
                                    <span className="hidden sm:inline">Mở thẻ gốc</span>
                                  </button>
                                )}
                                {!col.linkedVocabId && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCollocation(col.id)}
                                    className="text-slate-400 hover:text-crimson-primary hover:bg-white px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                                    title="Xóa collocation này"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">delete</span>
                                    <span className="hidden sm:inline">Xóa</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                              <div className="md:col-span-2 flex flex-col gap-1">
                                <label className="text-[11px] font-semibold text-slate-700">
                                  Cụm collocation
                                </label>
                                <input
                                  type="text"
                                  value={col.collocation}
                                  onChange={(e) =>
                                    handleUpdateCollocation(col.id, 'collocation', e.target.value)
                                  }
                                  placeholder={
                                    pos === 'n'
                                      ? 'vd: lease agreement, sign a lease...'
                                      : 'vd: lease commercial space...'
                                  }
                                  className={`w-full h-10 px-3 bg-white rounded-xl text-xs font-semibold text-indigo-700 placeholder:font-normal placeholder:text-slate-400 border transition-all outline-none ${
                                    colDup
                                      ? 'border-amber-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/15'
                                      : 'border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15'
                                  }`}
                                />
                              </div>

                              <div className="md:col-span-3 flex flex-col gap-1">
                                <label className="text-[11px] font-semibold text-slate-700">
                                  Nghĩa của collocation
                                </label>
                                <input
                                  type="text"
                                  value={col.meaning}
                                  onChange={(e) =>
                                    handleUpdateCollocation(col.id, 'meaning', e.target.value)
                                  }
                                  placeholder={meaning ? `Mặc định: ${meaning}` : 'vd: hợp đồng thuê mướn tài sản'}
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all outline-none"
                                />
                              </div>
                            </div>

                            {colDup && (
                              <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-700">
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
                                  placeholder="vd: Thường đi với động từ sign, terminate, renew."
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all outline-none"
                                />
                              </div>

                              <div className="md:col-span-3 flex flex-col gap-1">
                                <label className="text-[11px] font-medium text-slate-500">
                                  Ví dụ
                                </label>
                                <input
                                  type="text"
                                  value={col.example}
                                  onChange={(e) =>
                                    handleUpdateCollocation(col.id, 'example', e.target.value)
                                  }
                                  placeholder="vd: Both parties signed a five-year commercial lease agreement."
                                  className="w-full h-10 px-3 bg-white rounded-xl text-xs text-slate-800 placeholder:text-slate-400 border border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-all outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {collocations.length === 0 && (
                        <div className="py-4 px-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center flex items-center justify-center gap-2 text-xs text-slate-400">
                          <span>Chưa có collocation nào.</span>
                          <button
                            type="button"
                            onClick={handleAddCollocation}
                            className="text-indigo-700 font-semibold hover:underline cursor-pointer"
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
          )}

        </div>

        {/* Cảnh báo lỗi khi lưu thất bại (mất mạng / lỗi máy chủ) — luôn ghim trên Footer để thấy ngay */}
        {saveError && (
          <div className="px-6 sm:px-8 py-2.5 bg-red-50/90 border-t border-red-200 flex items-center justify-between gap-3 text-xs text-crimson-dark shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[16px] text-crimson-primary shrink-0">error</span>
              <span className="font-medium leading-snug">{saveError}</span>
            </div>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className="px-2.5 py-1 rounded-lg bg-crimson-primary hover:bg-crimson-dark text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Modal Footer (chiều cao cố định trên mobile để không giật layout khi bật/tắt bàn phím) */}
        <div className="px-6 sm:px-8 py-4 max-sm:px-4 max-sm:py-2.5 border-t border-slate-200/90 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-[0_-4px_16px_-8px_rgba(15,23,42,0.08)]">
          <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-slate-500 font-medium select-none">
            <span className="inline-flex items-center gap-1.5">
              <span>Nhấn</span>
              <kbd className="[@media(hover:none)]:hidden inline-flex items-center px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200 font-mono text-[10px] font-semibold">
                {IS_MAC ? '⌘ + Enter' : 'Ctrl + Enter'}
              </kbd>
              <span>để lưu nhanh</span>
            </span>
            {lastDraftSavedAt && !isPrefillOnlyNew && (
              <>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <span className="material-symbols-outlined text-[13px] text-slate-500">save</span>
                  <span>Đã lưu nháp {formatDraftTime(lastDraftSavedAt)}</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto max-sm:w-full">
            {lastDraftSavedAt && !isPrefillOnlyNew && !restoredDraftAt && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleDiscardDraft}
                className="h-10 max-sm:h-11 px-3 rounded-xl text-xs font-semibold text-slate-500 hover:text-crimson-primary hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                title="Xóa dữ liệu đang nhập và xóa bản nháp"
              >
                Xóa nháp
              </button>
            )}

            <button
              type="button"
              disabled={isSaving}
              onClick={handleRequestClose}
              className="h-10 max-sm:h-11 px-4 rounded-xl border border-slate-200 hover:border-slate-300 text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
            >
              Hủy
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className="h-10 max-sm:h-11 px-6 rounded-xl bg-crimson-primary hover:bg-crimson-dark active:scale-[0.98] text-white text-xs font-bold shadow-[0_6px_16px_-4px_rgba(227,30,36,0.45)] hover:shadow-[0_8px_20px_-4px_rgba(185,28,28,0.5)] transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed max-sm:flex-1"
            >
              <span className={`material-symbols-outlined text-[17px] ${isSaving ? 'animate-spin' : ''}`}>
                {isSaving ? 'progress_activity' : 'check'}
              </span>
              <span>
                {isSaving
                  ? 'Đang lưu...'
                  : initialVocab
                  ? 'Cập nhật thay đổi'
                  : 'Lưu từ vựng'}
              </span>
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