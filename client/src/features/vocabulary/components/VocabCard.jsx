import React, { useState, useEffect, useMemo, useRef } from 'react';
import { resolveVocabRelations } from '../../../utils/vocabRelations';
import { toDisplayImageUrl } from '../../../utils/imageUrl';
import { getVocabNoteListIds } from '../../../utils/vocabLists';
import { fetchPhoneticAndAudio } from '../../../utils/phoneticUtils';
import { preloadVoice } from '../../../utils/voiceEngine';
import {
  isVocabStarred,
  isVocabBookmarked,
  toggleVocabStarred,
  toggleVocabBookmarked,
} from '../../../utils/userVocabPreferences';
import {
  isCollocationMergeDismissed,
  dismissCollocationMerge,
  COLLOCATION_MERGE_PREF_EVENT,
  extractCollocationContent,
} from '../../../utils/collocationMergePrefs';
import {
  getSameRootPhrasalVerbs,
  getLinkedPhrasalVerbsForVerb,
  normalizePhrasalKey,
} from '../../../utils/phrasalVerbGrouper';

// Danh sách ví dụ / ghi chú của một nét nghĩa: ưu tiên exampleList / noteList, dữ liệu cũ chỉ có một chuỗi
const toTextList = (list, single) => {
  const source = Array.isArray(list) && list.length > 0 ? list : [single];
  return Array.from(new Set(source.map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean)));
};

export default function VocabCard({
  vocab,
  vocabList = [],
  onPronounce,
  onEdit,
  onDelete,
  showReadingList = true,
  onSelectReadingList,
  onSelectRelatedWord,
  onOpenRelatedGroup,
  onMergeCollocation,
  onClose,
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isFavorite, setIsFavorite] = useState(() => isVocabStarred(vocab));
  const [isBookmarked, setIsBookmarked] = useState(() => isVocabBookmarked(vocab));
  const [failedImageSrc, setFailedImageSrc] = useState('');
  const [isMergePopoverOpen, setIsMergePopoverOpen] = useState(false);
  const [mergingColId, setMergingColId] = useState(null);
  const [mergePrefVersion, setMergePrefVersion] = useState(0);
  const mergePopoverRef = useRef(null);
  const mobileMergePopoverRef = useRef(null); // [MOBILE]
  const [isMobileActionsOpen, setIsMobileActionsOpen] = useState(false); // [MOBILE]
  const mobileActionsRef = useRef(null); // [MOBILE]

  // Sync dismissed merge preferences across cards
  useEffect(() => {
    const handleMergePrefChange = () => setMergePrefVersion((v) => v + 1);
    window.addEventListener(COLLOCATION_MERGE_PREF_EVENT, handleMergePrefChange);
    return () => window.removeEventListener(COLLOCATION_MERGE_PREF_EVENT, handleMergePrefChange);
  }, []);

  // Close merge popover on outside click or ESC
  useEffect(() => {
    if (!isMergePopoverOpen) return;
    const handleClickOutside = (e) => {
      const inDesktop = mergePopoverRef.current && mergePopoverRef.current.contains(e.target);
      const inMobile = mobileMergePopoverRef.current && mobileMergePopoverRef.current.contains(e.target);
      if (!inDesktop && !inMobile) {
        setIsMergePopoverOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsMergePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMergePopoverOpen]);

  // [MOBILE] Đóng menu thao tác thẻ khi chạm ra ngoài hoặc nhấn ESC
  useEffect(() => {
    if (!isMobileActionsOpen) return;
    const handleClickOutside = (e) => {
      if (mobileActionsRef.current && !mobileActionsRef.current.contains(e.target)) {
        setIsMobileActionsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsMobileActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileActionsOpen]);

  // Sync state when vocab changes
  useEffect(() => {
    setIsFavorite(isVocabStarred(vocab));
    setIsBookmarked(isVocabBookmarked(vocab));
  }, [vocab]);

  // Sync state when star/bookmark preferences are updated elsewhere
  useEffect(() => {
    const handlePrefChange = (e) => {
      const detail = e.detail;
      if (!detail) return;
      const idMatch = vocab?.id && detail?.id && String(vocab.id) === String(detail.id);
      const wordMatch =
        vocab?.word &&
        detail?.word &&
        (vocab.word || '').trim().toLowerCase() === (detail.word || '').trim().toLowerCase();
      if (idMatch || wordMatch) {
        if (detail.type === 'star') {
          setIsFavorite(detail.value);
        } else if (detail.type === 'bookmark') {
          setIsBookmarked(detail.value);
        }
      }
    };
    window.addEventListener('vocab_preference_changed', handlePrefChange);
    return () => window.removeEventListener('vocab_preference_changed', handlePrefChange);
  }, [vocab]);
  const posLower = (vocab?.pos || vocab?.forms?.[0]?.pos || '').toLowerCase();
  const isCollocation = posLower === 'collocation' || posLower === 'collocations';
  const isPhrasePos = posLower === 'idiom' || posLower === 'idioms' || posLower === 'phrasal_verb' || posLower === 'phrasal verb' || isCollocation;

  const collocationForm = isCollocation ? (vocab.forms?.[0] || {}) : null;
  const anchorWord = isCollocation ? (vocab?.anchorWord || collocationForm?.anchorWord || '') : '';
  const collocationKeywords = useMemo(() => {
    if (!isCollocation) return [];
    const raw = collocationForm?.keywords || collocationForm?.collocation || '';
    if (!raw || raw.toLowerCase() === (vocab.word || '').toLowerCase()) return [];
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }, [isCollocation, collocationForm, vocab.word]);

  // Toàn bộ từ gốc liên kết của Collocation (anchorWord và các keywords)
  const allCollocationRootWords = useMemo(() => {
    if (!isCollocation) return [];
    const list = [];
    const cleanWord = (vocab.word || '').trim().toLowerCase();
    if (anchorWord && anchorWord.trim().toLowerCase() !== cleanWord) {
      list.push(anchorWord.trim());
    }
    (collocationKeywords || []).forEach((k) => {
      const cleanK = (k || '').trim();
      if (cleanK && cleanK.toLowerCase() !== cleanWord && !list.some((w) => w.toLowerCase() === cleanK.toLowerCase())) {
        list.push(cleanK);
      }
    });
    return list;
  }, [isCollocation, anchorWord, collocationKeywords, vocab.word]);

  // Tìm các Collocation trong kho từ vựng có liên quan đến từ này (dưới dạng anchorWord hoặc nằm trong cụm từ / keywords)
  const relatedCollocationVocabs = useMemo(() => {
    if (isCollocation) return [];
    const cleanWord = (vocab?.word || '').trim().toLowerCase();
    if (!cleanWord) return [];

    return (vocabList || []).filter((v) => {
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
    });
  }, [vocab?.word, vocabList, isCollocation]);

  // Các thẻ Collocation độc lập có thể gợi ý gom vào từ này (ẩn những cặp người dùng đã bấm Bỏ qua)
  const mergeableCollocations = useMemo(() => {
    if (isCollocation || isPhrasePos || !onMergeCollocation) return [];
    return relatedCollocationVocabs.filter((rc) => !isCollocationMergeDismissed(vocab, rc));
  }, [relatedCollocationVocabs, isCollocation, isPhrasePos, onMergeCollocation, vocab, mergePrefVersion]);

  useEffect(() => {
    if (mergeableCollocations.length === 0 && isMergePopoverOpen) {
      setIsMergePopoverOpen(false);
    }
  }, [mergeableCollocations.length, isMergePopoverOpen]);

  const [phonetic, setPhonetic] = useState(
    isPhrasePos ? '' : (vocab?.phonetic || (vocab?.word ? `/${vocab.word}/` : ''))
  );
  const [audioUrl, setAudioUrl] = useState(isPhrasePos ? '' : (vocab?.audioUrl || ''));

  // Auto-resolve real phonetic IPA and audio if missing, dummy, or missing spaces between multi-word phrase
  useEffect(() => {
    if (!vocab?.word) return;

    if (isPhrasePos) {
      setPhonetic('');
      setAudioUrl('');
      return;
    }

    const currentPhonetic = vocab.phonetic || '';
    const isDummy = !currentPhonetic || currentPhonetic === `/${vocab.word}/` || currentPhonetic === `/${vocab.word.toLowerCase()}/`;
    const isMultiWord = vocab.word.trim().split(/\s+/).length > 1;
    const isMissingSpace = isMultiWord && currentPhonetic && !currentPhonetic.trim().includes(' ');

    if (isDummy || isMissingSpace) {
      fetchPhoneticAndAudio(vocab.word.trim())
        .then(({ phonetic: foundPhonetic, audio: foundAudio }) => {
          if (foundPhonetic) setPhonetic(foundPhonetic.trim());
          if (foundAudio && !vocab.audioUrl) setAudioUrl(foundAudio);
        })
        .catch(() => {
          if (currentPhonetic) setPhonetic(currentPhonetic);
        });
    } else {
      setPhonetic(currentPhonetic);
    }

    if (vocab.audioUrl) {
      setAudioUrl(vocab.audioUrl);
    }
  }, [vocab?.word, vocab?.phonetic, vocab?.audioUrl, isPhrasePos]);

  const isPhrasal = posLower === 'phrasal_verb' || posLower === 'phrasal verb';

  // Extract patterns and collocations (Phrasal verb never has patterns or collocations)
  const patterns = isPhrasePos ? [] : (vocab?.forms || []).filter(
    (f) => Boolean(f.pattern && f.pattern.trim() && f.type !== 'phrasal_verb' && f.pos !== 'phrasal_verb')
  );

  const collocations = (isPhrasePos || isPhrasal) ? [] : (vocab?.forms || []).filter(
    (f) => Boolean(
      f.collocation &&
      f.collocation.trim() &&
      f.type !== 'phrasal_verb' &&
      f.pos !== 'phrasal_verb' &&
      !f.type?.includes('phrasal')
    )
  );

  const phrasalVerbs = (vocab?.forms || []).filter(
    (f) => f.type === 'phrasal_verb' || f.pos === 'phrasal_verb' || Boolean(f.phrase) || (isPhrasal && (f.collocation || f.pattern))
  );

  // Senses without pattern, collocation or phrasal_verb
  const baseSenses = (vocab?.forms || []).filter(
    (f) => !f.pattern && !f.collocation && f.type !== 'phrasal_verb' && f.pos !== 'phrasal_verb' && !isPhrasePos
  );

  // General Vietnamese meanings list (supports meaningDetails, meanings array, or semicolon-separated string)
  // Ảnh minh họa: ẩn nếu link không tải được (đổi sang link khác thì hiện lại)
  const rawCardImageUrl = toDisplayImageUrl(vocab?.imageUrl);
  const cardImageUrl = rawCardImageUrl && rawCardImageUrl !== failedImageSrc ? rawCardImageUrl : '';

  // Số danh sách bài đọc chứa từ này (chỉ đếm danh sách, không đếm chủ đề)
  const noteListCount = vocab ? getVocabNoteListIds(vocab).length : 0;
  const noteListNames = (vocab?.noteLists || [])
    .map((nl) => nl?.code || nl?.shortTitle || nl?.title)
    .filter(Boolean);

  // Danh sách bài đọc hiển thị dạng nút điều hướng ở góc dưới cùng bên phải thẻ
  const readingListItems = useMemo(() => {
    if (!vocab) return [];
    if (Array.isArray(vocab?.noteLists) && vocab.noteLists.length > 0) {
      return vocab.noteLists
        .filter((nl) => nl && (nl.id != null || nl.title || nl.shortTitle || nl.code))
        .map((nl) => ({
          id: nl.id != null ? String(nl.id) : null,
          label: nl.title || nl.shortTitle || nl.code || 'Danh sách',
        }));
    }
    if (vocab?.readingListName) {
      const fallbackId = vocab.readingListId ?? vocab.noteListId ?? null;
      return [
        {
          id: fallbackId != null ? String(fallbackId) : null,
          label: vocab.readingListName,
        },
      ];
    }
    return [];
  }, [vocab?.noteLists, vocab?.readingListName, vocab?.readingListId, vocab?.noteListId]);

  const parsedMeanings = useMemo(() => {
    let details = vocab?.meaningDetails;
    if (typeof details === 'string') {
      try {
        details = JSON.parse(details);
      } catch {}
    }
    if ((!details || details.length === 0) && vocab?.meaningDetailsJson) {
      try {
        details = JSON.parse(vocab.meaningDetailsJson);
      } catch {}
    }

    if (Array.isArray(details) && details.length > 0) {
      return details.map((md) => ({
        text: (md.text || md.meaning || '').trim(),
        exampleList: toTextList(md.exampleList, md.example),
        noteList: toTextList(md.noteList, md.note || (typeof md.notes === 'string' ? md.notes : '')),
        closeMeanings: (typeof md.closeMeanings === 'string' ? md.closeMeanings.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : Array.isArray(md.closeMeanings) ? md.closeMeanings : []) || [],
        synonyms: (typeof md.synonyms === 'string' ? md.synonyms.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : Array.isArray(md.synonyms) ? md.synonyms : []) || [],
      })).filter((m) => m.text);
    }

    if (Array.isArray(vocab?.meanings) && vocab.meanings.length > 0) {
      return vocab.meanings.map((m) => {
        if (typeof m === 'string') {
          return {
            text: m.trim(),
            exampleList: [],
            noteList: [],
            closeMeanings: [],
            synonyms: [],
          };
        }
        return {
          text: (m.text || m.meaning || '').trim(),
          exampleList: toTextList(m.exampleList, m.example),
          noteList: toTextList(m.noteList, m.note || (typeof m.notes === 'string' ? m.notes : '')),
          closeMeanings: (typeof m.closeMeanings === 'string' ? m.closeMeanings.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : Array.isArray(m.closeMeanings) ? m.closeMeanings : []) || [],
          synonyms: (typeof m.synonyms === 'string' ? m.synonyms.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : Array.isArray(m.synonyms) ? m.synonyms : []) || [],
        };
      }).filter((m) => m.text);
    }

    const rawMeaning = vocab?.meaning || vocab?.forms?.[0]?.meaning || '';
    if (rawMeaning && rawMeaning.includes(';')) {
      const parts = rawMeaning.split(';').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        return parts.map((p) => ({ text: p, closeMeanings: [], synonyms: [] }));
      }
    }
    return [{ text: rawMeaning || 'Chưa cập nhật nghĩa', closeMeanings: [], synonyms: [] }];
  }, [vocab?.meaningDetails, vocab?.meaningDetailsJson, vocab?.meanings, vocab?.meaning, vocab?.forms]);

  const displayMeanings = useMemo(() => parsedMeanings.map((m) => m.text), [parsedMeanings]);
  const generalMeaning = displayMeanings[0] || 'Chưa cập nhật nghĩa';

  // Gộp thống nhất collocation trực tiếp trên thẻ và thẻ Collocation độc lập liên kết trong kho
  const unifiedCollocations = useMemo(() => {
    const seenPhrases = new Set();
    const list = [];

    collocations.forEach((col, cIdx) => {
      const phrase = (col.collocation || '').trim();
      if (!phrase) return;
      const key = phrase.toLowerCase();
      if (seenPhrases.has(key)) return;
      seenPhrases.add(key);

      const linkedMatch = relatedCollocationVocabs.find(
        (rc) => (rc.word || '').trim().toLowerCase() === key
      );
      list.push({
        key: `c-${cIdx}`,
        phrase,
        meaning: col.meaning || generalMeaning,
        example: col.example || '',
        note: col.note || '',
        linkedWord: linkedMatch ? linkedMatch.word : null,
      });
    });

    relatedCollocationVocabs.forEach((rc) => {
      const phrase = (rc.word || '').trim();
      if (!phrase) return;
      const key = phrase.toLowerCase();
      if (seenPhrases.has(key)) return;
      seenPhrases.add(key);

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

      const rcMeaning =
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
      const rcExample =
        firstForm.example ||
        mdFirst?.exampleList?.[0] ||
        mdFirst?.example ||
        rc.example ||
        '';
      const rcNote =
        firstForm.note ||
        mdFirst?.noteList?.[0] ||
        mdFirst?.note ||
        rc.note ||
        '';

      list.push({
        key: `rc-${rc.id || phrase}`,
        phrase,
        meaning: rcMeaning,
        example: rcExample,
        note: rcNote,
        linkedWord: rc.word,
      });
    });

    return list;
  }, [collocations, relatedCollocationVocabs, generalMeaning]);

  // Giải quyết quan hệ bắc cầu đồ thị (Transitive Closure: lease ⇄ hire, hire ⇄ rent => lease ⇄ hire ⇄ rent)
  const relations = useMemo(() => {
    return resolveVocabRelations(vocab, vocabList);
  }, [vocab, vocabList]);

  // Extract all close meanings (Nghĩa tương đương) across all potential paths in vocab
  const rawGlobalCloseMeanings = useMemo(() => {
    const list = [];
    if (vocab?.closeMeanings) list.push(vocab.closeMeanings);
    if (vocab?.nearSynonyms) list.push(vocab.nearSynonyms);
    if (vocab?.closeMeaningWords) list.push(vocab.closeMeaningWords);

    let mdList = vocab?.meaningDetails;
    if (typeof mdList === 'string') {
      try {
        mdList = JSON.parse(mdList);
      } catch {}
    }
    if ((!mdList || mdList.length === 0) && vocab?.meaningDetailsJson) {
      try {
        mdList = JSON.parse(vocab.meaningDetailsJson);
      } catch {}
    }

    if (Array.isArray(mdList)) {
      mdList.forEach((md) => {
        if (md.closeMeanings) list.push(md.closeMeanings);
        if (md.nearSynonyms) list.push(md.nearSynonyms);
      });
    }

    if (Array.isArray(vocab?.meanings)) {
      vocab.meanings.forEach((m) => {
        if (typeof m === 'object' && m) {
          if (m.closeMeanings) list.push(m.closeMeanings);
          if (m.nearSynonyms) list.push(m.nearSynonyms);
        }
      });
    }

    if (Array.isArray(vocab?.forms)) {
      vocab.forms.forEach((f) => {
        if (f.closeMeanings) list.push(f.closeMeanings);
        if (f.nearSynonyms) list.push(f.nearSynonyms);
      });
    }

    if (Array.isArray(vocab?.domainForms)) {
      vocab.domainForms.forEach((df) => {
        if (Array.isArray(df.senses)) {
          df.senses.forEach((s) => {
            if (s.closeMeanings) list.push(s.closeMeanings);
          });
        }
      });
    }

    const allWords = list
      .flatMap((item) => (typeof item === 'string' ? item.split(/[,;\n]/) : Array.isArray(item) ? item : []))
      .map((w) => (typeof w === 'string' ? w.trim() : ''))
      .filter(Boolean);

    return Array.from(new Set(allWords));
  }, [vocab]);

  // Hợp nhất quan hệ bắc cầu cho Nghĩa tương đương toàn cục
  const globalCloseMeanings = useMemo(() => {
    const cleanCurrent = (vocab?.word || '').trim().toLowerCase();
    const combined = [...rawGlobalCloseMeanings, ...(relations.closeMeanings || [])];
    const seen = new Set();
    return combined.filter((w) => {
      const c = (w || '').trim().toLowerCase();
      if (!c || c === cleanCurrent || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  }, [rawGlobalCloseMeanings, relations.closeMeanings, vocab?.word]);

  // Extract all synonyms (Từ đồng nghĩa) across all potential paths in vocab
  const rawGlobalSynonyms = useMemo(() => {
    const list = [];
    if (vocab?.synonyms) list.push(vocab.synonyms);
    if (vocab?.synonym) list.push(vocab.synonym);

    let mdSynList = vocab?.meaningDetails;
    if (typeof mdSynList === 'string') {
      try {
        mdSynList = JSON.parse(mdSynList);
      } catch {}
    }
    if ((!mdSynList || mdSynList.length === 0) && vocab?.meaningDetailsJson) {
      try {
        mdSynList = JSON.parse(vocab.meaningDetailsJson);
      } catch {}
    }

    if (Array.isArray(mdSynList)) {
      mdSynList.forEach((md) => {
        if (md.synonyms) list.push(md.synonyms);
        if (md.synonym) list.push(md.synonym);
      });
    }

    if (Array.isArray(vocab?.meanings)) {
      vocab.meanings.forEach((m) => {
        if (typeof m === 'object' && m) {
          if (m.synonyms) list.push(m.synonyms);
          if (m.synonym) list.push(m.synonym);
        }
      });
    }

    if (Array.isArray(vocab?.forms)) {
      vocab.forms.forEach((f) => {
        if (f.synonym) list.push(f.synonym);
        if (f.synonyms) list.push(f.synonyms);
      });
    }

    if (Array.isArray(vocab?.domainForms)) {
      vocab.domainForms.forEach((df) => {
        if (Array.isArray(df.senses)) {
          df.senses.forEach((s) => {
            if (s.synonyms) list.push(s.synonyms);
            if (s.synonym) list.push(s.synonym);
          });
        }
      });
    }

    const allWords = list
      .flatMap((item) => (typeof item === 'string' ? item.split(/[,;\n]/) : Array.isArray(item) ? item : []))
      .map((w) => (typeof w === 'string' ? w.trim() : ''))
      .filter(Boolean);

    return Array.from(new Set(allWords));
  }, [vocab]);

  // Hợp nhất quan hệ bắc cầu cho Từ đồng nghĩa toàn cục
  const globalSynonyms = useMemo(() => {
    const cleanCurrent = (vocab?.word || '').trim().toLowerCase();
    const combined = [...rawGlobalSynonyms, ...(relations.synonyms || [])];
    const seen = new Set();
    return combined.filter((w) => {
      const c = (w || '').trim().toLowerCase();
      if (!c || c === cleanCurrent || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  }, [rawGlobalSynonyms, relations.synonyms, vocab?.word]);

  // Nét nghĩa hiển thị đã được mở rộng bắc cầu (tự động phân bổ cho từng nét nghĩa hoặc nét nghĩa duy nhất)
  const displayParsedMeanings = useMemo(() => {
    if (!parsedMeanings || parsedMeanings.length === 0) return [];
    const cleanCurrent = (vocab?.word || '').trim().toLowerCase();

    return parsedMeanings.map((m) => {
      const combinedClose = [
        ...(m.closeMeanings || []),
        ...(parsedMeanings.length === 1 || m.closeMeanings?.length > 0 ? (relations.closeMeanings || []) : []),
      ];
      const seenClose = new Set();
      const uniqueClose = combinedClose.filter((w) => {
        const c = (w || '').trim().toLowerCase();
        if (!c || c === cleanCurrent || seenClose.has(c)) return false;
        seenClose.add(c);
        return true;
      });

      const combinedSyn = [
        ...(m.synonyms || []),
        ...(parsedMeanings.length === 1 || m.synonyms?.length > 0 ? (relations.synonyms || []) : []),
      ];
      const seenSyn = new Set();
      const uniqueSyn = combinedSyn.filter((w) => {
        const c = (w || '').trim().toLowerCase();
        if (!c || c === cleanCurrent || seenSyn.has(c)) return false;
        seenSyn.add(c);
        return true;
      });

      // Bỏ ví dụ / ghi chú trùng với phần Pattern, Collocation, Phrasal Verb (đã hiển thị ở đó)
      const isDupOf = (field) => (text) => {
        const lower = text.toLowerCase();
        return (
          patterns.some((p) => (p[field] || '').trim().toLowerCase() === lower) ||
          collocations.some((c) => (c[field] || '').trim().toLowerCase() === lower) ||
          phrasalVerbs.some((pv) => (pv[field] || '').trim().toLowerCase() === lower)
        );
      };
      const exampleList = (m.exampleList || []).filter((t) => !isDupOf('example')(t));
      const noteList = (m.noteList || []).filter((t) => !isDupOf('note')(t));

      return {
        ...m,
        exampleList,
        noteList,
        example: exampleList[0] || '',
        note: noteList[0] || '',
        closeMeanings: uniqueClose,
        synonyms: uniqueSyn,
      };
    });
  }, [parsedMeanings, relations, vocab?.word, patterns, collocations, phrasalVerbs]);

  const hasItemLevelDetails = displayParsedMeanings.some(
    (m) => m.closeMeanings.length > 0 || m.synonyms.length > 0
  );

  const hasItemLevelExampleOrNote = displayParsedMeanings.some(
    (m) => m.exampleList?.length > 0 || m.noteList?.length > 0
  );

  // Cụm Phrasal Verb cùng động từ gốc (cho thẻ Phrasal Verb, ví dụ: pick up <-> pick on <-> pick at)
  const phrasalClusterInfo = useMemo(() => {
    if (!isPhrasal) return { rootVerb: '', siblings: [], baseVerbVocab: null };
    return getSameRootPhrasalVerbs(vocab, vocabList);
  }, [isPhrasal, vocab, vocabList]);

  // Danh sách thẻ Phrasal Verb độc lập trong kho có cùng động từ gốc với thẻ Verb này (vd thẻ "pick (v)" -> pick up, pick on, pick at)
  const linkedVerbPhrasalVerbs = useMemo(() => {
    if (isPhrasal || isPhrasePos) return [];
    const linked = getLinkedPhrasalVerbsForVerb(vocab, vocabList);
    if (linked.length === 0) return [];
    const existingInlineKeys = new Set(
      phrasalVerbs.map((pv) =>
        normalizePhrasalKey(pv.phrase || pv.collocation || pv.pattern || '')
      )
    );
    return linked.filter((item) => !existingInlineKeys.has(normalizePhrasalKey(item.phrase)));
  }, [isPhrasal, isPhrasePos, vocab, vocabList, phrasalVerbs]);

  // Các từ khác trong cùng Word Family (ẩn chính từ đang hiển thị trên thẻ)
  const otherWordFamilyItems = useMemo(() => {
    if (!Array.isArray(vocab?.wordFamily)) return [];
    const currentKey = (vocab?.word || '').trim().toLowerCase();
    const seen = new Set();
    return vocab.wordFamily.filter((wf) => {
      const normalized = (wf || '').trim().toLowerCase();
      if (!normalized || normalized === currentKey || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }, [vocab?.wordFamily, vocab?.word]);

  // Thẻ có nội dung mở rộng/thu gọn hay không (nhiều nghĩa, ví dụ, ghi chú, đồng/gần nghĩa, pattern, collocation, phrasal verb, word family...)
  const hasCollapsibleContent =
    displayParsedMeanings.length > 1 ||
    hasItemLevelExampleOrNote ||
    hasItemLevelDetails ||
    globalSynonyms.length > 0 ||
    globalCloseMeanings.length > 0 ||
    (isCollocation && allCollocationRootWords.length > 0) ||
    patterns.length > 0 ||
    collocations.length > 0 ||
    relatedCollocationVocabs.length > 0 ||
    phrasalVerbs.length > 0 ||
    linkedVerbPhrasalVerbs.length > 0 ||
    phrasalClusterInfo.siblings.length > 1 ||
    baseSenses.some((b) => b.example || b.note) ||
    otherWordFamilyItems.length > 0;

  const visibleMeanings = isExpanded ? displayParsedMeanings : displayParsedMeanings.slice(0, 1);

  // Xác định các vùng nội dung đang hiển thị để chỉ kẻ đúng 1 đường ngăn (không bị trùng 2 vạch)
  const hasVisiblePhrasalVerbs =
    isExpanded &&
    (linkedVerbPhrasalVerbs.length > 0 ||
      phrasalVerbs.some((pv) => {
        const phraseText = pv.phrase || pv.collocation || pv.pattern || vocab?.word;
        const pvMeaning = pv.meaning || generalMeaning;
        const isDuplicateHeader =
          isPhrasal &&
          (phraseText || '').trim().toLowerCase() === (vocab?.word || '').trim().toLowerCase() &&
          (pvMeaning || '').trim().toLowerCase() === (generalMeaning || '').trim().toLowerCase();
        return !isDuplicateHeader || Boolean(pv.example || pv.note);
      }));

  const hasVisibleBaseSenses =
    isExpanded &&
    patterns.length === 0 &&
    collocations.length === 0 &&
    phrasalVerbs.length === 0 &&
    !hasItemLevelExampleOrNote &&
    baseSenses.some((b) => Boolean(b.example || b.note));

  const hasVisibleMiddleContent =
    isExpanded &&
    (
      (isCollocation && allCollocationRootWords.length > 0) ||
      patterns.length > 0 ||
      collocations.length > 0 ||
      relatedCollocationVocabs.length > 0 ||
      hasVisiblePhrasalVerbs ||
      hasVisibleBaseSenses
    );

  const hasVisibleWordFamily = isExpanded && otherWordFamilyItems.length > 0;

  const hasVisiblePhrasalCluster =
    isExpanded && isPhrasal && phrasalClusterInfo.siblings.length > 1;

  if (!vocab) return null;

  // Cấu hình màu và nhãn cho thẻ Từ loại gắn góc trên trái (đồng bộ kiểu thẻ xN trên cả mobile & PC)
  const getPosCornerMeta = () => {
    const pos = (vocab.pos || vocab.forms?.[0]?.pos || 'v').toLowerCase();
    const countability = vocab.countability || vocab.forms?.[0]?.countability;

    switch (pos) {
      case 'n':
      case 'noun':
        return { label: 'Noun', subLabel: countability || '', bgClass: 'bg-blue-600' };
      case 'v':
      case 'verb':
        return { label: 'Verb', subLabel: '', bgClass: 'bg-crimson-primary' };
      case 'adj':
      case 'adjective':
        return { label: 'Adjective', subLabel: '', bgClass: 'bg-emerald-600' };
      case 'adv':
      case 'adverb':
        return { label: 'Adverb', subLabel: '', bgClass: 'bg-violet-600' };
      case 'phrasal_verb':
      case 'phrasal verb':
        return { label: 'Phrasal Verb', subLabel: '', bgClass: 'bg-teal-600' };
      case 'idiom':
      case 'idioms':
        return { label: 'Idioms / Cụm từ', subLabel: '', bgClass: 'bg-amber-600' };
      case 'collocation':
      case 'collocations':
        return { label: 'Collocation', subLabel: '', bgClass: 'bg-indigo-600' };
      default:
        return { label: vocab.posLabel || pos, subLabel: '', bgClass: 'bg-slate-700' };
    }
  };

  const posCorner = getPosCornerMeta();
  const hasNoteListBadge = noteListCount >= 2;

  return (
    <div
      id={vocab?.id ? `vocab-card-${vocab.id}` : undefined}
      data-vocab-card="true"
      data-word={(vocab?.word || '').toLowerCase()}
      data-vocab-title={vocab?.word || ''}
      data-vocab-phonetic={phonetic || vocab?.phonetic || ''}
      data-vocab-meaning={generalMeaning || ''}
      onMouseEnter={() => vocab?.word && preloadVoice(vocab.word)}
      /* [MOBILE] max-sm:px-4 max-sm:pb-4 max-sm:pt-10 max-sm:rounded-2xl max-sm:gap-3.5: chừa khoảng cho thẻ góc trên trái và gọn trên điện thoại */
      className={`relative isolate bg-white rounded-3xl max-sm:rounded-2xl border border-slate-200/90 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] hover:shadow-[0_10px_30px_-4px_rgba(0,0,0,0.08)] transition-all p-5 sm:p-7 pt-9 sm:pt-10 max-sm:px-4 max-sm:pb-4 max-sm:pt-10 flex flex-col md:flex-row gap-6 max-sm:gap-3.5 lg:gap-[21px] group ${
        isMergePopoverOpen || isMobileActionsOpen ? 'z-30' : ''
      }`}
    >
      {/* Cụm thẻ góc trên trái: [ Từ loại ] nối liền kề [ xN ] (áp dụng cả mobile & PC) */}
      <div className="absolute top-0 left-0 z-20 inline-flex items-stretch max-w-[calc(100%-1rem)]">
        <span
          className={`inline-flex items-center gap-1 h-7 px-3.5 max-sm:px-3 rounded-tl-3xl max-sm:rounded-tl-2xl text-white font-bold text-xs leading-none cursor-default ${posCorner.bgClass} ${
            hasNoteListBadge ? 'border-r border-white/25' : 'rounded-br-2xl'
          }`}
        >
          <span className="truncate">{posCorner.label}</span>
          {posCorner.subLabel && (
            <span className="text-white/80 text-[11px] font-semibold shrink-0">
              {posCorner.subLabel}
            </span>
          )}
        </span>

        {hasNoteListBadge && (
          <span
            className="inline-flex items-center justify-center h-7 min-w-[42px] px-2.5 rounded-br-2xl bg-red-700 text-white text-[13px] font-semibold tabular-nums leading-none cursor-default shrink-0"
            title={
              noteListNames.length > 0
                ? `Có trong ${noteListCount} danh sách: ${noteListNames.join(', ')}`
                : `Có trong ${noteListCount} danh sách`
            }
          >
            x{noteListCount}
          </span>
        )}
      </div>

      {/* Ảnh minh họa mờ dần ở mép phải thẻ (z-10: nằm trên khung hình chữ nhật z-0 của Pattern/Collocation, nhưng nằm dưới chữ z-20) */}
      {cardImageUrl && (
        <div className="pointer-events-none select-none absolute inset-0 rounded-3xl max-sm:rounded-2xl overflow-hidden z-10">
          <img
            src={cardImageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setFailedImageSrc(rawCardImageUrl)}
            className="absolute inset-y-0 right-0 w-1/2 md:w-[42%] h-full object-cover opacity-80 max-sm:opacity-65 group-hover:opacity-90 transition-opacity duration-300 [mask-image:linear-gradient(to_left,black_15%,transparent_95%)] [-webkit-mask-image:linear-gradient(to_left,black_15%,transparent_95%)]"
          />
        </div>
      )}
      
      {/* ======================================================== */}
      {/* CỘT TRÁI: TỪ VỰNG, PHÁT ÂM, PHIÊN ÂM, TỪ LOẠI, TAGS      */}
      {/* ======================================================== */}
      <div
        className={`relative w-full md:w-[270px] lg:w-[340px] shrink-0 flex flex-col justify-between md:border-r md:border-slate-100 md:pr-6 gap-4 max-sm:gap-2 ${
          isMobileActionsOpen || isMergePopoverOpen ? 'z-40' : 'z-20'
        }`}
      >
        
        {/* Top: Word & Speaker button */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1 flex-1 min-w-0">
              <h3 className="font-headline text-2xl max-sm:text-[22px] lg:text-[26px] font-extrabold text-slate-900 tracking-tight leading-snug break-words">
                {vocab.word}
              </h3>
              {!isPhrasePos && (phonetic || vocab.phonetic) && (
                <div className="text-xs font-mono text-slate-400 font-medium">
                  {phonetic || vocab.phonetic}
                </div>
              )}
            </div>

            {/* [MOBILE] max-sm:-mt-4 max-sm:-mr-1: nâng nhẹ cụm nút loa và 3 chấm lên cân đối góc trên phải */}
            <div className="flex items-center gap-1.5 shrink-0 mt-0.5 max-sm:-mt-4 max-sm:-mr-1">
              {/* [MOBILE] Hiển thị trạng thái Sao / Lưu gọn nếu từ đang được đánh dấu */}
              {(isFavorite || isBookmarked) && (
                <div className="hidden max-sm:flex items-center gap-1">
                  {isFavorite && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = toggleVocabStarred(vocab);
                        setIsFavorite(next);
                      }}
                      className="w-7 h-7 rounded-full bg-amber-50 text-amber-500 border border-amber-200/80 flex items-center justify-center shadow-2xs cursor-pointer"
                      title="Bỏ đánh dấu sao"
                      aria-label="Bỏ đánh dấu sao"
                    >
                      <span className="material-symbols-outlined text-[16px]">star</span>
                    </button>
                  )}
                  {isBookmarked && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = toggleVocabBookmarked(vocab);
                        setIsBookmarked(next);
                      }}
                      className="w-7 h-7 rounded-full bg-surface-crimson-subtle text-crimson-primary border border-red-200/80 flex items-center justify-center shadow-2xs cursor-pointer"
                      title="Bỏ lưu danh sách học"
                      aria-label="Bỏ lưu danh sách học"
                    >
                      <span className="material-symbols-outlined text-[16px]">bookmark</span>
                    </button>
                  )}
                </div>
              )}

              {/* [MOBILE] Nút chuông gợi ý gom Collocation (nếu có) */}
              {mergeableCollocations.length > 0 && (
                <div ref={mobileMergePopoverRef} className="relative hidden max-sm:block">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMobileActionsOpen(false);
                      setIsMergePopoverOpen((prev) => !prev);
                    }}
                    title={`Có ${mergeableCollocations.length} collocation lẻ có thể gom vào "${vocab.word}"`}
                    aria-label={`Gợi ý gom ${mergeableCollocations.length} collocation vào từ ${vocab.word}`}
                    className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                      isMergePopoverOpen
                        ? 'bg-slate-900 text-white shadow-sm'
                        : cardImageUrl
                        ? 'bg-white/90 backdrop-blur-md text-slate-600 hover:text-slate-950 shadow-sm ring-1 ring-slate-900/5'
                        : 'bg-slate-100 text-slate-500 hover:text-slate-950'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isMergePopoverOpen ? 'notifications_active' : 'notifications'}
                    </span>
                    <span
                      className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-crimson-primary ${
                        isMergePopoverOpen ? 'ring-2 ring-slate-900' : 'ring-2 ring-white'
                      }`}
                    />
                  </button>

                  {isMergePopoverOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-full mt-2 w-[min(310px,calc(100vw-3rem))] rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="material-symbols-outlined text-[18px] text-indigo-600 shrink-0">
                            call_merge
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 truncate">
                            Gợi ý gom Collocation
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums shrink-0">
                            {mergeableCollocations.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsMergePopoverOpen(false)}
                          className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          title="Đóng"
                        >
                          <span className="material-symbols-outlined text-[15px]">close</span>
                        </button>
                      </div>

                      <div className="px-4 pt-2.5 pb-1 text-[11px] text-slate-500 leading-relaxed">
                        Gom cụm lẻ vào thẳng từ <strong className="text-slate-800">{vocab.word}</strong> (dữ liệu nghĩa, ví dụ và danh sách bài đọc sẽ được giữ nguyên, thẻ lẻ được gỡ bỏ).
                      </div>

                      <div className="p-3 flex flex-col gap-2 max-h-[260px] overflow-y-auto custom-scrollbar">
                        {mergeableCollocations.map((rc) => {
                          const info = extractCollocationContent(rc);
                          const isBusy = mergingColId === (rc.id || rc.word);
                          return (
                            <div
                              key={rc.id || rc.word}
                              className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex flex-col gap-2"
                            >
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span className="text-xs font-bold text-collocation-indigo truncate">
                                  {info.phrase}
                                </span>
                                {info.meaning && (
                                  <span className="text-[11px] text-slate-600 line-clamp-2">
                                    {info.meaning}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => dismissCollocationMerge(vocab, rc)}
                                  className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  Bỏ qua
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setMergingColId(rc.id || rc.word);
                                    try {
                                      await onMergeCollocation(vocab, rc);
                                    } finally {
                                      setMergingColId(null);
                                    }
                                  }}
                                  className="h-7 px-3 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                                >
                                  <span
                                    className={`material-symbols-outlined text-[14px] ${
                                      isBusy ? 'animate-spin' : ''
                                    }`}
                                  >
                                    {isBusy ? 'progress_activity' : 'call_merge'}
                                  </span>
                                  <span>{isBusy ? 'Đang gom...' : 'Gom vào từ này'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {onPronounce && (
                <button
                  type="button"
                  onPointerEnter={() => vocab?.word && preloadVoice(vocab.word)}
                  onFocus={() => vocab?.word && preloadVoice(vocab.word)}
                  onClick={() => onPronounce(vocab.word, audioUrl || vocab.audioUrl)}
                  /* [MOBILE] touch-target: vùng chạm 44px trên cảm ứng */
                  className="touch-target w-9 h-9 rounded-full bg-slate-100 hover:bg-surface-crimson-subtle text-slate-500 hover:text-crimson-primary flex items-center justify-center transition-colors shadow-2xs shrink-0 cursor-pointer"
                  title="Phát âm từ vựng"
                >
                  <span className="material-symbols-outlined text-[19px]">volume_up</span>
                </button>
              )}

              {/* [MOBILE] Nút menu tùy chọn thẻ nằm góc trên phải cạnh nút Loa, bấm mới xổ Sao/Lưu/Sửa/Xóa */}
              <div ref={mobileActionsRef} className="relative hidden max-sm:block">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMergePopoverOpen(false);
                    setIsMobileActionsOpen((prev) => !prev);
                  }}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shadow-2xs shrink-0 cursor-pointer ${
                    isMobileActionsOpen
                      ? 'bg-slate-900 text-white'
                      : cardImageUrl
                      ? 'bg-white/90 backdrop-blur-md text-slate-600 hover:text-slate-900 ring-1 ring-slate-900/5'
                      : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                  }`}
                  title="Tùy chọn thẻ từ vựng"
                  aria-label="Tùy chọn thẻ từ vựng"
                  aria-expanded={isMobileActionsOpen}
                >
                  <span className="material-symbols-outlined text-[19px]">more_vert</span>
                </button>

                {isMobileActionsOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-full mt-1.5 w-44 rounded-2xl bg-white border border-slate-200/90 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const next = toggleVocabStarred(vocab);
                        setIsFavorite(next);
                        setIsMobileActionsOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isFavorite
                          ? 'text-amber-600 bg-amber-50/70'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isFavorite ? 'star' : 'star_outline'}
                      </span>
                      <span>{isFavorite ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = toggleVocabBookmarked(vocab);
                        setIsBookmarked(next);
                        setIsMobileActionsOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isBookmarked
                          ? 'text-crimson-primary bg-surface-crimson-subtle/70'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isBookmarked ? 'bookmark' : 'bookmark_border'}
                      </span>
                      <span>{isBookmarked ? 'Bỏ lưu ôn tập' : 'Lưu ôn tập'}</span>
                    </button>

                    {(onEdit || onDelete) && (
                      <div className="my-1 border-t border-slate-100" />
                    )}

                    {onEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileActionsOpen(false);
                          onEdit(vocab);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-600 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                        <span>Chỉnh sửa</span>
                      </button>
                    )}

                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileActionsOpen(false);
                          onDelete(vocab.id);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                        <span>Xóa từ vựng</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* [MOBILE] Nút đóng khi thẻ hiển thị trong VocabDetailModal */}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className={`hidden max-sm:flex w-9 h-9 rounded-full text-slate-500 hover:text-slate-800 items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    cardImageUrl
                      ? 'bg-white/90 backdrop-blur-md shadow-sm ring-1 ring-slate-900/5'
                      : 'bg-slate-100 hover:bg-slate-200/80'
                  }`}
                  title="Đóng (ESC)"
                  aria-label="Đóng thẻ"
                >
                  <span className="material-symbols-outlined text-[19px]">close</span>
                </button>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================== */}
      {/* CỘT PHẢI: NGHĨA [VI], PATTERNS, COLLOCATIONS, VÍ DỤ/NOTE */}
      {/* ======================================================== */}
      <div className="flex-1 max-sm:min-w-0 flex flex-col gap-4 max-sm:gap-3 justify-between">
        
        {/* HÀNG 1: NGHĨA TIẾNG VIỆT CHUNG VỚI ICON [VI] & ACTIONS */}
        <div
          className={`flex items-start justify-between gap-4 ${
            hasVisibleMiddleContent || hasVisibleWordFamily || hasVisiblePhrasalCluster
              ? 'pb-3 border-b border-slate-100'
              : ''
          }`}
        >
          <div className="relative z-20 flex flex-col gap-3 flex-1 min-w-0">
            {visibleMeanings.map((mItem, mIdx) => (
              <div key={mIdx} className="flex flex-col gap-2 max-sm:min-w-0">
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-bold border border-slate-300/80 shrink-0 mt-0.5 font-mono shadow-2xs">
                    VI
                  </span>
                  <span className="font-bold text-base sm:text-lg text-slate-900 leading-snug">
                    {mItem.text}
                  </span>
                </div>

                {/* Ví dụ & Ghi chú riêng của từng nét nghĩa chung */}
                {isExpanded && (mItem.exampleList?.length > 0 || mItem.noteList?.length > 0) && (
                  <div className="flex flex-col gap-1.5 pt-0.5 pb-1 text-xs">
                    {(mItem.exampleList || []).map((ex, exIdx) => (
                      <div key={`ex-${exIdx}`} className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                        <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                        <span className="italic leading-relaxed text-slate-700">&ldquo;{ex}&rdquo;</span>
                      </div>
                    ))}
                    {(mItem.noteList || []).map((nt, ntIdx) => (
                      <div key={`nt-${ntIdx}`} className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                        <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                        <span className="leading-relaxed text-slate-700">{nt.replace(/^Ghi chú:\s*/i, '')}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Từ đồng nghĩa riêng của từng nét nghĩa */}
                {isExpanded && mItem.synonyms.length > 0 && (
                  /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ đồng nghĩa */
                  <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOpenRelatedGroup) {
                          onOpenRelatedGroup(mItem.synonyms, vocab.word, 'synonym');
                        } else if (onSelectRelatedWord) {
                          onSelectRelatedWord(mItem.synonyms[0], vocab.word);
                        }
                      }}
                      className="inline-flex items-center gap-1 mr-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-800 transition-colors shrink-0 max-sm:whitespace-nowrap cursor-pointer group/lbl"
                      title={`Bấm để mở hộp thoại xem toàn bộ các từ đồng nghĩa (${mItem.synonyms.join(', ')})`}
                    >
                      <span className="material-symbols-outlined text-[13px] text-slate-400 group-hover/lbl:text-slate-700 transition-colors">
                        sync_alt
                      </span>
                      <span>Đồng nghĩa:</span>
                    </button>
                    {mItem.synonyms.map((word, wIdx) => (
                      <button
                        key={wIdx}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelectRelatedWord) {
                            onSelectRelatedWord(word, vocab.word);
                          }
                        }}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200/90 hover:bg-slate-900 hover:border-slate-900 hover:text-white shadow-2xs active:scale-95 transition-all cursor-pointer max-sm:shrink-0 max-sm:whitespace-nowrap"
                        title={`Bấm để mở nhanh thẻ từ vựng: "${word}"`}
                      >
                        <span>{word}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Nghĩa tương đương riêng của từng nét nghĩa */}
                {isExpanded && mItem.closeMeanings.length > 0 && (
                  /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ gần nghĩa */
                  <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onOpenRelatedGroup) {
                          onOpenRelatedGroup(mItem.closeMeanings, vocab.word, 'close');
                        } else if (onSelectRelatedWord) {
                          onSelectRelatedWord(mItem.closeMeanings[0], vocab.word);
                        }
                      }}
                      className="inline-flex items-center gap-1 mr-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-800 transition-colors shrink-0 max-sm:whitespace-nowrap cursor-pointer group/lbl"
                      title={`Bấm để mở hộp thoại xem toàn bộ các từ có nghĩa tương đương (${mItem.closeMeanings.join(', ')})`}
                    >
                      <span className="text-[14px] text-slate-400 group-hover/lbl:text-slate-700 leading-none font-bold transition-colors" aria-hidden="true">≈</span>
                      <span>Nghĩa tương đương:</span>
                    </button>
                    {mItem.closeMeanings.map((word, wIdx) => (
                      <button
                        key={wIdx}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelectRelatedWord) {
                            onSelectRelatedWord(word, vocab.word);
                          }
                        }}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200/90 hover:bg-slate-900 hover:border-slate-900 hover:text-white shadow-2xs active:scale-95 transition-all cursor-pointer max-sm:shrink-0 max-sm:whitespace-nowrap"
                        title={`Bấm để mở nhanh thẻ từ vựng: "${word}"`}
                      >
                        <span>{word}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Hiển thị Từ đồng nghĩa chung nếu chưa hiển thị ở từng nét nghĩa */}
            {isExpanded && !hasItemLevelDetails && globalSynonyms.length > 0 && (
              /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ đồng nghĩa */
              <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenRelatedGroup) {
                      onOpenRelatedGroup(globalSynonyms, vocab.word, 'synonym');
                    } else if (onSelectRelatedWord) {
                      onSelectRelatedWord(globalSynonyms[0], vocab.word);
                    }
                  }}
                  className="inline-flex items-center gap-1 mr-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-800 transition-colors shrink-0 max-sm:whitespace-nowrap cursor-pointer group/lbl"
                  title={`Bấm để mở hộp thoại xem toàn bộ các từ đồng nghĩa (${globalSynonyms.join(', ')})`}
                >
                  <span className="material-symbols-outlined text-[13px] text-slate-400 group-hover/lbl:text-slate-700 transition-colors">
                    sync_alt
                  </span>
                  <span>Đồng nghĩa:</span>
                </button>
                {globalSynonyms.map((word, wIdx) => (
                  <button
                    key={wIdx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectRelatedWord) {
                        onSelectRelatedWord(word, vocab.word);
                      }
                    }}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200/90 hover:bg-slate-900 hover:border-slate-900 hover:text-white shadow-2xs active:scale-95 transition-all cursor-pointer max-sm:shrink-0 max-sm:whitespace-nowrap"
                    title={`Bấm để mở nhanh thẻ từ vựng: "${word}"`}
                  >
                    <span>{word}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Hiển thị Nghĩa tương đương chung nếu chưa hiển thị ở từng nét nghĩa */}
            {isExpanded && !hasItemLevelDetails && globalCloseMeanings.length > 0 && (
              /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ gần nghĩa */
              <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenRelatedGroup) {
                      onOpenRelatedGroup(globalCloseMeanings, vocab.word, 'close');
                    } else if (onSelectRelatedWord) {
                      onSelectRelatedWord(globalCloseMeanings[0], vocab.word);
                    }
                  }}
                  className="inline-flex items-center gap-1 mr-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-800 transition-colors shrink-0 max-sm:whitespace-nowrap cursor-pointer group/lbl"
                  title={`Bấm để mở hộp thoại xem toàn bộ các từ có nghĩa tương đương (${globalCloseMeanings.join(', ')})`}
                >
                  <span className="text-[14px] text-slate-400 group-hover/lbl:text-slate-700 leading-none font-bold transition-colors" aria-hidden="true">≈</span>
                  <span>Nghĩa tương đương:</span>
                </button>
                {globalCloseMeanings.map((word, wIdx) => (
                  <button
                    key={wIdx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onSelectRelatedWord) {
                        onSelectRelatedWord(word, vocab.word);
                      }
                    }}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200/90 hover:bg-slate-900 hover:border-slate-900 hover:text-white shadow-2xs active:scale-95 transition-all cursor-pointer max-sm:shrink-0 max-sm:whitespace-nowrap"
                    title={`Bấm để mở nhanh thẻ từ vựng: "${word}"`}
                  >
                    <span>{word}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Action Buttons: Chuông gợi ý gom Collocation (nếu có) + Bánh răng cài đặt */}
          {/* [MOBILE] max-sm:hidden: trên điện thoại đã gom gọn lên góc trên phải cạnh nút Loa */}
          <div className="relative z-30 flex items-center gap-1.5 shrink-0 -mt-1.5 max-sm:hidden">
            {mergeableCollocations.length > 0 && (
              <div ref={mergePopoverRef} className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMergePopoverOpen((prev) => !prev);
                  }}
                  title={`Có ${mergeableCollocations.length} collocation lẻ có thể gom vào "${vocab.word}"`}
                  aria-label={`Gợi ý gom ${mergeableCollocations.length} collocation vào từ ${vocab.word}`}
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    isMergePopoverOpen
                      ? 'bg-slate-900 text-white shadow-sm'
                      : cardImageUrl
                      ? 'bg-white/85 backdrop-blur-md text-slate-600 hover:text-slate-950 hover:bg-white shadow-sm ring-1 ring-slate-900/5'
                      : 'text-slate-500 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {isMergePopoverOpen ? 'notifications_active' : 'notifications'}
                  </span>
                  <span
                    className={`absolute top-2 right-2 w-2 h-2 rounded-full bg-crimson-primary ${
                      isMergePopoverOpen ? 'ring-2 ring-slate-900' : 'ring-2 ring-white'
                    }`}
                  />
                </button>

                {isMergePopoverOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    /* [MOBILE] không tràn mép trái trên màn hình 320-360px */
                    className="max-sm:w-[calc(100vw-3rem)] max-sm:max-w-[310px] absolute right-0 top-full mt-2 w-[310px] sm:w-[360px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-150"
                  >
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-[18px] text-indigo-600 shrink-0">
                          call_merge
                        </span>
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          Gợi ý gom Collocation
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums shrink-0">
                          {mergeableCollocations.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsMergePopoverOpen(false)}
                        className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        title="Đóng"
                      >
                        <span className="material-symbols-outlined text-[15px]">close</span>
                      </button>
                    </div>

                    <div className="px-4 pt-2.5 pb-1 text-[11px] text-slate-500 leading-relaxed">
                      Gom cụm lẻ vào thẳng từ <strong className="text-slate-800">{vocab.word}</strong> (dữ liệu nghĩa, ví dụ và danh sách bài đọc sẽ được giữ nguyên, thẻ lẻ được gỡ bỏ).
                    </div>

                    <div className="p-3 flex flex-col gap-2 max-h-[260px] overflow-y-auto custom-scrollbar">
                      {mergeableCollocations.map((rc) => {
                        const info = extractCollocationContent(rc);
                        const isBusy = mergingColId === (rc.id || rc.word);
                        return (
                          <div
                            key={rc.id || rc.word}
                            className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex flex-col gap-2"
                          >
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <span className="text-xs font-bold text-collocation-indigo truncate">
                                {info.phrase}
                              </span>
                              {info.meaning && (
                                <span className="text-[11px] text-slate-600 line-clamp-2">
                                  {info.meaning}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-1.5 pt-0.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => dismissCollocationMerge(vocab, rc)}
                                className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                Bỏ qua
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setMergingColId(rc.id || rc.word);
                                  try {
                                    await onMergeCollocation(vocab, rc);
                                  } finally {
                                    setMergingColId(null);
                                  }
                                }}
                                className="h-7 px-3 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
                              >
                                <span
                                  className={`material-symbols-outlined text-[14px] ${
                                    isBusy ? 'animate-spin' : ''
                                  }`}
                                >
                                  {isBusy ? 'progress_activity' : 'call_merge'}
                                </span>
                                <span>{isBusy ? 'Đang gom...' : 'Gom vào từ này'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div
              className={`group/actions flex items-center rounded-xl p-1 transition-all duration-300 ${
                cardImageUrl
                  ? 'bg-white/85 backdrop-blur-md shadow-sm ring-1 ring-slate-900/5'
                  : 'hover:bg-slate-50/90 hover:ring-1 hover:ring-slate-200/80 focus-within:bg-slate-50/90 focus-within:ring-1 focus-within:ring-slate-200/80'
              }`}
            >
              {/* 4 icon sổ theo chiều ngang sang trái khi hover vào icon bánh răng */}
              {/* [MOBILE] Màn hình cảm ứng không có hover: luôn hiện 4 nút thao tác */}
              <div className="flex items-center overflow-hidden max-w-0 opacity-0 group-hover/actions:max-w-[160px] group-hover/actions:opacity-100 group-focus-within/actions:max-w-[160px] group-focus-within/actions:opacity-100 transition-all duration-300 ease-out [@media(hover:none)]:max-w-[160px] [@media(hover:none)]:opacity-100">
                <div className="flex items-center gap-1 pr-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = toggleVocabStarred(vocab);
                      setIsFavorite(next);
                    }}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isFavorite
                        ? 'text-amber-500 hover:text-amber-600 bg-amber-50 shadow-2xs'
                        : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100/80'
                    }`}
                    title={isFavorite ? 'Bỏ đánh dấu sao' : 'Đánh dấu sao (quan trọng)'}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {isFavorite ? 'star' : 'star_outline'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = toggleVocabBookmarked(vocab);
                      setIsBookmarked(next);
                    }}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isBookmarked
                        ? 'text-crimson-primary hover:text-crimson-dark bg-surface-crimson-subtle shadow-2xs'
                        : 'text-slate-400 hover:text-crimson-primary hover:bg-slate-100/80'
                    }`}
                    title={isBookmarked ? 'Bỏ lưu danh sách học' : 'Lưu vào danh sách cần ôn'}
                  >
                    <span className="material-symbols-outlined text-[19px]">
                      {isBookmarked ? 'bookmark' : 'bookmark_border'}
                    </span>
                  </button>

                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(vocab)}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Chỉnh sửa từ vựng này"
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                  )}

                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(vocab.id)}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Xóa từ vựng này"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Icon bánh răng (Setting) */}
              <button
                type="button"
                className="w-8 h-8 rounded-lg text-slate-400 group-hover/actions:text-slate-700 group-hover/actions:bg-slate-100/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Tùy chọn thẻ từ vựng"
                aria-label="Tùy chọn thẻ từ vựng"
              >
                <span className="material-symbols-outlined text-[19px] transition-transform duration-300 group-hover/actions:rotate-90">
                  settings
                </span>
              </button>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className={`w-9 h-9 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  cardImageUrl ? 'bg-white/85 backdrop-blur-md shadow-sm ring-1 ring-slate-900/5' : ''
                }`}
                title="Đóng (ESC)"
                aria-label="Đóng thẻ"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            )}
          </div>
        </div>

        {/* HÀNG 1.5: TỪ GỐC LIÊN KẾT CỦA COLLOCATION (BÊN DƯỚI ĐƯỜNG KẺ BORDER-B) */}
        {isExpanded && isCollocation && allCollocationRootWords.length > 0 && (
          /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ gốc liên kết */
          <div className="relative z-20 flex flex-wrap items-center gap-1.5 text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full">
            <span className="inline-flex items-center gap-1 mr-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 max-sm:whitespace-nowrap">
              <span className="material-symbols-outlined text-[13px] text-slate-400">
                link
              </span>
              <span>Từ gốc liên kết:</span>
            </span>
            {allCollocationRootWords.map((word, wIdx) => (
              <button
                key={wIdx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectRelatedWord) {
                    onSelectRelatedWord(word, vocab.word);
                  }
                }}
                className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-white/95 text-slate-800 border border-slate-200/90 hover:bg-slate-900 hover:border-slate-900 hover:text-white shadow-2xs active:scale-95 transition-all cursor-pointer max-sm:shrink-0 max-sm:whitespace-nowrap"
                title={`Bấm để mở nhanh thẻ từ vựng gốc: "${word}"`}
              >
                <span>{word}</span>
              </button>
            ))}
          </div>
        )}

        {/* HÀNG 2: MẪU PATTERN CẤU TRÚC (1 tiêu đề nhóm phía trên, không lặp badge PATTERN) */}
        {isExpanded && patterns.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="relative z-20 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span className="material-symbols-outlined text-[14px] text-crimson-primary">account_tree</span>
                <span>Pattern</span>
              </span>
              {patterns.length > 1 && (
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  ({patterns.length})
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              {patterns.map((pat, pIdx) => (
                <div
                  key={`p-${pIdx}`}
                  className="relative p-3.5 rounded-2xl flex flex-col gap-2 max-sm:min-w-0 group/pat"
                >
                  {/* Khung nền hình chữ nhật ở tầng z-0 (nằm dưới ảnh minh họa z-10) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-slate-50/80 border border-slate-200/70 group-hover/pat:border-slate-300 transition-colors z-0"
                  />

                  {/* Pattern thẳng hàng với Nghĩa (z-20: luôn nổi trên ảnh minh họa) */}
                  {/* [MOBILE] giữ trên cùng 1 hàng, phần dài hơn sẽ cuộn ngang mượt mà */}
                  <div className="relative z-20 flex items-center gap-2.5 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:gap-2 no-scrollbar max-sm:w-full">
                    <span className="font-mono text-xs sm:text-sm font-bold text-crimson-primary bg-white px-2.5 py-0.5 rounded-lg border border-red-200/70 shadow-2xs max-sm:shrink-0 max-sm:whitespace-nowrap">
                      {pat.pattern}
                    </span>
                    <span className="text-slate-300 font-bold max-sm:shrink-0">—</span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:pr-1">
                      {pat.meaning || generalMeaning}
                    </span>
                  </div>

                  {/* Bên dưới: Ví dụ hoặc Ghi chú */}
                  {isExpanded && (pat.example || pat.note) && (
                    <>
                      <div aria-hidden="true" className="h-px w-full bg-slate-200/60" />
                      <div className="relative z-20 flex flex-col gap-1.5 text-xs">
                        {pat.example && (
                          <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                            <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                            <span className="italic leading-relaxed text-slate-700">&ldquo;{pat.example}&rdquo;</span>
                          </div>
                        )}
                        {pat.note && (
                          <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                            <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                            <span className="leading-relaxed text-slate-700">{pat.note.replace(/^Ghi chú:\s*/i, '')}</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HÀNG 3: COLLOCATIONS (Thống nhất 1 giao diện chuẩn cho cả collocation trực tiếp & liên kết trong kho) */}
        {isExpanded && unifiedCollocations.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="relative z-20 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span className="material-symbols-outlined text-[14px] text-indigo-600">link</span>
                <span>Collocation</span>
              </span>
              {unifiedCollocations.length > 1 && (
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  ({unifiedCollocations.length})
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              {unifiedCollocations.map((col) => {
                const canOpenLinked = Boolean(col.linkedWord && onSelectRelatedWord);
                return (
                  <div
                    key={col.key}
                    onClick={
                      canOpenLinked
                        ? (e) => {
                            e.stopPropagation();
                            onSelectRelatedWord(col.linkedWord, vocab.word);
                          }
                        : undefined
                    }
                    title={
                      canOpenLinked
                        ? `Bấm để mở thẻ Collocation: "${col.linkedWord}"`
                        : undefined
                    }
                    className={`relative p-3.5 rounded-2xl flex flex-col gap-2 max-sm:min-w-0 group/col ${
                      canOpenLinked ? 'cursor-pointer' : ''
                    }`}
                  >
                    {/* Khung nền hình chữ nhật ở tầng z-0 (nằm dưới ảnh minh họa z-10) */}
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-2xl bg-indigo-50/40 border border-indigo-100/90 transition-colors z-0 ${
                        canOpenLinked
                          ? 'group-hover/col:bg-indigo-50/75 group-hover/col:border-indigo-300'
                          : 'group-hover/col:border-indigo-200'
                      }`}
                    />

                    {/* Collocation thẳng hàng với Nghĩa (z-20: luôn nổi trên ảnh minh họa) */}
                    {/* [MOBILE] giữ trên cùng 1 hàng, phần dài hơn sẽ cuộn ngang mượt mà */}
                    <div className="relative z-20 flex items-center gap-2.5 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:gap-2 no-scrollbar max-sm:w-full">
                      <span className="text-xs sm:text-sm font-bold text-collocation-indigo bg-white px-2.5 py-0.5 rounded-lg border border-indigo-200/70 shadow-2xs max-sm:shrink-0 max-sm:whitespace-nowrap">
                        {col.phrase}
                      </span>
                      {col.meaning && (
                        <>
                          <span className="text-slate-300 font-bold max-sm:shrink-0">—</span>
                          <span className="text-xs sm:text-sm font-semibold text-slate-800 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:pr-1">
                            {col.meaning}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Bên dưới: Ví dụ hoặc Ghi chú */}
                    {isExpanded && (col.example || col.note) && (
                      <>
                        <div aria-hidden="true" className="h-px w-full bg-indigo-100/70" />
                        <div className="relative z-20 flex flex-col gap-1.5 text-xs">
                          {col.example && (
                            <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                              <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                              <span className="italic leading-relaxed text-slate-700">&ldquo;{col.example}&rdquo;</span>
                            </div>
                          )}
                          {col.note && (
                            <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                              <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                              <span className="leading-relaxed text-slate-700">{col.note.replace(/^Ghi chú:\s*/i, '')}</span>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* HÀNG 3.5: NHÓM PHRASAL VERBS (1 tiêu đề nhóm phía trên, gộp cả phrasal verb trực tiếp & liên kết theo động từ gốc) */}
        {isExpanded && hasVisiblePhrasalVerbs && (() => {
          const nonDupInlineCount = phrasalVerbs.filter((pv) => {
            const phraseText = pv.phrase || pv.collocation || pv.pattern || vocab.word;
            const pvMeaning = pv.meaning || generalMeaning;
            return !(
              isPhrasal &&
              (phraseText || '').trim().toLowerCase() === (vocab.word || '').trim().toLowerCase() &&
              (pvMeaning || '').trim().toLowerCase() === (generalMeaning || '').trim().toLowerCase()
            );
          }).length;
          const totalHeaderCount = nonDupInlineCount + linkedVerbPhrasalVerbs.length;

          return (
            <div className="flex flex-col gap-2">
              {totalHeaderCount > 0 && (
                <div className="relative z-20 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <span className="material-symbols-outlined text-[14px] text-teal-600">extension</span>
                    <span>Phrasal Verb</span>
                  </span>
                  {totalHeaderCount > 1 && (
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                      ({totalHeaderCount})
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-col gap-2.5 empty:hidden">
                {phrasalVerbs.map((pv, pvIdx) => {
                  const phraseText = pv.phrase || pv.collocation || pv.pattern || vocab.word;
                  const pvMeaning = pv.meaning || generalMeaning;
                  const isDuplicateHeader =
                    isPhrasal &&
                    (phraseText || '').trim().toLowerCase() === (vocab.word || '').trim().toLowerCase() &&
                    (pvMeaning || '').trim().toLowerCase() === (generalMeaning || '').trim().toLowerCase();
                  const hasDetails = isExpanded && (pv.example || pv.note);

                  if (isDuplicateHeader && !hasDetails) return null;

                  if (isDuplicateHeader) {
                    return (
                      <div
                        key={`pv-${pvIdx}`}
                        className="relative p-3.5 rounded-2xl flex flex-col gap-1.5 text-xs"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-2xl bg-slate-50/70 border border-slate-200/60 z-0"
                        />
                        <div className="relative z-20 flex flex-col gap-1.5">
                          {pv.example && (
                            <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                              <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                              <span className="italic leading-relaxed text-slate-700">&ldquo;{pv.example}&rdquo;</span>
                            </div>
                          )}
                          {pv.note && (
                            <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                              <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                              <span className="leading-relaxed text-slate-700">{pv.note.replace(/^Ghi chú:\s*/i, '')}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`pv-${pvIdx}`}
                      className="relative p-3.5 rounded-2xl flex flex-col gap-2 max-sm:min-w-0 group/pv"
                    >
                      {/* Khung nền hình chữ nhật ở tầng z-0 (nằm dưới ảnh minh họa z-10) */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-2xl bg-teal-50/40 border border-teal-100/90 group-hover/pv:border-teal-200 transition-colors z-0"
                      />

                      {/* Phrasal Verb thẳng hàng với Nghĩa (z-20: luôn nổi trên ảnh minh họa) */}
                      {/* [MOBILE] giữ trên cùng 1 hàng, phần dài hơn sẽ cuộn ngang mượt mà */}
                      <div className="relative z-20 flex items-center gap-2.5 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:gap-2 no-scrollbar max-sm:w-full">
                        <span className="text-xs sm:text-sm font-bold font-mono text-teal-900 bg-white px-2.5 py-0.5 rounded-lg border border-teal-200/70 shadow-2xs max-sm:shrink-0 max-sm:whitespace-nowrap">
                          {phraseText}
                        </span>
                        <span className="text-slate-300 font-bold max-sm:shrink-0">—</span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:pr-1">
                          {pvMeaning}
                        </span>
                      </div>

                      {/* Bên dưới: Ví dụ hoặc Ghi chú */}
                      {isExpanded && (pv.example || pv.note) && (
                        <>
                          <div aria-hidden="true" className="h-px w-full bg-teal-100/70" />
                          <div className="relative z-20 flex flex-col gap-1.5 text-xs">
                            {pv.example && (
                              <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                                <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                                <span className="italic leading-relaxed text-slate-700">&ldquo;{pv.example}&rdquo;</span>
                              </div>
                            )}
                            {pv.note && (
                              <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                                <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                                <span className="leading-relaxed text-slate-700">{pv.note.replace(/^Ghi chú:\s*/i, '')}</span>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}

                {/* Các thẻ Phrasal Verb độc lập trong kho có cùng động từ gốc với thẻ Verb này */}
                {linkedVerbPhrasalVerbs.map((linkedPv) => {
                  const canOpen = Boolean(onSelectRelatedWord && (linkedPv.vocab?.word || linkedPv.phrase));
                  return (
                    <div
                      key={linkedPv.key}
                      onClick={
                        canOpen
                          ? (e) => {
                              e.stopPropagation();
                              onSelectRelatedWord(linkedPv.vocab?.word || linkedPv.phrase, vocab.word);
                            }
                          : undefined
                      }
                      title={
                        canOpen
                          ? `Bấm để mở thẻ Phrasal Verb: "${linkedPv.phrase}"`
                          : undefined
                      }
                      className={`relative p-3.5 rounded-2xl flex flex-col gap-2 max-sm:min-w-0 group/pv ${
                        canOpen ? 'cursor-pointer' : ''
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 rounded-2xl bg-teal-50/40 border border-teal-100/90 transition-colors z-0 ${
                          canOpen
                            ? 'group-hover/pv:bg-teal-50/75 group-hover/pv:border-teal-300'
                            : 'group-hover/pv:border-teal-200'
                        }`}
                      />
                      {/* [MOBILE] giữ trên cùng 1 hàng, phần dài hơn sẽ cuộn ngang mượt mà */}
                      <div className="relative z-20 flex items-center gap-2.5 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:gap-2 no-scrollbar max-sm:w-full">
                        <span className="text-xs sm:text-sm font-bold font-mono text-teal-900 bg-white px-2.5 py-0.5 rounded-lg border border-teal-200/70 shadow-2xs max-sm:shrink-0 max-sm:whitespace-nowrap">
                          {linkedPv.phrase}
                        </span>
                        {linkedPv.meaning && (
                          <>
                            <span className="text-slate-300 font-bold max-sm:shrink-0">—</span>
                            <span className="text-xs sm:text-sm font-semibold text-slate-800 max-sm:shrink-0 max-sm:whitespace-nowrap max-sm:pr-1">
                              {linkedPv.meaning}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* HÀNG 4: NẾU LÀ BASE HOẶC IDIOM KHÔNG CÓ PATTERN/COLLOCATION */}
        {isExpanded && patterns.length === 0 && collocations.length === 0 && phrasalVerbs.length === 0 && !hasItemLevelExampleOrNote && baseSenses.length > 0 && (
          <div className="flex flex-col gap-2">
            {baseSenses.map((base, bIdx) => (
              (base.example || base.note) && (
                <div key={`b-${bIdx}`} className="relative p-3.5 rounded-2xl flex flex-col gap-1.5 text-xs">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-slate-50/70 border border-slate-200/60 z-0"
                  />
                  <div className="relative z-20 flex flex-col gap-1.5">
                    {base.example && (
                      <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                        <span className="font-semibold text-slate-700 text-[11px] not-italic shrink-0">Ví dụ:</span>
                        <span className="italic leading-relaxed text-slate-700">&ldquo;{base.example}&rdquo;</span>
                      </div>
                    )}
                    {base.note && (
                      <div className="flex items-start gap-2 text-slate-700 pl-2.5 border-l-2 border-slate-700">
                        <span className="font-semibold text-slate-700 text-[11px] shrink-0">Ghi chú:</span>
                        <span className="leading-relaxed text-slate-700">{base.note.replace(/^Ghi chú:\s*/i, '')}</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            ))}
          </div>
        )}

        {/* FOOTER CỦA CARD: WORD FAMILY (KHI MỞ RỘNG) + NÚT THU GỌN/XEM THÊM & NÚT DANH SÁCH (GÓC DƯỚI PHẢI) */}
        {hasVisibleWordFamily && (
          /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều từ trong Word Family */
          <div
            className={`flex items-center gap-1.5 flex-wrap text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full ${
              hasVisibleMiddleContent ? 'pt-2.5 border-t border-slate-100' : ''
            }`}
          >
            <span className="relative z-20 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mr-0.5 shrink-0 max-sm:whitespace-nowrap">
              <span className="material-symbols-outlined text-[13px]">home</span>
              Word Family:
            </span>
            {otherWordFamilyItems.map((wf, wIdx) => (
              <button
                key={wIdx}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectRelatedWord) {
                    onSelectRelatedWord(wf, vocab.word);
                  }
                }}
                title={`Bấm để mở nhanh thẻ từ vựng: "${wf}"`}
                className="relative z-20 inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] border bg-white/95 text-slate-700 border-slate-200/90 font-medium hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900 transition-all cursor-pointer active:scale-95 max-sm:shrink-0 max-sm:whitespace-nowrap"
              >
                <span>{wf}</span>
              </button>
            ))}
          </div>
        )}

        {/* FOOTER CỦA CARD: CỤM PHRASAL VERB CÙNG ĐỘNG TỪ GỐC (KHI MỞ RỘNG) */}
        {hasVisiblePhrasalCluster && (
          /* [MOBILE] cuộn ngang mượt trên 1 hàng khi có nhiều cụm động từ cùng gốc */
          <div
            className={`flex items-center gap-1.5 flex-wrap text-xs max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:w-full ${
              hasVisibleMiddleContent || hasVisibleWordFamily
                ? 'pt-2.5 border-t border-slate-100'
                : ''
            }`}
          >
            <span className="relative z-20 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mr-0.5 shrink-0 max-sm:whitespace-nowrap">
              <span className="material-symbols-outlined text-[13px] text-teal-600">extension</span>
              Cùng gốc {phrasalClusterInfo.rootVerb}:
            </span>
            {phrasalClusterInfo.siblings.map((sib) => {
              const isCurrentPhrase =
                normalizePhrasalKey(sib.phrase) === normalizePhrasalKey(vocab.word);
              return (
                <button
                  key={sib.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isCurrentPhrase && onSelectRelatedWord) {
                      onSelectRelatedWord(sib.vocab?.word || sib.phrase, vocab.word);
                    }
                  }}
                  title={
                    isCurrentPhrase
                      ? `Đang xem "${sib.phrase}"`
                      : `Bấm để mở nhanh thẻ Phrasal Verb: "${sib.phrase}"${sib.meaning ? ` — ${sib.meaning}` : ''}`
                  }
                  className={`relative z-20 inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] border shadow-2xs transition-all max-sm:shrink-0 max-sm:whitespace-nowrap ${
                    isCurrentPhrase
                      ? 'bg-slate-100 text-slate-900 border-slate-300 font-bold cursor-default'
                      : 'bg-white/95 text-slate-700 border-slate-200/90 font-medium hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900 cursor-pointer active:scale-95'
                  }`}
                >
                  <span>{sib.phrase}</span>
                </button>
              );
            })}
          </div>
        )}

        {(hasCollapsibleContent || (showReadingList && readingListItems.length > 0)) && (
          /* [MOBILE] max-sm:flex-nowrap: giữ "Thu gọn" bên trái và dải danh sách bài đọc cuộn ngang trên 1 hàng bên phải */
          <div className="relative z-20 flex items-center justify-between gap-2 flex-wrap max-sm:flex-nowrap max-sm:gap-2.5 mt-auto pt-1">
            {hasCollapsibleContent ? (
              <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-crimson-primary transition-colors cursor-pointer select-none max-sm:shrink-0 max-sm:whitespace-nowrap"
              >
                <span>{isExpanded ? 'Thu gọn' : 'Xem thêm'}</span>
                <span className="material-symbols-outlined text-[16px]">
                  {isExpanded ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            ) : (
              <span className="max-sm:hidden" />
            )}

            {showReadingList && readingListItems.length > 0 && (
              /* [MOBILE] cuộn ngang khi nằm trong nhiều danh sách bài đọc; phần tử đầu max-sm:ml-auto để khi ít vẫn căn sát phải */
              <div className="flex items-center justify-end gap-1.5 flex-wrap ml-auto max-sm:flex-1 max-sm:min-w-0 max-sm:flex-nowrap max-sm:justify-start max-sm:overflow-x-auto no-scrollbar">
                {readingListItems.map((listItem, idx) => {
                  const canNavigate = Boolean(onSelectReadingList && listItem.id);
                  return (
                    <button
                      key={listItem.id || `${listItem.label}-${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canNavigate) {
                          onSelectReadingList(listItem.id);
                        }
                      }}
                      disabled={!canNavigate}
                      title={
                        canNavigate
                          ? `Mở danh sách "${listItem.label}"`
                          : listItem.label
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all duration-150 max-sm:shrink-0 max-sm:whitespace-nowrap ${
                        idx === 0 ? 'max-sm:ml-auto' : ''
                      } ${
                        cardImageUrl
                          ? 'bg-white/95 backdrop-blur-md text-slate-800 border-slate-200/95 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200/95 shadow-2xs'
                      } ${
                        canNavigate
                          ? 'hover:bg-slate-900 hover:text-white hover:border-slate-900 cursor-pointer active:scale-95'
                          : 'cursor-default opacity-80'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px] opacity-80">list_alt</span>
                      <span className="max-w-[200px] truncate">{listItem.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>

    </div>
  );
}
