import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getVocabNoteListIds } from './utils/vocabLists';
import {
  isStandaloneReadingVault,
  STANDALONE_READING_VAULT_CODE,
  STANDALONE_READING_VAULT_TITLE,
} from './features/reading-lists/utils/passageTaxonomy';
import { toQuestionSetPayload } from './features/reading-lists/components/questions/questionModel';
import { extractCollocationContent } from './utils/collocationMergePrefs';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import MasterListPage from './features/vocabulary/pages/MasterListPage';
import ReadingListView from './features/reading-lists/pages/ReadingListView';
import ListVocabularyPage from './features/reading-lists/pages/ListVocabularyPage';
import ReadingListsOverviewPage from './features/reading-lists/pages/ReadingListsOverviewPage';
import WordFamiliesPage from './features/vocabulary/pages/WordFamiliesPage';
import PhrasalVerbsPage from './features/vocabulary/pages/PhrasalVerbsPage';
import CategoryView from './features/categories/pages/CategoryView';
import TopicVocabularyPage from './features/categories/pages/TopicVocabularyPage';
import AddVocabModal from './features/vocabulary/components/AddVocabModal';
import VocabDetailModal from './features/vocabulary/components/VocabDetailModal';
import RelatedVocabGroupModal from './features/vocabulary/components/RelatedVocabGroupModal';
import FlashcardStage from './features/vocabulary/components/FlashcardStage';
import FlashcardGatherOverlay from './features/vocabulary/components/FlashcardGatherOverlay';
import {
  getFlashcardVocabKey,
  loadFlashcardSessionFromStorage,
  clearFlashcardSessionFromStorage,
} from './features/vocabulary/utils/flashcardStorage';
import {
  loadVocabDraft,
} from './features/vocabulary/utils/vocabDraftStorage';
import { speakVocabVoice, preloadVoices, stopVoicePlayback } from './utils/voiceEngine';
import QuizStage from './features/quiz/components/QuizStage';
import { useIsCompactLayout, isCompactLayout, isTouchDevice } from './hooks/useMediaQuery'; // [MOBILE]
import QuizPortalOverlay from './features/quiz/components/QuizPortalOverlay';
import {
  loadQuizSessionFromStorage,
  clearQuizSessionFromStorage,
} from './features/quiz/utils/quizEngine';
import AddReadingListModal from './features/reading-lists/components/AddReadingListModal';
import AddNoteFolderModal from './features/reading-lists/components/AddNoteFolderModal';
import CategoryModal from './components/CategoryModal';
import NotificationModal from './components/NotificationModal';
import DeleteOptionsModal from './components/DeleteOptionsModal';
import Toast from './components/Toast';
import HomePage from './features/home/pages/HomePage';
import EnterWorkspaceOverlay2D from './features/home/components/EnterWorkspaceOverlay2D';
import LoginPage from './features/auth/pages/LoginPage';
import ForgotPasswordPage from './features/auth/pages/ForgotPasswordPage';
import RegisterPage from './features/auth/pages/RegisterPage';
import VerifyOtpPage from './features/auth/pages/VerifyOtpPage';
import LoginLaunchOverlay from './features/auth/components/LoginLaunchOverlay';
import ProfilePage from './features/profile/pages/ProfilePage';

import { vocabApi } from './api/vocabApi';
import { categoryApi } from './api/categoryApi';
import { noteListApi } from './api/noteListApi';
import RedeemShareCodeModal from './features/reading-lists/components/RedeemShareCodeModal'; // [READING]
import { noteFolderApi } from './api/noteFolderApi';
import { wordFamilyApi } from './api/wordFamilyApi';
import { authApi } from './api/authApi';

import {
  initialVocabList,
  initialReadingLists,
  initialCategories,
} from './data/mockData';

// Lấy danh sách ID reading list mà một từ vựng đang thuộc về
const getVocabListIds = (vocab) => getVocabNoteListIds(vocab);

// Từ vựng bị ảnh hưởng khi xóa các danh sách: `exclusive` là những từ không còn thuộc danh sách nào khác
const getVocabImpact = (vocabs, listIds) => {
  const idSet = new Set(listIds.map(String));
  const linked = (vocabs || []).filter((v) => getVocabListIds(v).some((id) => idSet.has(id)));
  const exclusive = linked.filter((v) => getVocabListIds(v).every((id) => idSet.has(id)));
  return { linked, exclusive };
};

const applySavedReadingListOrder = (lists) => {
  if (!Array.isArray(lists) || lists.length === 0) return lists;
  try {
    const saved = localStorage.getItem('reading_list_custom_order');
    if (saved) {
      const orderIds = JSON.parse(saved);
      if (Array.isArray(orderIds) && orderIds.length > 0) {
        const map = new Map(orderIds.map((id, idx) => [String(id), idx]));
        return [...lists].sort((a, b) => {
          const oa = map.has(String(a.id)) ? map.get(String(a.id)) : 999999;
          const ob = map.has(String(b.id)) ? map.get(String(b.id)) : 999999;
          return oa - ob;
        });
      }
    }
  } catch {}
  return lists;
};

const applySavedNoteFolderOrder = (folders) => {
  if (!Array.isArray(folders) || folders.length === 0) return folders;
  try {
    const saved = localStorage.getItem('note_folder_custom_order');
    if (saved) {
      const orderIds = JSON.parse(saved);
      if (Array.isArray(orderIds) && orderIds.length > 0) {
        const map = new Map(orderIds.map((id, idx) => [String(id), idx]));
        return [...folders].sort((a, b) => {
          const oa = map.has(String(a.id)) ? map.get(String(a.id)) : 999999;
          const ob = map.has(String(b.id)) ? map.get(String(b.id)) : 999999;
          return oa - ob;
        });
      }
    }
  } catch {}
  return folders;
};

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('current_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [vocabList, setVocabList] = useState(initialVocabList);
  const [readingLists, setReadingLists] = useState(() => applySavedReadingListOrder(initialReadingLists));
  const [noteFolders, setNoteFolders] = useState([]);
  const [categories, setCategories] = useState(initialCategories);
  const [wordFamilies, setWordFamilies] = useState([]);
  const [isBackendConnected, setIsBackendConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastMutation, setLastMutation] = useState(null);
  const [pendingRegistrationData, setPendingRegistrationData] = useState(() => {
    try {
      const saved = sessionStorage.getItem('pending_registration');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Phân tích trạng thái điều hướng từ URL hoặc sessionStorage để giữ tab khi F5
  const parseNavState = () => {
    if (typeof window === 'undefined') return { view: 'home', listId: null, category: null };
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);

    if (path === '/login') return { view: 'login', listId: null, category: null };
    if (path === '/forgot-password') return { view: 'forgot-password', listId: null, category: null };
    if (path === '/register') return { view: 'register', listId: null, category: null };
    if (path === '/verify-otp') return { view: 'verify-otp', listId: null, category: null };
    if (path === '/profile') return { view: 'profile', listId: null, category: null };
    if (path === '/' || path === '') return { view: 'home', listId: null, category: null };

    if (path === '/vocab' || path === '/lms') {
      const tab = params.get('tab') || params.get('view');
      const listParam = params.get('list') || params.get('listId');
      const catParam = params.get('category') || params.get('cat');
      const folderParam = params.get('folder');

      if (listParam) {
        const parsedListId = listParam;
        const passageParam = params.get('passage') || null;
        return { view: 'reading-list', listId: parsedListId, passageId: passageParam, category: null };
      }
      if (folderParam) {
        return { view: 'folder', listId: null, category: null, folderId: folderParam };
      }
      if (catParam) {
        return { view: 'category', listId: null, category: decodeURIComponent(catParam) };
      }
      if (tab === 'profile') {
        return { view: 'profile', listId: null, category: null };
      }
      if (tab === 'word-families' || tab === 'families') {
        return { view: 'word-families', listId: null, category: null };
      }
      if (tab === 'phrasal-verbs' || tab === 'phrasal') {
        return { view: 'phrasal-verbs', listId: null, category: null };
      }
      if (tab === 'list-vocabulary' || tab === 'list vocabulary' || tab === 'lists') {
        return { view: 'list-vocabulary', listId: null, category: null };
      }
      if (tab === 'reading-lists' || tab === 'reading lists' || tab === 'readings') {
        return { view: 'reading-lists', listId: null, category: null };
      }
      if (tab === 'topic-vocabulary' || tab === 'topic vocabulary' || tab === 'topics' || tab === 'categories') {
        return { view: 'topic-vocabulary', listId: null, category: null };
      }

      // Fallback từ sessionStorage nếu người dùng F5 trên URL /vocab
      try {
        const savedView = sessionStorage.getItem('last_vocab_view');
        const savedListId = sessionStorage.getItem('last_vocab_list_id');
        const savedPassageId = sessionStorage.getItem('last_vocab_passage_id');
        const savedCat = sessionStorage.getItem('last_vocab_category');
        const savedFolderId = sessionStorage.getItem('last_vocab_folder_id');

        if (savedView === 'reading-list' && savedListId) {
          const parsedSavedId = savedListId;
          return { view: 'reading-list', listId: parsedSavedId, passageId: savedPassageId || null, category: null };
        }
        if (savedView === 'folder' && savedFolderId) {
          return { view: 'folder', listId: null, category: null, folderId: savedFolderId };
        }
        if (savedView === 'category' && savedCat) {
          return { view: 'category', listId: null, category: savedCat };
        }
        if (savedView === 'profile') {
          return { view: 'profile', listId: null, category: null };
        }
        if (savedView === 'word-families') {
          return { view: 'word-families', listId: null, category: null };
        }
        if (savedView === 'phrasal-verbs') {
          return { view: 'phrasal-verbs', listId: null, category: null };
        }
        if (savedView === 'list-vocabulary') {
          return { view: 'list-vocabulary', listId: null, category: null };
        }
        if (savedView === 'topic-vocabulary') {
          return { view: 'topic-vocabulary', listId: null, category: null };
        }
        if (savedView === 'reading-lists') {
          return { view: 'reading-lists', listId: null, category: null };
        }
      } catch (e) {}

      return { view: 'master', listId: null, category: null };
    }

    return { view: 'home', listId: null, category: null };
  };

  const VOCAB_FILTER_PREFS_STORAGE_KEY = 'lexiconvocab_vocab_filter_prefs_v2';
  const VALID_POS_FILTERS = new Set(['all', 'n', 'v', 'adj', 'adv', 'phrasal_verb', 'idiom', 'collocation']);
  const VALID_VOCAB_SORTS = new Set(['newest', 'oldest', 'az', 'za', 'starred', 'bookmarked']);
  const DEFAULT_VOCAB_FILTER_PREFS = { selectedPos: 'all', sortBy: 'newest' };

  const loadVocabFilterPrefsByScope = () => {
    try {
      const raw = localStorage.getItem(VOCAB_FILTER_PREFS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const sanitized = {};
      for (const [scopeKey, entry] of Object.entries(parsed)) {
        if (!entry || typeof entry !== 'object') continue;
        const pos = VALID_POS_FILTERS.has(entry.selectedPos) ? entry.selectedPos : 'all';
        const sort = VALID_VOCAB_SORTS.has(entry.sortBy) ? entry.sortBy : 'newest';
        sanitized[scopeKey] = { selectedPos: pos, sortBy: sort };
      }
      return sanitized;
    } catch {
      return {};
    }
  };

  const initialNav = parseNavState();
  const [currentView, setCurrentView] = useState(initialNav.view);
  const [selectedReadingListId, setSelectedReadingListId] = useState(initialNav.listId);
  const [selectedCategory, setSelectedCategory] = useState(initialNav.category);
  const [selectedFolderId, setSelectedFolderId] = useState(initialNav.folderId || null);
  const [vocabFilterPrefsByScope, setVocabFilterPrefsByScope] = useState(loadVocabFilterPrefsByScope);
  const [searchTerm, setSearchTerm] = useState('');

  // Mỗi màn hình (All Vocabulary, từng List Vocabulary, từng Topic Vocabulary) giữ bộ lọc & sắp xếp độc lập
  const activeFilterScope =
    currentView === 'reading-list' && selectedReadingListId
      ? `list:${selectedReadingListId}`
      : currentView === 'category' && selectedCategory
      ? `category:${selectedCategory}`
      : 'master';

  const activeScopeFilterPrefs = vocabFilterPrefsByScope[activeFilterScope] || DEFAULT_VOCAB_FILTER_PREFS;
  const selectedPos = activeScopeFilterPrefs.selectedPos;
  const sortBy = activeScopeFilterPrefs.sortBy;

  const setSelectedPos = useCallback(
    (nextPos) => {
      setVocabFilterPrefsByScope((prev) => {
        const current = prev[activeFilterScope] || DEFAULT_VOCAB_FILTER_PREFS;
        const resolved = typeof nextPos === 'function' ? nextPos(current.selectedPos) : nextPos;
        const safePos = VALID_POS_FILTERS.has(resolved) ? resolved : 'all';
        if (current.selectedPos === safePos && prev[activeFilterScope]) return prev;
        return {
          ...prev,
          [activeFilterScope]: { ...current, selectedPos: safePos },
        };
      });
    },
    [activeFilterScope]
  );

  const setSortBy = useCallback(
    (nextSort) => {
      setVocabFilterPrefsByScope((prev) => {
        const current = prev[activeFilterScope] || DEFAULT_VOCAB_FILTER_PREFS;
        const resolved = typeof nextSort === 'function' ? nextSort(current.sortBy) : nextSort;
        const safeSort = VALID_VOCAB_SORTS.has(resolved) ? resolved : 'newest';
        if (current.sortBy === safeSort && prev[activeFilterScope]) return prev;
        return {
          ...prev,
          [activeFilterScope]: { ...current, sortBy: safeSort },
        };
      });
    },
    [activeFilterScope]
  );

  // Lưu bộ lọc từ loại & tiêu chí sắp xếp theo từng màn hình để F5 không bị reset và không ảnh hưởng chéo
  useEffect(() => {
    try {
      localStorage.setItem(
        VOCAB_FILTER_PREFS_STORAGE_KEY,
        JSON.stringify(vocabFilterPrefsByScope)
      );
    } catch {
      // ignore storage errors
    }
  }, [vocabFilterPrefsByScope]);

  // Ref cho vùng cuộn chính (<main>) để đưa về đầu trang khi chuyển view
  const mainScrollRef = React.useRef(null);

  // Trạng thái chế độ Luyện Flashcard (gathering -> active -> exiting; lưu tạm localStorage để F5 không bị thoát)
  const [flashcardSession, setFlashcardSession] = useState(() => {
    const authViews = new Set(['home', 'login', 'register', 'forgot-password', 'verify-otp']);
    if (authViews.has(initialNav.view)) return null;
    if (loadQuizSessionFromStorage()) return null;
    const saved = loadFlashcardSessionFromStorage();
    if (!saved) return null;
    return {
      phase: 'active',
      words: Array.isArray(saved.words) ? saved.words : [],
      wordIds: Array.isArray(saved.wordIds) ? saved.wordIds : [],
      title: saved.title || 'Luyện Flashcard',
      restoredSession: saved,
      snapshots: [],
      targetRect: null,
    };
  });
  const flashcardExitTimerRef = React.useRef(null);

  // Trạng thái chế độ Bài kiểm tra Quiz 2D Vũ trụ (chỉ lưu tạm ở localStorage, xóa khi thoát)
  const [quizSession, setQuizSession] = useState(() => {
    const authViews = new Set(['home', 'login', 'register', 'forgot-password', 'verify-otp']);
    if (authViews.has(initialNav.view)) return null;
    const saved = loadQuizSessionFromStorage();
    if (!saved) return null;
    return {
      phase: 'active',
      isViewSwitched: true,
      sourceWords: Array.isArray(saved.sourceWords) ? saved.sourceWords : [],
      sourceWordIds: Array.isArray(saved.sourceWordIds) ? saved.sourceWordIds : [],
      title: saved.title || 'Bài kiểm tra từ vựng',
      restoredSession: saved,
      targetRect: null,
      originPoint: null,
    };
  });

  const prevNavKeyRef = React.useRef(
    `${initialNav.view}|${initialNav.listId || ''}|${initialNav.category || ''}|${initialNav.folderId || ''}`
  );

  useEffect(() => {
    const navKey = `${currentView}|${selectedReadingListId || ''}|${selectedCategory || ''}|${selectedFolderId || ''}`;
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
    // Chỉ thoát Flashcard & Quiz khi người dùng chủ động điều hướng sang trang khác sau lần mount đầu tiên
    if (prevNavKeyRef.current !== navKey) {
      prevNavKeyRef.current = navKey;
      const nonLmsViews = new Set(['home', 'login', 'register', 'forgot-password', 'verify-otp']);
      setFlashcardSession((prev) => {
        if (!prev) return null;
        clearFlashcardSessionFromStorage();
        return null;
      });
      setQuizSession((prev) => {
        if (!prev) return null;
        clearQuizSessionFromStorage();
        if (nonLmsViews.has(currentView) || prev.phase !== 'active') {
          return null;
        }
        // Chạy hiệu ứng Cổng Hút Không Gian 2D hút sạch bóng tối về trắng rồi hạ cánh sang tab mới
        return { ...prev, phase: 'exiting', isViewSwitched: true };
      });
    }
  }, [currentView, selectedReadingListId, selectedCategory, selectedFolderId]);

  useEffect(() => {
    return () => {
      if (flashcardExitTimerRef.current) {
        clearTimeout(flashcardExitTimerRef.current);
      }
    };
  }, []);

  const handleStartFlashcard = useCallback((words, title) => {
    if (!Array.isArray(words) || words.length === 0) return;
    if (flashcardExitTimerRef.current) {
      clearTimeout(flashcardExitTimerRef.current);
      flashcardExitTimerRef.current = null;
    }

    const mainEl = mainScrollRef.current || document.getElementById('app-main-scroll');
    const targetRect = mainEl
      ? mainEl.getBoundingClientRect()
      : { left: 0, top: 64, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight - 64 };

    // Thu thập tọa độ thực các thẻ từ vựng đang hiển thị trên màn hình (tối đa 8 thẻ DOM)
    const snapshots = [];
    if (mainEl) {
      const cardNodes = mainEl.querySelectorAll('[data-vocab-card="true"]');
      cardNodes.forEach((node) => {
        if (snapshots.length >= 8) return;
        const rect = node.getBoundingClientRect();
        const isVisible = rect.bottom > targetRect.top && rect.top < targetRect.bottom && rect.width > 0 && rect.height > 0;
        if (!isVisible) return;
        snapshots.push({
          id: node.id || `snap-${snapshots.length}`,
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          word: node.getAttribute('data-vocab-title') || '',
          phonetic: node.getAttribute('data-vocab-phonetic') || '',
          meaning: node.getAttribute('data-vocab-meaning') || '',
        });
      });
    }

    clearFlashcardSessionFromStorage();
    preloadVoices(words.slice(0, 4), 4);
    setFlashcardSession({
      phase: 'gathering',
      words: [...words],
      wordIds: words.map(getFlashcardVocabKey).filter(Boolean),
      title: title || 'Luyện Flashcard',
      restoredSession: null,
      snapshots,
      targetRect: {
        left: targetRect.left,
        top: targetRect.top,
        right: targetRect.right,
        bottom: targetRect.bottom,
        width: targetRect.width,
        height: targetRect.height,
      },
    });
  }, []);

  const handleGatherComplete = useCallback(() => {
    setFlashcardSession((prev) => {
      if (!prev || prev.phase !== 'gathering') return prev;
      return { ...prev, phase: 'active', snapshots: [] };
    });
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  const handleExitFlashcard = useCallback(() => {
    clearFlashcardSessionFromStorage();
    setFlashcardSession((prev) => {
      if (!prev || prev.phase === 'exiting') return prev;
      if (prev.phase === 'gathering') return null;
      return { ...prev, phase: 'exiting' };
    });
    if (flashcardExitTimerRef.current) {
      clearTimeout(flashcardExitTimerRef.current);
    }
    flashcardExitTimerRef.current = setTimeout(() => {
      setFlashcardSession(null);
      flashcardExitTimerRef.current = null;
    }, 200);
  }, []);

  const handleStartQuiz = useCallback((words, title, triggerEvent = null) => {
    const cleanWords = Array.isArray(words) ? words.filter((w) => w && w.word && w.word.trim()) : [];
    if (cleanWords.length === 0) return;

    const mainEl = mainScrollRef.current || document.getElementById('app-main-scroll');
    const rawRect = mainEl
      ? mainEl.getBoundingClientRect()
      : {
          left: 0,
          top: 64,
          right: window.innerWidth,
          bottom: window.innerHeight,
          width: window.innerWidth,
          height: window.innerHeight - 64,
        };
    const targetRect = {
      left: rawRect.left,
      top: rawRect.top,
      right: rawRect.right,
      bottom: rawRect.bottom,
      width: rawRect.width,
      height: rawRect.height,
    };

    // Ghi nhận tọa độ tâm nút "Làm bài Quiz" vừa bấm để bắn tia năng lượng khai mở Cổng Không Gian 2D
    let originPoint = null;
    try {
      const btnEl = triggerEvent?.currentTarget;
      if (btnEl && typeof btnEl.getBoundingClientRect === 'function') {
        const bRect = btnEl.getBoundingClientRect();
        originPoint = { x: bRect.left + bRect.width / 2, y: bRect.top + bRect.height / 2 };
      } else if (Number.isFinite(triggerEvent?.clientX) && Number.isFinite(triggerEvent?.clientY)) {
        originPoint = { x: triggerEvent.clientX, y: triggerEvent.clientY };
      }
    } catch {
      originPoint = null;
    }

    // Xóa phiên tạm cũ (nếu có) trước khi mở Cổng Không Gian 2D cho phiên Quiz mới
    clearQuizSessionFromStorage();
    clearFlashcardSessionFromStorage();
    setFlashcardSession(null);
    setQuizSession({
      phase: 'portal',
      isViewSwitched: false,
      sourceWords: [...cleanWords],
      title: title || 'Bài kiểm tra từ vựng',
      restoredSession: null,
      targetRect,
      originPoint,
    });
  }, []);

  const handleQuizPortalSwitch = useCallback(() => {
    setQuizSession((prev) => {
      if (!prev || prev.isViewSwitched) return prev;
      return { ...prev, isViewSwitched: true };
    });
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, []);

  const handleQuizPortalComplete = useCallback(() => {
    setQuizSession((prev) => {
      if (!prev) return prev;
      return { ...prev, phase: 'active', isViewSwitched: true };
    });
  }, []);

  const [quizExitRequestToken, setQuizExitRequestToken] = useState(0);

  const handleExitQuiz = useCallback(() => {
    clearQuizSessionFromStorage();
    setQuizSession((prev) => {
      if (!prev) return null;
      if (prev.phase === 'portal') return null;
      if (prev.phase === 'exiting') return null;
      return { ...prev, phase: 'exiting', isViewSwitched: true };
    });
  }, []);

  const handleRequestExitQuiz = useCallback(() => {
    if (!quizSession) return;
    if (quizSession.phase === 'portal') {
      clearQuizSessionFromStorage();
      setQuizSession(null);
      return;
    }
    if (quizSession.phase === 'active') {
      setQuizExitRequestToken((prev) => prev + 1);
    }
  }, [quizSession]);

  const handleCancelQuizPortal = useCallback(() => {
    clearQuizSessionFromStorage();
    setQuizSession(null);
  }, []);

  const handleQuizExitSwitch = useCallback(() => {
    setQuizSession((prev) => {
      if (!prev || prev.phase !== 'exiting') return prev;
      return { ...prev, isViewSwitched: false };
    });
  }, []);

  const handleQuizExitComplete = useCallback(() => {
    clearQuizSessionFromStorage();
    setQuizSession(null);
  }, []);

  // Modal state — tự khôi phục mở lại modal nếu người dùng lỡ F5 khi đang điền dở
  const initialDraftToRestore = React.useMemo(() => {
    const authViews = new Set(['home', 'login', 'register', 'forgot-password', 'verify-otp']);
    if (authViews.has(initialNav.view)) return null;
    if (loadQuizSessionFromStorage() || loadFlashcardSessionFromStorage()) return null;
    const saved = loadVocabDraft();
    if (!saved || !saved.wasOpen) return null;
    return saved;
  }, []);

  const [isAddModalOpen, setIsAddModalOpen] = useState(
    () => Boolean(initialDraftToRestore && initialDraftToRestore.mode === 'create')
  );
  const [editingVocab, setEditingVocab] = useState(null);
  const pendingEditDraftIdRef = useRef(
    initialDraftToRestore && initialDraftToRestore.mode === 'edit' ? initialDraftToRestore.editId : null
  );

  // Nếu lỡ F5 khi đang chỉnh sửa 1 từ có sẵn -> tự mở lại modal khi dữ liệu từ vựng đã tải xong
  useEffect(() => {
    const pendingId = pendingEditDraftIdRef.current;
    if (!pendingId || !Array.isArray(vocabList) || vocabList.length === 0) return;
    const found = vocabList.find((v) => v && String(v.id) === String(pendingId));
    if (found) {
      pendingEditDraftIdRef.current = null;
      setEditingVocab(found);
      setIsAddModalOpen(true);
    }
  }, [vocabList]);

  const [prefillAddData, setPrefillAddData] = useState({ word: '', context: null });

  useEffect(() => {
    if (!isAddModalOpen) {
      setPrefillAddData({ word: '', context: null });
    }
  }, [isAddModalOpen]);

  const handleOpenAddModal = (prefill = null) => {
    pendingEditDraftIdRef.current = null;
    setEditingVocab(null);
    const nextWord =
      typeof prefill === 'string'
        ? prefill.trim()
        : typeof prefill?.word === 'string'
        ? prefill.word.trim()
        : '';
    const nextContext = prefill?.context && typeof prefill.context === 'object' ? prefill.context : null;
    setPrefillAddData({ word: nextWord, context: nextContext });
    setIsAddModalOpen(true);
  };

  const handleEditVocab = (vocab) => {
    pendingEditDraftIdRef.current = null;
    setPrefillAddData({ word: '', context: null });
    setEditingVocab(vocab);
    setIsAddModalOpen(true);
  };

  // State cho Modal xem nhanh thẻ từ vựng liên quan riêng lẻ (từ đồng nghĩa / nét nghĩa tương đương)
  const [selectedDetailVocab, setSelectedDetailVocab] = useState(null);
  // Thẻ xem nhanh mở từ trong form chỉnh sửa (nằm trên form, không làm mất dữ liệu đang nhập)
  const [peekVocab, setPeekVocab] = useState(null);
  const [detailSourceWord, setDetailSourceWord] = useState(null);

  // State cho Hộp thoại cuộn xem toàn bộ danh sách các từ đồng nghĩa / nét nghĩa tương đương
  const [relatedGroupModalData, setRelatedGroupModalData] = useState(null);

  // Trạng thái thu nhỏ thanh điều hướng bên trái (Sidebar)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    // [MOBILE] Điện thoại / máy tính bảng (< 1024px): luôn bắt đầu với sidebar đóng để không che nội dung
    if (isCompactLayout()) return true;
    try {
      return localStorage.getItem('sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      // [MOBILE] Chỉ lưu lựa chọn khi ở desktop: mở/đóng ngăn kéo trên điện thoại không ảnh hưởng desktop
      if (!isCompactLayout()) {
        try {
          localStorage.setItem('sidebar_collapsed', String(next));
        } catch {}
      }
      return next;
    });
  }, []);

  // [MOBILE] Theo dõi layout nhỏ (< 1024px)
  const isCompact = useIsCompactLayout();
  const prevMobileNavKeyRef = useRef(null);

  // [MOBILE] Chuyển qua lại mốc 1024px: vào layout nhỏ thì đóng ngăn kéo; về desktop thì khôi phục lựa chọn đã lưu
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia('(max-width: 1023.98px)');
    const onChange = () => {
      if (mql.matches) {
        setIsSidebarCollapsed(true);
        return;
      }
      try {
        setIsSidebarCollapsed(localStorage.getItem('sidebar_collapsed') === 'true');
      } catch {
        setIsSidebarCollapsed(false);
      }
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // [MOBILE] Bàn phím ảo mở ra có thể che ô đang nhập (nhất là trong modal / Quiz dạng gõ):
  // Chỉ cuộn container cuộn gần nhất (không gọi el.scrollIntoView toàn trang để tránh iOS Safari đẩy modal position:fixed khuất khỏi màn hình)
  useEffect(() => {
    if (!isTouchDevice()) return undefined;
    let timer;
    const findScrollParent = (node) => {
      let parent = node.parentElement;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        const style = window.getComputedStyle(parent);
        if (/(auto|scroll)/.test(style.overflowY) && parent.scrollHeight > parent.clientHeight) {
          return parent;
        }
        parent = parent.parentElement;
      }
      return null;
    };
    const onFocusIn = (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (!el.matches('input, textarea, select, [contenteditable="true"]')) return;
      // Modal đã đồng bộ visualViewport trực tiếp: để trình duyệt tự canh ô nhập, tránh cuộn kép gây giật khi chuyển ô
      if (el.closest('[data-no-auto-focus-scroll="true"]')) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.activeElement !== el) return;
        const scrollParent = findScrollParent(el);
        if (scrollParent) {
          const parentRect = scrollParent.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const outOfView = elRect.top < parentRect.top + 16 || elRect.bottom > parentRect.bottom - 16;
          if (outOfView) {
            const targetTop =
              scrollParent.scrollTop +
              (elRect.top - parentRect.top) -
              Math.max(24, (parentRect.height - elRect.height) / 2);
            scrollParent.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
          }
        } else {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }, 280);
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, []);

  // [MOBILE] Chọn một mục trong sidebar trên điện thoại thì tự đóng ngăn kéo
  useEffect(() => {
    const navKey = `${currentView}|${selectedReadingListId || ''}|${selectedCategory || ''}|${selectedFolderId || ''}`;
    if (prevMobileNavKeyRef.current !== null && prevMobileNavKeyRef.current !== navKey && isCompactLayout()) {
      setIsSidebarCollapsed(true);
    }
    prevMobileNavKeyRef.current = navKey;
  }, [currentView, selectedReadingListId, selectedCategory, selectedFolderId]);

  // Phím tắt bàn phím tiện lợi (Ctrl+B hoặc Cmd+B) để thu nhỏ / mở rộng sidebar
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const target = e.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        handleToggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleSidebar]);

  const handleOpenRelatedGroup = (words, sourceWord, type = 'close') => {
    if (!Array.isArray(words) || words.length === 0) return;
    setRelatedGroupModalData({ words, sourceWord, type });
  };

  const handleSelectRelatedWord = (wordStr, fromWord = null) => {
    if (!wordStr) return;
    const cleanWord = wordStr.trim().toLowerCase();
    const strippedPosWord = cleanWord.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const found =
      (vocabList || []).find(
        (v) => (v.word || '').trim().toLowerCase() === cleanWord
      ) ||
      (vocabList || []).find(
        (v) => (v.word || '').trim().toLowerCase() === strippedPosWord
      );

    if (found) {
      setSelectedDetailVocab(found);
      if (fromWord) setDetailSourceWord(fromWord);
    } else {
      showNotification({
        title: `Chưa có từ "${wordStr}"`,
        message: `Từ vựng "${wordStr}" chưa có trong danh sách của bạn. Bạn có muốn tạo thẻ từ mới cho "${wordStr}" không?`,
        type: 'confirm',
        confirmText: 'Tạo thẻ từ này',
        cancelText: 'Để sau',
        onConfirm: () => {
          setEditingVocab({ word: wordStr.trim() });
          setIsAddModalOpen(true);
        },
      });
    }
  };

  const handleScrollToCard = (targetVocab) => {
    if (!targetVocab?.id) return;
    const cardEl = document.getElementById(`vocab-card-${targetVocab.id}`);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      cardEl.classList.add('ring-4', 'ring-crimson-primary/70', 'transition-all');
      setTimeout(() => {
        cardEl.classList.remove('ring-4', 'ring-crimson-primary/70');
      }, 2500);
    }
  };
  const [isAddReadingListModalOpen, setIsAddReadingListModalOpen] = useState(false);
  const [editingReadingList, setEditingReadingList] = useState(null);
  const [defaultFolderForNewList, setDefaultFolderForNewList] = useState(null);
  const [isNoteFolderModalOpen, setIsNoteFolderModalOpen] = useState(false);
  const [editingNoteFolder, setEditingNoteFolder] = useState(null);

  const handleOpenAddFolderModal = () => {
    setEditingNoteFolder(null);
    setIsNoteFolderModalOpen(true);
  };

  const handleEditFolder = (folder) => {
    setEditingNoteFolder(folder);
    setIsNoteFolderModalOpen(true);
  };

  const handleOpenAddReadingListModal = (options = null) => {
    setDefaultFolderForNewList(options?.defaultFolderId || null);
    setEditingReadingList(null);
    setIsAddReadingListModalOpen(true);
  };

  // ==================== [READING] Câu hỏi đọc hiểu & nhận bài bằng mã ====================
  const [isRedeemModalOpen, setIsRedeemModalOpen] = useState(false);
  const [redeemDefaultListId, setRedeemDefaultListId] = useState(null);
  const [focusPassageId, setFocusPassageId] = useState(initialNav.passageId || null);
  const [workspaceTransition, setWorkspaceTransition] = useState(null);

  const handleOpenRedeemShareCode = (defaultListId = null) => {
    setRedeemDefaultListId(typeof defaultListId === 'string' && defaultListId ? defaultListId : null);
    setIsRedeemModalOpen(true);
  };

  /** Cập nhật bộ câu hỏi của một bài đọc trong state, không tải lại danh sách */
  const handlePassageQuestionsSaved = (listId, passageId, questionSet) => {
    setReadingLists((prev) =>
      prev.map((r) =>
        String(r.id) !== String(listId)
          ? r
          : {
              ...r,
              passages: (r.passages || []).map((p) =>
                String(p.id) === String(passageId)
                  ? {
                      ...p,
                      questionStartNumber: questionSet.questionStartNumber,
                      questionGroups: questionSet.groups || [],
                      paragraphLabels: Boolean(questionSet.paragraphLabels),
                    }
                  : p
              ),
            }
      )
    );
    showToast('Đã lưu bộ câu hỏi');
  };

  /** Nhận bài thành công: thay/thêm danh sách đích, mở đúng tab bài đọc mới */
  const handleShareCodeRedeemed = (res) => {
    const list = res?.noteList;
    if (!list?.id) return;
    const folder = list.folderId ? noteFolders.find((f) => String(f.id) === String(list.folderId)) : null;
    const enriched = {
      ...list,
      folderCode: list.folderCode ?? (folder ? folder.code : null),
      folderName: list.folderName ?? (folder ? folder.name : null),
    };
    setReadingLists((prev) =>
      prev.some((r) => String(r.id) === String(list.id))
        ? prev.map((r) => (String(r.id) === String(list.id) ? { ...r, ...enriched } : r))
        : [...prev, enriched]
    );
    setIsRedeemModalOpen(false);
    setRedeemDefaultListId(null);
    setFocusPassageId(res.passageId || null);
    setSelectedReadingListId(list.id);
    setSelectedCategory(null);
    setCurrentView('reading-list');
    showToast(`Đã thêm bài đọc vào ${list.title || 'danh sách'}`);
  };

  // Xóa chủ đề bài đọc ở trang Reading Lists ('TOPIC_ONLY' | 'TOPIC_AND_PASSAGES')
  const handleDeleteReadingTopic = async (topicName, mode = 'TOPIC_ONLY') => {
    const targetLower = String(topicName || '').trim().toLowerCase();
    if (!targetLower) return;

    const hasTopic = (passage) =>
      Array.isArray(passage?.topics) &&
      passage.topics.some((t) => String(t || '').trim().toLowerCase() === targetLower);

    const affectedLists = (readingLists || []).filter(
      (list) => Array.isArray(list?.passages) && list.passages.some(hasTopic)
    );
    if (affectedLists.length === 0) return;

    let deletedPassageCount = 0;
    for (const list of affectedLists) {
      const nextPassages =
        mode === 'TOPIC_AND_PASSAGES'
          ? list.passages.filter((p) => {
              const matched = hasTopic(p);
              if (matched) deletedPassageCount += 1;
              return !matched;
            })
          : list.passages.map((p) =>
              hasTopic(p)
                ? {
                    ...p,
                    topics: (p.topics || []).filter(
                      (t) => String(t || '').trim().toLowerCase() !== targetLower
                    ),
                  }
                : p
            );

      const payload = {
        title: list.title,
        code: list.code,
        sourceReference: list.sourceReference,
        note: list.note,
        folderId: list.folderId,
        passages: nextPassages.map((p, idx) => ({
          id: typeof p.id === 'string' && /^[a-f0-9]{24}$/i.test(p.id) ? p.id : null,
          title: p.title,
          content: p.content,
          wordCount: p.wordCount,
          sortOrder: idx,
          examCategory: p.examCategory || '',
          topics: Array.isArray(p.topics) ? p.topics : [],
        })),
        passage: nextPassages[0]?.content || null,
      };
      await handleUpdateReadingList(list.id, payload, { silent: true, throwOnError: true });
    }

    if (mode === 'TOPIC_AND_PASSAGES') {
      showToast(`Đã xóa chủ đề "${topicName}" và ${deletedPassageCount} bài đọc bên trong.`);
    } else {
      showToast(`Đã xóa chủ đề "${topicName}". Các bài đọc đã được chuyển sang Chưa gắn chủ đề.`);
    }
  };
  // ==================== [/READING] ====================

  const handleEditReadingList = async (list) => {
    setDefaultFolderForNewList(list?.folderId || null);
    // [FIX update_v1] Danh sách chưa mở chỉ có bản tóm tắt (không có nội dung bài đọc): tải bản đầy đủ trước khi
    // mở modal sửa, để modal hiện đúng nội dung và không gửi bài đọc rỗng lên server
    let fullList = list;
    if (list?.id && !list._detailLoaded && /^[a-f0-9]{24}$/i.test(String(list.id))) {
      try {
        const loaded = await noteListApi.getById(list.id);
        if (loaded?.id) {
          fullList = { ...list, ...loaded, _detailLoaded: true };
          setReadingLists((prev) => prev.map((r) => (String(r.id) === String(list.id) ? fullList : r)));
        }
      } catch (err) {
        console.warn('Không tải được chi tiết danh sách trước khi sửa:', err?.message || err);
      }
    }
    setEditingReadingList(fullList);
    setIsAddReadingListModalOpen(true);
  };
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);

  const handleOpenAddCategoryModal = () => {
    setEditingCategory(null);
    setIsCategoryModalOpen(true);
  };

  const handleEditCategory = (cat) => {
    setEditingCategory(cat);
    setIsCategoryModalOpen(true);
  };
  // Global Notification / Confirm Modal state (Popup center dùng chung)
  const [notification, setNotification] = useState({
    isOpen: false,
    title: '',
    message: '',
    type: 'danger',
    confirmText: 'Xác nhận xóa',
    cancelText: 'Hủy bỏ',
    isAlertOnly: false,
    onConfirm: null,
  });

  const showNotification = ({
    title,
    message,
    type = 'danger',
    confirmText,
    cancelText = 'Hủy bỏ',
    isAlertOnly = false,
    onConfirm,
  }) => {
    setNotification({
      isOpen: true,
      title,
      message,
      type,
      confirmText,
      cancelText,
      isAlertOnly,
      onConfirm: async () => {
        if (onConfirm) await onConfirm();
        setNotification((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const closeNotification = () => {
    setNotification((prev) => ({ ...prev, isOpen: false }));
  };

  // Toast Notification state (Góc trên cùng bên phải)
  const [toast, setToast] = useState(null);

  const showToast = (toastInput) => {
    if (typeof toastInput === 'string') {
      setToast({ title: 'Thành công', message: toastInput, type: 'success', duration: 3000 });
    } else if (toastInput && typeof toastInput === 'object') {
      setToast({
        title: toastInput.title || 'Thông báo',
        message: toastInput.message || '',
        type: toastInput.type || 'success',
        duration: toastInput.duration || 3000,
      });
    }
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, toast.duration || 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Fetch initial data from Spring Boot Backend with fallback to local state
  const loadBackendData = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setIsBackendConnected(false);
      return;
    }
    try {
      setLoading(true);
      const [vocabsData, listsData, catsData, familiesData, foldersData] = await Promise.all([
        vocabApi.getAll(),
        noteListApi.getAll(),
        categoryApi.getAll(),
        wordFamilyApi.getAll(),
        noteFolderApi.getAll().catch(() => []),
      ]);

      if (Array.isArray(vocabsData)) {
        const seen = new Set();
        const unique = vocabsData.filter((v) => {
          const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
          const key = v.id ? String(v.id) : `${(v.word || '').toLowerCase()}_${vPos}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setVocabList((prev) => {
          const prevMap = new Map();
          (prev || []).forEach((v) => {
            if (v.id) prevMap.set(String(v.id), v);
            const vPos = (v.pos || v.forms?.[0]?.pos || '').toLowerCase();
            const wordPosKey = `${(v.word || '').toLowerCase()}_${vPos}`;
            prevMap.set(wordPosKey, v);
          });
          return unique.map((serverItem) => {
            const serverPos = (serverItem.pos || serverItem.forms?.[0]?.pos || '').toLowerCase();
            const localItem =
              prevMap.get(String(serverItem.id)) ||
              prevMap.get(`${(serverItem.word || '').toLowerCase()}_${serverPos}`) ||
              prevMap.get((serverItem.word || '').toLowerCase());
            if (!localItem) return serverItem;
            return {
              ...localItem,
              ...serverItem,
              closeMeanings: serverItem.closeMeanings ?? localItem.closeMeanings ?? '',
              synonyms: serverItem.synonyms ?? localItem.synonyms ?? '',
              meaningDetails: Array.isArray(serverItem.meaningDetails)
                ? serverItem.meaningDetails
                : (localItem.meaningDetails || []),
              meaningDetailsJson: serverItem.meaningDetailsJson ?? localItem.meaningDetailsJson ?? '',
            };
          });
        });
      }
      if (Array.isArray(listsData)) {
        setReadingLists(applySavedReadingListOrder(listsData));
      }
      if (Array.isArray(catsData)) {
        setCategories(catsData);
      }
      if (Array.isArray(familiesData)) {
        setWordFamilies(familiesData);
      }
      if (Array.isArray(foldersData)) {
        setNoteFolders(applySavedNoteFolderOrder(foldersData));
      }
      setIsBackendConnected(true);
    } catch (err) {
      console.warn('Backend chưa khởi động hoặc chưa kết nối DB, sử dụng dữ liệu cục bộ:', err.message);
      setIsBackendConnected(false);
    } finally {
      setLoading(false);
    }
  }, []);

  // Chỉ làm mới các API metadata nhẹ sau CRUD thay vì gọi lại toàn bộ 5 API (vocab + bài đọc)
  const refreshLightweightCounts = useCallback(async ({ categories: refreshCats = false, families = false, folders = false } = {}) => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    const tasks = [];
    if (refreshCats) {
      tasks.push(categoryApi.getAll().then((data) => { if (Array.isArray(data)) setCategories(data); }));
    }
    if (families) {
      tasks.push(wordFamilyApi.getAll().then((data) => { if (Array.isArray(data)) setWordFamilies(data); }));
    }
    if (folders) {
      tasks.push(noteFolderApi.getAll().then((data) => { if (Array.isArray(data)) setNoteFolders(applySavedNoteFolderOrder(data)); }));
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }, []);

  // Lazy-load nội dung chi tiết bài đọc & bộ câu hỏi khi người dùng mở một Reading List cụ thể
  const loadingReadingListIdsRef = useRef(new Set());
  const ensureReadingListDetailLoaded = useCallback(async (listId) => {
    if (!listId || !/^[a-f0-9]{24}$/i.test(String(listId))) return;
    if (loadingReadingListIdsRef.current.has(String(listId))) return;
    const token = localStorage.getItem('access_token');
    if (!token) return;

    loadingReadingListIdsRef.current.add(String(listId));
    try {
      const fullList = await noteListApi.getById(listId);
      if (fullList && fullList.id) {
        setReadingLists((prev) =>
          prev.map((item) =>
            String(item.id) === String(fullList.id)
              ? { ...item, ...fullList, _detailLoaded: true }
              : item
          )
        );
      }
    } catch (err) {
      console.warn('Không thể tải chi tiết bài đọc:', err?.message || err);
    } finally {
      loadingReadingListIdsRef.current.delete(String(listId));
    }
  }, []);

  const handlePatchReadingListLocal = useCallback((listId, updater) => {
    setReadingLists((prev) =>
      prev.map((item) => (String(item.id) === String(listId) ? updater(item) : item))
    );
  }, []);

  useEffect(() => {
    loadBackendData();
  }, [loadBackendData]);

  // Tự đồng bộ lại kết nối & dữ liệu backend khi mạng có trở lại sau lúc mất internet
  useEffect(() => {
    const handleOnline = () => {
      loadBackendData();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadBackendData]);

  // Kiểm tra phiên đăng nhập hiện tại từ JWT token
  useEffect(() => {
    const checkAuthSession = async () => {
      const token = localStorage.getItem('access_token');
      if (token) {
        try {
          const user = await authApi.getMe();
          if (user) {
            setCurrentUser(user);
            localStorage.setItem('current_user', JSON.stringify(user));
          }
        } catch (err) {
          const status = err?.response?.status;
          // Chỉ đăng xuất khi máy chủ xác nhận token không hợp lệ/hết hạn (401/403).
          // Lỗi mạng hoặc backend đang khởi động lại -> giữ nguyên phiên để người dùng không bị văng oan.
          if (status === 401 || status === 403) {
            console.warn('Phiên đăng nhập hết hạn hoặc token không hợp lệ:', err.message);
            authApi.logout();
            setCurrentUser(null);
            setVocabList([]);
            setReadingLists([]);
            setNoteFolders([]);
            setCategories([]);
            setWordFamilies([]);
            // Xóa phiên quiz/flashcard đang lưu để người đăng nhập sau không thấy dữ liệu của tài khoản cũ
            clearQuizSessionFromStorage();
            setQuizSession(null);
            clearFlashcardSessionFromStorage();
            setFlashcardSession(null);
          } else {
            console.warn('Không thể kết nối máy chủ để xác thực phiên (giữ nguyên trạng thái cục bộ):', err?.message);
          }
          setIsBackendConnected(false);
        }
      }
    };

    checkAuthSession();
  }, []);

  // Điều hướng trang
  const navigateTo = (view) => {
    setCurrentView(view);
    if (view === 'master' || view === 'vocab' || view === 'profile' || view === 'list-vocabulary' || view === 'topic-vocabulary' || view === 'reading-lists') {
      setSelectedReadingListId(null);
      setSelectedCategory(null);
      setSelectedFolderId(null);
    }
  };

  const handleEnterWorkspaceFromHome = (origin = null) => {
    setWorkspaceTransition((prev) => prev || { origin });
  };

  const handleWorkspaceTransitionSwitch = () => {
    navigateTo('master');
  };

  const handleWorkspaceTransitionComplete = () => {
    setWorkspaceTransition(null);
  };

  // Mở trang tổng quan của một thư mục
  const handleOpenFolder = (folderId) => {
    if (folderId == null || folderId === '') return;
    setSelectedFolderId(String(folderId));
    setSelectedReadingListId(null);
    setSelectedCategory(null);
    setCurrentView('folder');
  };

  // Mở trang chi tiết một danh sách từ vựng (List Vocabulary)
  const handleSelectReadingList = (listId) => {
    if (listId == null || listId === '') return;
    if (String(listId) !== String(selectedReadingListId)) {
      setFocusPassageId(null);
    }
    setSelectedReadingListId(String(listId));
    setSelectedCategory(null);
    setSelectedFolderId(null);
    setCurrentView('reading-list');
  };

  // Tự động đồng bộ URL trình duyệt và lưu vào sessionStorage khi chuyển đổi Tab/View
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let targetPath = '/';
    const params = new URLSearchParams();

    if (currentView === 'home') {
      targetPath = '/';
      try {
        sessionStorage.removeItem('last_vocab_view');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'login') {
      targetPath = '/login';
    } else if (currentView === 'forgot-password') {
      targetPath = '/forgot-password';
    } else if (currentView === 'register') {
      targetPath = '/register';
    } else if (currentView === 'verify-otp') {
      targetPath = '/verify-otp';
    } else if (currentView === 'profile') {
      targetPath = '/vocab';
      params.set('tab', 'profile');
      try {
        sessionStorage.setItem('last_vocab_view', 'profile');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'word-families') {
      targetPath = '/vocab';
      params.set('tab', 'word-families');
      try {
        sessionStorage.setItem('last_vocab_view', 'word-families');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'phrasal-verbs') {
      targetPath = '/vocab';
      params.set('tab', 'phrasal-verbs');
      try {
        sessionStorage.setItem('last_vocab_view', 'phrasal-verbs');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'list-vocabulary') {
      targetPath = '/vocab';
      params.set('tab', 'list-vocabulary');
      try {
        sessionStorage.setItem('last_vocab_view', 'list-vocabulary');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'topic-vocabulary') {
      targetPath = '/vocab';
      params.set('tab', 'topic-vocabulary');
      try {
        sessionStorage.setItem('last_vocab_view', 'topic-vocabulary');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'reading-lists') {
      targetPath = '/vocab';
      params.set('tab', 'reading-lists');
      try {
        sessionStorage.setItem('last_vocab_view', 'reading-lists');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'reading-list' && selectedReadingListId) {
      targetPath = '/vocab';
      params.set('list', selectedReadingListId);
      if (focusPassageId) {
        params.set('passage', focusPassageId);
      }
      try {
        sessionStorage.setItem('last_vocab_view', 'reading-list');
        sessionStorage.setItem('last_vocab_list_id', selectedReadingListId);
        if (focusPassageId) {
          sessionStorage.setItem('last_vocab_passage_id', focusPassageId);
        } else {
          sessionStorage.removeItem('last_vocab_passage_id');
        }
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    } else if (currentView === 'category' && selectedCategory) {
      targetPath = '/vocab';
      params.set('category', selectedCategory);
      try {
        sessionStorage.setItem('last_vocab_view', 'category');
        sessionStorage.setItem('last_vocab_category', selectedCategory);
        sessionStorage.removeItem('last_vocab_list_id');
      } catch (e) {}
    } else if (currentView === 'folder' && selectedFolderId) {
      targetPath = '/vocab';
      params.set('folder', selectedFolderId);
      try {
        sessionStorage.setItem('last_vocab_view', 'folder');
        sessionStorage.setItem('last_vocab_folder_id', selectedFolderId);
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch {
        // sessionStorage có thể bị chặn; bỏ qua
      }
    } else if (currentView === 'master') {
      targetPath = '/vocab';
      try {
        sessionStorage.setItem('last_vocab_view', 'master');
        sessionStorage.removeItem('last_vocab_list_id');
        sessionStorage.removeItem('last_vocab_category');
      } catch (e) {}
    }

    const queryString = params.toString();
    const fullTarget = targetPath + (queryString ? '?' + queryString : '');
    const currentFull = window.location.pathname + window.location.search;

    if (currentFull !== fullTarget) {
      const currentParams = new URLSearchParams(window.location.search);
      const isOnlyPassageChange =
        window.location.pathname === targetPath &&
        currentView === 'reading-list' &&
        selectedReadingListId &&
        currentParams.get('list') === String(selectedReadingListId);

      const historyState = {
        currentView,
        selectedReadingListId,
        focusPassageId,
        selectedCategory,
        selectedFolderId,
      };
      if (isOnlyPassageChange) {
        window.history.replaceState(historyState, '', fullTarget);
      } else {
        window.history.pushState(historyState, '', fullTarget);
      }
    }
  }, [currentView, selectedReadingListId, focusPassageId, selectedCategory, selectedFolderId]);

  useEffect(() => {
    const handlePopState = () => {
      if (currentView === 'verify-otp') {
        // Chặn hoàn toàn việc dùng nút Back của trình duyệt để quay lại trang đăng ký
        window.history.pushState({ currentView: 'verify-otp' }, '', '/verify-otp');
        return;
      }
      const nav = parseNavState();
      setCurrentView(nav.view);
      setSelectedReadingListId(nav.listId);
      setFocusPassageId(nav.passageId || null);
      setSelectedCategory(nav.category);
      setSelectedFolderId(nav.folderId || null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentView]);

  const handleOpenAuthModal = (mode = 'login') => {
    navigateTo(mode);
  };

  // Email chuyển qua lại giữa trang Đăng nhập và Quên mật khẩu
  const [authEmailPrefill, setAuthEmailPrefill] = useState('');
  const [loginLaunch, setLoginLaunch] = useState(null);
  const loginLaunchMetaRef = React.useRef({ targetView: 'master', toastTitle: '', toastMessage: '' });

  const captureAuthAstronautRect = () => {
    try {
      const astroEl = document.querySelector('[data-auth-astronaut="true"]');
      if (astroEl) {
        const r = astroEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        }
      }
    } catch {}
    return null;
  };

  const handleAuthSuccess = (user, message, mode = 'login') => {
    setCurrentUser(user);
    loadBackendData();

    const startRect = captureAuthAstronautRect();
    const isRegister = mode === 'register';
    const finalMsg =
      message ||
      (isRegister
        ? `Chào mừng ${user?.fullName || 'bạn'} gia nhập LexiconVocab LMS!`
        : `Chào mừng ${user?.fullName || 'bạn'} quay lại hệ thống!`);

    loginLaunchMetaRef.current = {
      targetView: 'master',
      toastTitle: isRegister ? 'Đăng ký thành công' : 'Đăng nhập thành công',
      toastMessage: finalMsg,
    };

    setLoginLaunch({
      mode,
      user,
      email: user?.email || '',
      startRect,
    });
  };

  const handleNavigateOtpWithLaunch = (data) => {
    setPendingRegistrationData(data);
    try {
      sessionStorage.setItem('pending_registration', JSON.stringify(data));
    } catch (e) {}

    const startRect = captureAuthAstronautRect();
    loginLaunchMetaRef.current = {
      targetView: 'verify-otp',
      toastTitle: '',
      toastMessage: '',
    };

    setLoginLaunch({
      mode: 'register-otp',
      user: { fullName: data?.fullName || '' },
      email: data?.email || '',
      startRect,
    });
  };

  const handleLoginLaunchSwitch = useCallback(() => {
    const target = loginLaunchMetaRef.current?.targetView || 'master';
    if (target === 'verify-otp') {
      setCurrentView('verify-otp');
    } else {
      navigateTo(target);
    }
  }, []);

  const handleLoginLaunchComplete = useCallback(() => {
    setLoginLaunch(null);
    const { toastTitle, toastMessage } = loginLaunchMetaRef.current || {};
    if (toastMessage) {
      loginLaunchMetaRef.current = { targetView: 'master', toastTitle: '', toastMessage: '' };
      showToast({
        title: toastTitle || 'Đăng nhập thành công',
        message: toastMessage,
        type: 'success',
        duration: 3000,
      });
    }
  }, []);

  // Phiên đăng nhập hết hạn hoặc bị thu hồi (đổi mật khẩu, refresh token hết hạn):
  // httpClient phát sự kiện 'auth:expired' → dọn dữ liệu và chuyển về trang đăng nhập
  useEffect(() => {
    const handleSessionExpired = () => {
      setCurrentUser(null);
      setVocabList([]);
      setReadingLists([]);
      setNoteFolders([]);
      setCategories([]);
      setWordFamilies([]);
      clearQuizSessionFromStorage();
      setQuizSession(null);
      clearFlashcardSessionFromStorage();
      setFlashcardSession(null);
      setIsBackendConnected(false);
      setCurrentView('login');
      showToast({
        title: 'Phiên đăng nhập đã hết hạn',
        message: 'Vui lòng đăng nhập lại để tiếp tục.',
        type: 'warning',
      });
    };
    window.addEventListener('auth:expired', handleSessionExpired);
    return () => window.removeEventListener('auth:expired', handleSessionExpired);
  }, []);

  const handleLogout = () => {
    // 1. Kill phiên làm việc người dùng (Token, Cache, Session)
    authApi.logout();
    setCurrentUser(null);
    setSelectedReadingListId(null);
    setSelectedCategory(null);
    setSearchTerm('');
    setSelectedPos('all');

    // 2. Dọn dẹp toàn bộ dữ liệu người dùng của phiên làm việc cũ
    setVocabList([]);
    setReadingLists([]);
    setNoteFolders([]);
    setCategories([]);
    setWordFamilies([]);
    clearQuizSessionFromStorage();
    setQuizSession(null);
    clearFlashcardSessionFromStorage();
    setFlashcardSession(null);
    stopVoicePlayback();
    setIsBackendConnected(false);

    // 3. Trở về trang Home ngay lập tức và đồng bộ URL về '/'
    setCurrentView('home');
    if (typeof window !== 'undefined') {
      window.history.pushState({ currentView: 'home' }, '', '/');
    }

    // 4. Thông báo Toast góc trên cùng bên phải màu xanh lá
    showToast({
      title: 'Đăng xuất thành công',
      message: 'Bạn đã đăng xuất tài khoản an toàn.',
      type: 'success',
    });
  };

  // Audio Pronunciation: 1 giọng Mỹ chuẩn duy nhất (Youdao US) + Preload/Cache RAM + fallback TTS cố định
  const handlePronounce = useCallback((word, _audioUrl, options = {}) => {
    if (!word) return;
    speakVocabVoice(word, options);
  }, []);

  // Helper to safely merge updated server response without wiping out local rich meaning details
  const safeMergeVocab = (local, remote) => {
    if (!remote) return local;
    if (!local) return remote;
    return {
      ...local,
      ...remote,
      // Server trả về chuỗi rỗng nghĩa là người dùng đã xóa: dùng giá trị của server, không giữ giá trị cũ
      closeMeanings: remote.closeMeanings ?? local.closeMeanings ?? '',
      synonyms: remote.synonyms ?? local.synonyms ?? '',
      meaningDetails: Array.isArray(remote.meaningDetails) ? remote.meaningDetails : (local.meaningDetails || []),
      meaningDetailsJson: remote.meaningDetailsJson ?? local.meaningDetailsJson ?? '',
    };
  };

  // Gom một thẻ Collocation độc lập (hoặc bản nháp mới) vào thẳng bên trong thẻ từ gốc (an toàn, không mất dữ liệu)
  const handleMergeCollocationIntoVocab = async (targetVocab, collocationVocab) => {
    if (!targetVocab || !collocationVocab) return false;
    const latestTarget =
      (vocabList || []).find((v) => targetVocab.id && String(v.id) === String(targetVocab.id)) ||
      targetVocab;

    const extracted = extractCollocationContent(collocationVocab);
    if (!extracted.phrase) return false;

    const targetPos = (latestTarget.pos || latestTarget.forms?.[0]?.pos || 'n').toLowerCase();
    const targetPosLabel =
      latestTarget.posLabel ||
      latestTarget.forms?.[0]?.posLabel ||
      (targetPos === 'n' ? 'Noun' : targetPos === 'v' ? 'Verb' : targetPos === 'adj' ? 'Adjective' : targetPos === 'adv' ? 'Adverb' : 'Noun');
    const targetCountability =
      targetPos === 'n' ? latestTarget.countability || latestTarget.forms?.[0]?.countability || '[C]' : null;

    const existingForms = Array.isArray(latestTarget.forms) ? [...latestTarget.forms] : [];
    // Bỏ form base rỗng nếu chỉ dùng làm placeholder ban đầu
    const cleanedForms = existingForms.filter(
      (f) =>
        !(
          f.type === 'base' &&
          !f.pattern &&
          !f.collocation &&
          !f.example &&
          !f.note
        )
    );

    const phraseLower = extracted.phrase.toLowerCase();
    const dupIdx = cleanedForms.findIndex(
      (f) => (f.collocation || '').trim().toLowerCase() === phraseLower && f.type !== 'phrasal_verb'
    );

    const newColForm = {
      type: 'collocation',
      pos: targetPos,
      posLabel: targetPosLabel,
      countability: targetCountability,
      pattern: '',
      collocation: extracted.phrase,
      synonym: latestTarget.synonyms || '',
      closeMeanings: latestTarget.closeMeanings || '',
      meaning: extracted.meaning || latestTarget.meaning || '',
      example: extracted.example || '',
      note: extracted.note || '',
    };

    if (dupIdx !== -1) {
      cleanedForms[dupIdx] = {
        ...cleanedForms[dupIdx],
        ...newColForm,
        meaning: newColForm.meaning || cleanedForms[dupIdx].meaning,
        example: newColForm.example || cleanedForms[dupIdx].example,
        note: newColForm.note || cleanedForms[dupIdx].note,
      };
    } else {
      cleanedForms.push(newColForm);
    }

    // Gộp danh sách bài đọc & chủ đề từ thẻ collocation sang từ gốc để không bị mất khỏi bài đọc
    const mergedListIds = Array.from(
      new Set([...getVocabNoteListIds(latestTarget), ...extracted.noteListIds].map(String))
    );
    const existingCats = Array.isArray(latestTarget.categories)
      ? latestTarget.categories.map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean)
      : [];
    const mergedCategories = Array.from(new Set([...existingCats, ...extracted.categories]));

    const updatedTargetPayload = {
      ...latestTarget,
      noteListIds: mergedListIds,
      readingListId: latestTarget.readingListId || mergedListIds[0] || null,
      categories: mergedCategories,
      forms: cleanedForms,
    };

    const isExistingStandalone = Boolean(collocationVocab.id && !collocationVocab.isNewDraft);

    try {
      let finalTarget = updatedTargetPayload;
      if (latestTarget.id && isBackendConnected) {
        // 1. Cập nhật từ gốc trước — chỉ xóa thẻ lẻ sau khi bước này thành công
        const updated = await vocabApi.update(latestTarget.id, updatedTargetPayload);
        finalTarget = safeMergeVocab(updatedTargetPayload, updated);

        if (isExistingStandalone) {
          await vocabApi.delete(collocationVocab.id);
        }
      }

      // 2. Đồng bộ state cục bộ ngay lập tức
      setVocabList((prev) => {
        const filtered = isExistingStandalone
          ? prev.filter((v) => String(v.id) !== String(collocationVocab.id))
          : prev;
        return filtered.map((v) =>
          String(v.id) === String(latestTarget.id) ? finalTarget : v
        );
      });

      setLastMutation({ type: 'update', data: finalTarget, timestamp: Date.now() });
      if (isExistingStandalone) {
        setTimeout(() => {
          setLastMutation({ type: 'delete', data: collocationVocab.id, timestamp: Date.now() });
        }, 0);
      }

      setSelectedDetailVocab((prev) => {
        if (!prev) return null;
        if (String(prev.id) === String(latestTarget.id)) return { ...prev, ...finalTarget };
        if (isExistingStandalone && String(prev.id) === String(collocationVocab.id)) return finalTarget;
        return prev;
      });

      if (isBackendConnected) {
        refreshLightweightCounts({ categories: true, families: true });
      }

      showToast({
        title: 'Đã gom Collocation',
        message: isExistingStandalone
          ? `Đã gom "${extracted.phrase}" vào từ "${latestTarget.word}" và gỡ thẻ lẻ.`
          : `Đã thêm trực tiếp "${extracted.phrase}" vào từ "${latestTarget.word}".`,
        type: 'success',
        duration: 3200,
      });

      return true;
    } catch (err) {
      console.error('Gom Collocation vào từ gốc thất bại:', err);
      showToast({
        title: 'Không thể gom Collocation',
        message: err?.message || 'Vui lòng thử lại sau.',
        type: 'error',
      });
      return false;
    }
  };

  // Add or update vocabulary (syncs to Spring Boot if available)
  const handleSaveVocab = async (vocabData, editId) => {
    const {
      companionVocabIdsToGroup = [],
      linkedCollocationUpdates = [],
      ...cleanVocabData
    } = vocabData || {};

    // Đồng bộ ngược thay đổi của các thẻ Collocation độc lập nếu người dùng sửa trực tiếp trong modal từ gốc
    const syncLinkedCollocations = async () => {
      if (!Array.isArray(linkedCollocationUpdates) || linkedCollocationUpdates.length === 0) return;
      for (const upd of linkedCollocationUpdates) {
        const orig = upd.originalVocab;
        if (!orig || !upd.id) continue;
        const firstForm = orig.forms?.[0] || {};
        const nextMeaning = upd.meaning || orig.meaning || '';
        const nextDetails = [
          {
            id: 1,
            text: nextMeaning,
            meaning: nextMeaning,
            exampleList: upd.example ? [upd.example] : [],
            noteList: upd.note ? [upd.note] : [],
            example: upd.example || '',
            note: upd.note || '',
            synonyms: orig.synonyms || '',
            closeMeanings: orig.closeMeanings || '',
          },
        ];
        const nextPayload = {
          ...orig,
          word: upd.word,
          meaning: nextMeaning,
          meanings: nextMeaning ? [nextMeaning] : [],
          meaningDetails: nextDetails,
          meaningDetailsJson: JSON.stringify(nextDetails),
          example: upd.example || '',
          note: upd.note || '',
          noteListIds: getVocabNoteListIds(orig),
          forms: [
            {
              ...firstForm,
              type: 'collocation',
              pos: 'collocation',
              posLabel: 'Collocation',
              phrase: upd.word,
              collocation: firstForm.keywords || firstForm.collocation || cleanVocabData.word || upd.word,
              meaning: nextMeaning,
              example: upd.example || '',
              note: upd.note || '',
            },
          ],
        };
        try {
          if (isBackendConnected) {
            const savedLinked = await vocabApi.update(upd.id, nextPayload);
            const mergedLinked = safeMergeVocab(nextPayload, savedLinked);
            setVocabList((prev) =>
              prev.map((v) => (String(v.id) === String(upd.id) ? mergedLinked : v))
            );
            setLastMutation({ type: 'update', data: mergedLinked, timestamp: Date.now() });
          } else {
            setVocabList((prev) =>
              prev.map((v) => (String(v.id) === String(upd.id) ? { ...v, ...nextPayload } : v))
            );
          }
        } catch (colErr) {
          console.warn('Đồng bộ thẻ Collocation độc lập thất bại:', colErr);
        }
      }
    };

    // Một từ chỉ có một thẻ: thêm mới không bao giờ ghi đè thẻ có sẵn (modal đã chặn từ trùng)
    const targetId = editId || editingVocab?.id;
    const hasAuthToken = Boolean(localStorage.getItem('access_token'));
    const shouldSyncBackend = hasAuthToken || isBackendConnected;

    if (shouldSyncBackend && typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        ok: false,
        error: 'Đang mất kết nối mạng. Bản nháp vẫn được lưu an toàn trên máy — hãy bấm lưu lại khi có mạng.',
      };
    }

    try {
      if (targetId && shouldSyncBackend) {
        const updated = await vocabApi.update(targetId, cleanVocabData);
        setIsBackendConnected(true);
        const mergedUpdated = safeMergeVocab(cleanVocabData, updated);
        if (companionVocabIdsToGroup.length > 0 && cleanVocabData.rootWord) {
          try {
            await wordFamilyApi.groupVocabs({
              rootWord: cleanVocabData.rootWord,
              vocabIds: [...companionVocabIdsToGroup, targetId],
            });
            showToast({
              title: 'Đã gom gia đình từ',
              message: `Đã gom ${companionVocabIdsToGroup.length + 1} từ vào cụm "${cleanVocabData.rootWord}".`,
              type: 'success',
            });
          } catch (wfErr) {
            console.warn('Gom các từ cùng họ vào Word Family thất bại:', wfErr);
          }
        }
        await syncLinkedCollocations();
        setLastMutation({ type: 'update', data: mergedUpdated, timestamp: Date.now() });
        setVocabList((prev) =>
          prev.map((v) => (v.id === targetId ? mergedUpdated : v))
        );
        setSelectedDetailVocab((prev) => {
          if (!prev) return null;
          const isMatch = targetId && prev.id === targetId;
          return isMatch ? { ...prev, ...mergedUpdated } : prev;
        });
        refreshLightweightCounts({
          categories: true,
          families: Boolean(cleanVocabData.rootWord || companionVocabIdsToGroup.length > 0),
          folders: Boolean(cleanVocabData.readingListId),
        });
        setIsAddModalOpen(false);
        setEditingVocab(null);
        return { ok: true };
      }

      if (shouldSyncBackend) {
        const created = await vocabApi.create(cleanVocabData);
        setIsBackendConnected(true);
        const mergedCreated = safeMergeVocab(cleanVocabData, created);
        if (companionVocabIdsToGroup.length > 0 && cleanVocabData.rootWord) {
          try {
            await wordFamilyApi.groupVocabs({
              rootWord: cleanVocabData.rootWord,
              vocabIds: [...companionVocabIdsToGroup, created?.id].filter(Boolean),
            });
            showToast({
              title: 'Đã gom gia đình từ',
              message: `Đã gom ${companionVocabIdsToGroup.length + 1} từ vào cụm "${cleanVocabData.rootWord}".`,
              type: 'success',
            });
          } catch (wfErr) {
            console.warn('Gom các từ cùng họ vào Word Family thất bại:', wfErr);
          }
        }
        await syncLinkedCollocations();
        setLastMutation({ type: 'create', data: mergedCreated, timestamp: Date.now() });
        if (selectedPos !== 'all' && created.pos && created.pos !== selectedPos) {
          setSelectedPos('all');
        }
        const assignedListId = created.readingListId || cleanVocabData.readingListId;
        if (assignedListId) {
          setReadingLists((prev) =>
            prev.map((r) =>
              (String(r.id) === String(assignedListId))
                ? { ...r, count: (r.count || 0) + 1 }
                : r
            )
          );
        }
        setVocabList((prev) => {
          const exists = prev.some((v) => v.id === created.id);
          if (exists) {
            return prev.map((v) => (v.id === created.id ? mergedCreated : v));
          }
          return [mergedCreated, ...prev];
        });
        setSelectedDetailVocab((prev) => {
          if (!prev) return null;
          const isMatch = created.id && prev.id === created.id;
          return isMatch ? { ...prev, ...mergedCreated } : prev;
        });
        refreshLightweightCounts({
          categories: true,
          families: Boolean(cleanVocabData.rootWord || companionVocabIdsToGroup.length > 0),
          folders: Boolean(assignedListId),
        });
        setIsAddModalOpen(false);
        setEditingVocab(null);
        return { ok: true };
      }
    } catch (err) {
      console.error('Lỗi khi lưu/cập nhật từ lên Backend:', err);
      // Tài khoản đang đăng nhập: giữ nguyên form & bản nháp thay vì đóng modal làm mất dữ liệu
      if (hasAuthToken) {
        const isNetworkError = !err?.response || err?.code === 'ERR_NETWORK' || err?.message === 'Network Error';
        const serverMessage = err?.response?.data?.message || err?.response?.data?.error;
        return {
          ok: false,
          error: isNetworkError
            ? 'Không thể kết nối máy chủ (mất mạng hoặc máy chủ đang khởi động lại). Bản nháp vẫn được giữ nguyên trên máy — hãy thử lưu lại.'
            : serverMessage || 'Không thể lưu từ vựng lúc này. Bản nháp vẫn được giữ an toàn — vui lòng thử lại.',
        };
      }
    }

    // Local fallback (chỉ dùng cho chế độ khách chưa đăng nhập)
    await syncLinkedCollocations();
    setVocabList((prev) => {
      const exists = prev.some((v) => (targetId && v.id === targetId) || (v.id === vocabData.id));
      if (exists) {
        return prev.map((v) =>
          ((targetId && v.id === targetId) || (v.id === vocabData.id))
            ? { ...v, ...vocabData, id: v.id }
            : v
        );
      }
      return [vocabData, ...prev];
    });

    setSelectedDetailVocab((prev) => {
      if (!prev) return null;
      const isMatch = targetId ? prev.id === targetId : prev.id === vocabData.id;
      return isMatch ? { ...prev, ...vocabData } : prev;
    });

    if (vocabData.readingListId && !targetId) {
      setReadingLists((prev) =>
        prev.map((r) =>
          String(r.id) === String(vocabData.readingListId) ? { ...r, count: (r.count || 0) + 1 } : r
        )
      );
    }

    if (vocabData.categories && vocabData.categories.length > 0 && !targetId) {
      setCategories((prev) =>
        prev.map((c) =>
          vocabData.categories.includes(c.name) ? { ...c, count: (c.count || 0) + 1 } : c
        )
      );
    }

    setIsAddModalOpen(false);
    setEditingVocab(null);
    return { ok: true };
  };

  const handleDeleteVocab = (id) => {
    // Đang xem một danh sách: hỏi chỉ gỡ khỏi danh sách này hay xóa vĩnh viễn thẻ trong All Vocabulary
    const vocab = vocabList.find((v) => String(v.id) === String(id));
    if (currentView === 'reading-list' && selectedReadingListId && vocab) {
      const list = readingLists.find((r) => String(r.id) === String(selectedReadingListId));
      const listName = list?.code || list?.shortTitle || list?.title || 'này';
      const otherListCount = getVocabNoteListIds(vocab).filter((x) => x !== String(selectedReadingListId)).length;
      setDeleteDialog({
        key: `vocab-${id}`,
        kind: 'vocab',
        targetId: id,
        listId: selectedReadingListId,
        title: `Xóa "${vocab.word}"`,
        summary:
          otherListCount > 0
            ? `Từ này đang nằm trong ${otherListCount + 1} danh sách. Chọn cách xóa:`
            : 'Chọn cách xóa:',
        defaultValue: 'LIST_ONLY',
        options: [
          {
            value: 'LIST_ONLY',
            label: `Chỉ xóa khỏi danh sách ${listName}`,
            description:
              otherListCount > 0
                ? `Thẻ vẫn còn trong All Vocabulary và ${otherListCount} danh sách khác.`
                : 'Thẻ vẫn còn trong All Vocabulary.',
            confirmText: 'Xóa khỏi danh sách',
          },
          {
            value: 'PERMANENT',
            label: 'Xóa vĩnh viễn',
            description:
              otherListCount > 0
                ? `Xóa thẻ khỏi All Vocabulary và toàn bộ ${otherListCount + 1} danh sách.`
                : 'Xóa thẻ khỏi All Vocabulary.',
            confirmText: 'Xóa vĩnh viễn',
            danger: true,
          },
        ],
      });
      return;
    }

    // Đang xem một Topic: hỏi chỉ gỡ khỏi topic này hay xóa vĩnh viễn thẻ trong All Vocabulary
    if (currentView === 'category' && selectedCategory && vocab && (vocab.categories || []).includes(selectedCategory)) {
      const cat = categories.find((c) => c.name === selectedCategory);
      if (cat?.id) {
        const otherTopicCount = (vocab.categories || []).filter((n) => n !== selectedCategory).length;
        const listCount = getVocabNoteListIds(vocab).length;
        const elsewhere = [
          otherTopicCount > 0 ? `${otherTopicCount} topic khác` : null,
          listCount > 0 ? `${listCount} danh sách` : null,
        ].filter(Boolean).join(' và ');
        setDeleteDialog({
          key: `vocab-${id}`,
          kind: 'vocab',
          targetId: id,
          categoryId: cat.id,
          title: `Xóa "${vocab.word}"`,
          summary: 'Chọn cách xóa:',
          defaultValue: 'TOPIC_ONLY',
          options: [
            {
              value: 'TOPIC_ONLY',
              label: `Chỉ xóa khỏi topic ${cat.name}`,
              description: elsewhere
                ? `Thẻ vẫn còn trong All Vocabulary, ${elsewhere}.`
                : 'Thẻ vẫn còn trong All Vocabulary.',
              confirmText: 'Xóa khỏi topic',
            },
            {
              value: 'PERMANENT',
              label: 'Xóa vĩnh viễn',
              description: elsewhere
                ? `Xóa thẻ khỏi All Vocabulary, mọi topic và danh sách đang chứa nó.`
                : 'Xóa thẻ khỏi All Vocabulary.',
              confirmText: 'Xóa vĩnh viễn',
              danger: true,
            },
          ],
        });
        return;
      }
    }

    showNotification({
      title: 'Xóa từ vựng',
      message: 'Bạn có chắc chắn muốn xóa từ vựng này khỏi hệ thống? Hành động này không thể hoàn tác.',
      type: 'danger',
      confirmText: 'Xóa từ vựng',
      onConfirm: async () => {
        try {
          if (isBackendConnected) {
            await vocabApi.delete(id);
          }
        } catch (err) {
          console.error('Lỗi khi xóa từ trên Backend:', err);
        }
        setVocabList((prev) => prev.filter((v) => v.id !== id));
        setLastMutation({ type: 'delete', data: id, timestamp: Date.now() });
        setSelectedDetailVocab((prev) => (prev?.id === id ? null : prev));
      },
    });
  };

  // Add or update Reading List (syncs to Spring Boot if available)
  const handleSaveReadingList = async (newListPayload, editId) => {
    const targetId = editId || editingReadingList?.id;
    if (targetId) {
      await handleUpdateReadingList(targetId, newListPayload);
      setIsAddReadingListModalOpen(false);
      setEditingReadingList(null);
      return;
    }

    // Kiểm tra trùng mã danh sách trước khi tạo mới
    const targetCode = (newListPayload.code || '').trim().toUpperCase();
    if (targetCode && readingLists.some((r) => (r.code || r.shortTitle || '').trim().toUpperCase() === targetCode)) {
      showNotification({
        title: 'Trùng mã danh sách',
        message: `Mã danh sách "${newListPayload.code}" đã được sử dụng. Vui lòng chọn một mã khác!`,
        type: 'danger',
        isAlertOnly: true,
        confirmText: 'Đã hiểu',
      });
      return;
    }

    const folder = newListPayload.folderId
      ? noteFolders.find((f) => String(f.id) === String(newListPayload.folderId))
      : null;

    try {
      if (isBackendConnected) {
        const created = await noteListApi.create(newListPayload);
        const enriched = {
          ...created,
          folderId: created.folderId || (folder ? folder.id : null),
          folderCode: created.folderCode || (folder ? folder.code : null),
          folderName: created.folderName || (folder ? folder.name : null),
        };
        setReadingLists((prev) => [...prev, enriched]);
        setSelectedReadingListId(created.id);
        setCurrentView('reading-list');
        setIsAddReadingListModalOpen(false);
        setEditingReadingList(null);
        showToast('Tạo danh sách từ vựng thành công!');
        return enriched;
      }
    } catch (err) {
      console.error('Lỗi khi lưu Reading List lên Backend:', err);
    }

    // Local fallback
    const localNewList = {
      id: `local-list-${++eventSeqRef.current}`,
      code: newListPayload.code || `LIST ${readingLists.length + 1}`,
      title: newListPayload.title,
      shortTitle: newListPayload.code || newListPayload.title,
      fullTitle: newListPayload.code ? `${newListPayload.code}: ${newListPayload.title}` : newListPayload.title,
      sourceReference: newListPayload.sourceReference || '',
      passage: newListPayload.passage || '',
      note: newListPayload.note || '',
      folderId: folder ? folder.id : null,
      folderCode: folder ? folder.code : null,
      folderName: folder ? folder.name : null,
      count: 0,
      createdAt: new Date().toISOString(),
    };

    setReadingLists((prev) => [...prev, localNewList]);
    setSelectedReadingListId(localNewList.id);
    setCurrentView('reading-list');
    setIsAddReadingListModalOpen(false);
    setEditingReadingList(null);
    showToast('Tạo danh sách từ vựng thành công!');
    return localNewList;
  };

  // [READING] Tạo bài đọc mới từ trang Reading Lists:
  // - Nếu người dùng chọn targetListId -> gắn thẳng vào danh sách từ vựng đó.
  // - Nếu không chọn -> lưu vào kho bài đọc riêng lẻ READING_VAULT để sau này cấu hình lại sau.
  const handleCreateStandalonePassage = async ({
    title,
    content,
    wordCount = 0,
    examCategory = '',
    topics = [],
    questionSet = null,
    targetListId = null,
  }) => {
    const STANDALONE_LIST_CODE = STANDALONE_READING_VAULT_CODE;
    const STANDALONE_LIST_TITLE = STANDALONE_READING_VAULT_TITLE;
    const cleanTitle = (title || '').trim() || 'Bài đọc mới';
    const passageInput = {
      title: cleanTitle,
      content: content || '',
      wordCount,
      examCategory: examCategory || '',
      topics: Array.isArray(topics) ? topics : [],
    };

    const explicitTargetList = targetListId
      ? readingLists.find((l) => String(l.id) === String(targetListId))
      : null;

    const existingStandaloneList = explicitTargetList
      ? null
      : readingLists.find(
          (l) =>
            isStandaloneReadingVault(l) &&
            (Array.isArray(l.passages) ? l.passages.length : 0) < 50
        );

    const listToAppend = explicitTargetList || existingStandaloneList;
    const destinationLabel = explicitTargetList
      ? `danh sách "${explicitTargetList.title}"`
      : 'kho Bài đọc riêng lẻ';

    const savedQuestionCount =
      questionSet && Array.isArray(questionSet.groups)
        ? questionSet.groups.reduce((sum, g) => sum + (g.questions?.length || 0), 0)
        : 0;

    if (isBackendConnected) {
      let savedList;
      let createdPassage;

      if (listToAppend) {
        const prevPassages = Array.isArray(listToAppend.passages)
          ? listToAppend.passages.map((p) => ({
              id: p.id,
              title: p.title,
              content: p.content || '',
              wordCount: p.wordCount || 0,
              examCategory: p.examCategory || '',
              topics: Array.isArray(p.topics) ? p.topics : [],
            }))
          : [];

        savedList = await noteListApi.update(listToAppend.id, {
          code: listToAppend.code || (explicitTargetList ? undefined : STANDALONE_LIST_CODE),
          title: listToAppend.title || STANDALONE_LIST_TITLE,
          folderId: listToAppend.folderId || null,
          sourceReference: listToAppend.sourceReference || '',
          note: listToAppend.note || '',
          passages: [...prevPassages, passageInput],
        });
        createdPassage =
          Array.isArray(savedList.passages) && savedList.passages.length > 0
            ? savedList.passages[savedList.passages.length - 1]
            : null;
      } else {
        const hasStandaloneCodeTaken = readingLists.some(
          (l) => (l.code || '').trim().toUpperCase() === STANDALONE_LIST_CODE
        );
        savedList = await noteListApi.create({
          ...(hasStandaloneCodeTaken ? {} : { code: STANDALONE_LIST_CODE }),
          title: STANDALONE_LIST_TITLE,
          folderId: null,
          passages: [passageInput],
        });
        createdPassage = Array.isArray(savedList.passages) ? savedList.passages[0] : null;
      }

      const folder = savedList.folderId
        ? noteFolders.find((f) => String(f.id) === String(savedList.folderId))
        : null;
      let finalList = {
        ...savedList,
        folderId: savedList.folderId || null,
        folderCode: savedList.folderCode ?? (folder ? folder.code : null),
        folderName: savedList.folderName ?? (folder ? folder.name : null),
      };

      if (
        questionSet &&
        Array.isArray(questionSet.groups) &&
        questionSet.groups.length > 0 &&
        createdPassage?.id
      ) {
        const savedSet = await noteListApi.saveQuestions(
          finalList.id,
          createdPassage.id,
          questionSet
        );
        finalList = {
          ...finalList,
          passages: finalList.passages.map((p) =>
            String(p.id) === String(createdPassage.id)
              ? {
                  ...p,
                  questionStartNumber: savedSet?.questionStartNumber ?? questionSet.questionStartNumber,
                  questionGroups: savedSet?.groups || questionSet.groups || [],
                  paragraphLabels: Boolean(savedSet?.paragraphLabels ?? questionSet.paragraphLabels),
                }
              : p
          ),
        };
      }

      setReadingLists((prev) =>
        listToAppend
          ? prev.map((r) => (String(r.id) === String(finalList.id) ? finalList : r))
          : [finalList, ...prev]
      );
      showToast(
        savedQuestionCount > 0
          ? `Đã thêm "${cleanTitle}" (${savedQuestionCount} câu hỏi) vào ${destinationLabel}!`
          : `Đã thêm "${cleanTitle}" vào ${destinationLabel}!`
      );
      return finalList;
    }

    // Local fallback
    const localPassage = {
      id: `local-passage-${++eventSeqRef.current}`,
      ...passageInput,
      questionStartNumber: questionSet?.questionStartNumber || 1,
      questionGroups: questionSet?.groups || [],
      paragraphLabels: Boolean(questionSet?.paragraphLabels),
    };

    if (listToAppend) {
      const updatedLocal = {
        ...listToAppend,
        passages: [...(listToAppend.passages || []), localPassage],
      };
      setReadingLists((prev) =>
        prev.map((r) => (String(r.id) === String(updatedLocal.id) ? updatedLocal : r))
      );
      showToast(`Đã thêm "${cleanTitle}" vào ${destinationLabel}!`);
      return updatedLocal;
    }

    const localNewList = {
      id: `local-list-${++eventSeqRef.current}`,
      code: STANDALONE_LIST_CODE,
      title: STANDALONE_LIST_TITLE,
      shortTitle: STANDALONE_LIST_TITLE,
      fullTitle: STANDALONE_LIST_TITLE,
      folderId: null,
      folderCode: null,
      folderName: null,
      count: 0,
      passages: [localPassage],
      createdAt: new Date().toISOString(),
    };
    setReadingLists((prev) => [localNewList, ...prev]);
    showToast(`Đã thêm "${cleanTitle}" vào ${destinationLabel}!`);
    return localNewList;
  };

  // [READING] Đảm bảo kho ẩn Bài đọc riêng lẻ (READING_VAULT) tồn tại và trả về ID của nó (dùng khi nhận mã bài đọc lưu riêng lẻ)
  const handleEnsureStandaloneVault = async () => {
    const existingVault = readingLists.find(
      (l) =>
        isStandaloneReadingVault(l) &&
        (Array.isArray(l.passages) ? l.passages.length : 0) < 50
    );
    if (existingVault?.id) return existingVault.id;

    if (isBackendConnected) {
      const hasCodeTaken = readingLists.some(
        (l) => (l.code || '').trim().toUpperCase() === STANDALONE_READING_VAULT_CODE
      );
      const created = await noteListApi.create({
        ...(hasCodeTaken ? {} : { code: STANDALONE_READING_VAULT_CODE }),
        title: STANDALONE_READING_VAULT_TITLE,
        folderId: null,
        passages: [],
      });
      const enriched = {
        ...created,
        folderId: null,
        folderCode: null,
        folderName: null,
      };
      setReadingLists((prev) => [enriched, ...prev]);
      return enriched.id;
    }

    const localVault = {
      id: `local-list-${++eventSeqRef.current}`,
      code: STANDALONE_READING_VAULT_CODE,
      title: STANDALONE_READING_VAULT_TITLE,
      shortTitle: STANDALONE_READING_VAULT_TITLE,
      fullTitle: STANDALONE_READING_VAULT_TITLE,
      folderId: null,
      folderCode: null,
      folderName: null,
      count: 0,
      passages: [],
      createdAt: new Date().toISOString(),
    };
    setReadingLists((prev) => [localVault, ...prev]);
    return localVault.id;
  };

  // [READING] Gắn (di chuyển) một bài đọc sang danh sách từ vựng có sẵn HOẶC tạo danh sách mới ngay tại chỗ (kèm bộ câu hỏi)
  const handleMovePassageToList = async (sourceListId, passage, targetListId, newListConfig = null) => {
    const sourceList = readingLists.find((l) => String(l.id) === String(sourceListId));
    const targetList = targetListId
      ? readingLists.find((l) => String(l.id) === String(targetListId))
      : null;
    if (!sourceList || !passage || (!targetList && !newListConfig?.title?.trim())) return;

    const mapPassagePayload = (p, includeId = true) => ({
      ...(includeId && p.id ? { id: p.id } : {}),
      title: p.title || 'Bài đọc',
      content: p.content || '',
      wordCount: p.wordCount || 0,
      examCategory: p.examCategory || '',
      topics: Array.isArray(p.topics) ? p.topics : [],
    });

    const targetPrevPassages =
      targetList && Array.isArray(targetList.passages)
        ? targetList.passages.map((p) => mapPassagePayload(p, true))
        : [];

    const remainingSourcePassages = (sourceList.passages || []).filter(
      (p) => String(p.id) !== String(passage.id)
    );

    const hasQuestions = Array.isArray(passage.questionGroups) && passage.questionGroups.length > 0;
    const questionPayload = hasQuestions
      ? toQuestionSetPayload({
          questionStartNumber: passage.questionStartNumber || 1,
          paragraphLabels: Boolean(passage.paragraphLabels),
          groups: passage.questionGroups,
        })
      : null;

    if (isBackendConnected) {
      // 1. Nối bài đọc vào danh sách đích có sẵn HOẶC tạo mới danh sách kèm bài đọc đó
      let updatedTargetRaw;
      let newPassage;
      if (targetList) {
        updatedTargetRaw = await noteListApi.update(targetList.id, {
          code: targetList.code,
          title: targetList.title,
          folderId: targetList.folderId || null,
          sourceReference: targetList.sourceReference || '',
          note: targetList.note || '',
          passages: [...targetPrevPassages, mapPassagePayload(passage, false)],
        });
        newPassage =
          Array.isArray(updatedTargetRaw.passages) && updatedTargetRaw.passages.length > 0
            ? updatedTargetRaw.passages[updatedTargetRaw.passages.length - 1]
            : null;
      } else {
        updatedTargetRaw = await noteListApi.create({
          title: newListConfig.title.trim(),
          folderId: newListConfig.folderId || null,
          passages: [mapPassagePayload(passage, false)],
        });
        newPassage = Array.isArray(updatedTargetRaw.passages) ? updatedTargetRaw.passages[0] : null;
      }

      const targetFolder = updatedTargetRaw.folderId
        ? noteFolders.find((f) => String(f.id) === String(updatedTargetRaw.folderId))
        : null;
      let finalTarget = {
        ...updatedTargetRaw,
        folderId: updatedTargetRaw.folderId || null,
        folderCode: updatedTargetRaw.folderCode ?? (targetFolder ? targetFolder.code : null),
        folderName: updatedTargetRaw.folderName ?? (targetFolder ? targetFolder.name : null),
      };

      // 2. Sao lưu bộ câu hỏi sang bài đọc mới ở danh sách đích (nếu có)
      if (questionPayload && newPassage?.id) {
        const savedSet = await noteListApi.saveQuestions(
          finalTarget.id,
          newPassage.id,
          questionPayload
        );
        finalTarget = {
          ...finalTarget,
          passages: finalTarget.passages.map((p) =>
            String(p.id) === String(newPassage.id)
              ? {
                  ...p,
                  questionStartNumber: savedSet?.questionStartNumber ?? questionPayload.questionStartNumber,
                  questionGroups: savedSet?.groups || questionPayload.groups || [],
                  paragraphLabels: Boolean(savedSet?.paragraphLabels ?? questionPayload.paragraphLabels),
                }
              : p
          ),
        };
      }

      // 3. Gỡ bài đọc ra khỏi danh sách nguồn
      const updatedSource = await noteListApi.update(sourceList.id, {
        code: sourceList.code,
        title: sourceList.title,
        folderId: sourceList.folderId || null,
        sourceReference: sourceList.sourceReference || '',
        note: sourceList.note || '',
        passages: remainingSourcePassages.map((p) => mapPassagePayload(p, true)),
      });

      const sourceFolder = updatedSource.folderId
        ? noteFolders.find((f) => String(f.id) === String(updatedSource.folderId))
        : null;
      const finalSource = {
        ...updatedSource,
        folderId: updatedSource.folderId || null,
        folderCode: updatedSource.folderCode ?? (sourceFolder ? sourceFolder.code : null),
        folderName: updatedSource.folderName ?? (sourceFolder ? sourceFolder.name : null),
      };

      setReadingLists((prev) => {
        const mapped = prev.map((r) => {
          if (targetList && String(r.id) === String(finalTarget.id)) return finalTarget;
          if (String(r.id) === String(finalSource.id)) return finalSource;
          return r;
        });
        return targetList ? mapped : [finalTarget, ...mapped];
      });

      setSelectedReadingListId(finalTarget.id);
      setFocusPassageId(newPassage?.id || null);
      setCurrentView('reading-list');
      showToast(`Đã di chuyển bài đọc "${passage.title}" sang danh sách "${finalTarget.title}"!`);
      return;
    }

    // Local fallback
    const movedPassage = { ...passage, id: `local-passage-${++eventSeqRef.current}` };
    if (targetList) {
      setReadingLists((prev) =>
        prev.map((r) => {
          if (String(r.id) === String(targetList.id)) {
            return { ...r, passages: [...(r.passages || []), movedPassage] };
          }
          if (String(r.id) === String(sourceList.id)) {
            return { ...r, passages: remainingSourcePassages };
          }
          return r;
        })
      );
      setSelectedReadingListId(targetList.id);
      setFocusPassageId(movedPassage.id);
      setCurrentView('reading-list');
      showToast(`Đã di chuyển bài đọc "${passage.title}" sang danh sách "${targetList.title}"!`);
      return;
    }

    const folder = newListConfig.folderId
      ? noteFolders.find((f) => String(f.id) === String(newListConfig.folderId))
      : null;
    const createdLocalList = {
      id: `local-list-${++eventSeqRef.current}`,
      code: `LIST ${readingLists.length + 1}`,
      title: newListConfig.title.trim(),
      shortTitle: newListConfig.title.trim(),
      fullTitle: newListConfig.title.trim(),
      folderId: folder ? folder.id : null,
      folderCode: folder ? folder.code : null,
      folderName: folder ? folder.name : null,
      count: 0,
      passages: [movedPassage],
      createdAt: new Date().toISOString(),
    };
    setReadingLists((prev) => [
      createdLocalList,
      ...prev.map((r) =>
        String(r.id) === String(sourceList.id) ? { ...r, passages: remainingSourcePassages } : r
      ),
    ]);
    setSelectedReadingListId(createdLocalList.id);
    setFocusPassageId(movedPassage.id);
    setCurrentView('reading-list');
    showToast(`Đã tạo danh sách "${createdLocalList.title}" và di chuyển bài đọc "${passage.title}"!`);
  };

  // [READING] Gỡ bài đọc khỏi một danh sách từ vựng và chuyển về kho Bài đọc riêng lẻ (kèm bộ câu hỏi)
  const handleDetachPassageToStandalone = async (sourceListId, passage) => {
    const sourceList = readingLists.find((l) => String(l.id) === String(sourceListId));
    if (!sourceList || !passage) return;

    const STANDALONE_LIST_CODE = STANDALONE_READING_VAULT_CODE;
    const STANDALONE_LIST_TITLE = STANDALONE_READING_VAULT_TITLE;

    const mapPassagePayload = (p, includeId = true) => ({
      ...(includeId && p.id ? { id: p.id } : {}),
      title: p.title || 'Bài đọc',
      content: p.content || '',
      wordCount: p.wordCount || 0,
      examCategory: p.examCategory || '',
      topics: Array.isArray(p.topics) ? p.topics : [],
    });

    const existingVault = readingLists.find(
      (l) =>
        isStandaloneReadingVault(l) &&
        String(l.id) !== String(sourceList.id) &&
        (Array.isArray(l.passages) ? l.passages.length : 0) < 50
    );

    const remainingSourcePassages = (sourceList.passages || []).filter(
      (p) => String(p.id) !== String(passage.id)
    );

    const hasQuestions = Array.isArray(passage.questionGroups) && passage.questionGroups.length > 0;
    const questionPayload = hasQuestions
      ? toQuestionSetPayload({
          questionStartNumber: passage.questionStartNumber || 1,
          paragraphLabels: Boolean(passage.paragraphLabels),
          groups: passage.questionGroups,
        })
      : null;

    if (isBackendConnected) {
      // 1. Thêm bài đọc vào kho Bài đọc riêng lẻ (tạo kho nếu chưa có)
      let savedVaultRaw;
      let newPassage;
      if (existingVault) {
        const vaultPrevPassages = Array.isArray(existingVault.passages)
          ? existingVault.passages.map((p) => mapPassagePayload(p, true))
          : [];
        savedVaultRaw = await noteListApi.update(existingVault.id, {
          code: existingVault.code || STANDALONE_LIST_CODE,
          title: existingVault.title || STANDALONE_LIST_TITLE,
          folderId: null,
          sourceReference: existingVault.sourceReference || '',
          note: existingVault.note || '',
          passages: [...vaultPrevPassages, mapPassagePayload(passage, false)],
        });
        newPassage =
          Array.isArray(savedVaultRaw.passages) && savedVaultRaw.passages.length > 0
            ? savedVaultRaw.passages[savedVaultRaw.passages.length - 1]
            : null;
      } else {
        const hasCodeTaken = readingLists.some(
          (l) => (l.code || '').trim().toUpperCase() === STANDALONE_LIST_CODE
        );
        savedVaultRaw = await noteListApi.create({
          ...(hasCodeTaken ? {} : { code: STANDALONE_LIST_CODE }),
          title: STANDALONE_LIST_TITLE,
          folderId: null,
          passages: [mapPassagePayload(passage, false)],
        });
        newPassage = Array.isArray(savedVaultRaw.passages) ? savedVaultRaw.passages[0] : null;
      }

      let finalVault = {
        ...savedVaultRaw,
        folderId: null,
        folderCode: null,
        folderName: null,
      };

      // 2. Sao lưu bộ câu hỏi sang bài đọc mới trong kho riêng lẻ (nếu có)
      if (questionPayload && newPassage?.id) {
        const savedSet = await noteListApi.saveQuestions(
          finalVault.id,
          newPassage.id,
          questionPayload
        );
        finalVault = {
          ...finalVault,
          passages: finalVault.passages.map((p) =>
            String(p.id) === String(newPassage.id)
              ? {
                  ...p,
                  questionStartNumber: savedSet?.questionStartNumber ?? questionPayload.questionStartNumber,
                  questionGroups: savedSet?.groups || questionPayload.groups || [],
                  paragraphLabels: Boolean(savedSet?.paragraphLabels ?? questionPayload.paragraphLabels),
                }
              : p
          ),
        };
      }

      // 3. Gỡ bài đọc khỏi danh sách từ vựng hiện tại
      const updatedSource = await noteListApi.update(sourceList.id, {
        code: sourceList.code,
        title: sourceList.title,
        folderId: sourceList.folderId || null,
        sourceReference: sourceList.sourceReference || '',
        note: sourceList.note || '',
        passages: remainingSourcePassages.map((p) => mapPassagePayload(p, true)),
      });

      const sourceFolder = updatedSource.folderId
        ? noteFolders.find((f) => String(f.id) === String(updatedSource.folderId))
        : null;
      const finalSource = {
        ...updatedSource,
        folderId: updatedSource.folderId || null,
        folderCode: updatedSource.folderCode ?? (sourceFolder ? sourceFolder.code : null),
        folderName: updatedSource.folderName ?? (sourceFolder ? sourceFolder.name : null),
      };

      setReadingLists((prev) => {
        const updated = prev.map((r) => {
          if (String(r.id) === String(finalSource.id)) return finalSource;
          if (existingVault && String(r.id) === String(finalVault.id)) return finalVault;
          return r;
        });
        return existingVault ? updated : [finalVault, ...updated];
      });

      showToast(`Đã gỡ "${passage.title}" khỏi danh sách và chuyển về Bài đọc riêng lẻ!`);
      return;
    }

    // Local fallback
    const detachedPassage = { ...passage, id: `local-passage-${++eventSeqRef.current}` };
    setReadingLists((prev) => {
      if (existingVault) {
        return prev.map((r) => {
          if (String(r.id) === String(sourceList.id)) return { ...r, passages: remainingSourcePassages };
          if (String(r.id) === String(existingVault.id)) {
            return { ...r, passages: [...(r.passages || []), detachedPassage] };
          }
          return r;
        });
      }
      const newVault = {
        id: `local-list-${++eventSeqRef.current}`,
        code: STANDALONE_LIST_CODE,
        title: STANDALONE_LIST_TITLE,
        shortTitle: STANDALONE_LIST_TITLE,
        fullTitle: STANDALONE_LIST_TITLE,
        folderId: null,
        folderCode: null,
        folderName: null,
        count: 0,
        passages: [detachedPassage],
        createdAt: new Date().toISOString(),
      };
      return [
        newVault,
        ...prev.map((r) =>
          String(r.id) === String(sourceList.id) ? { ...r, passages: remainingSourcePassages } : r
        ),
      ];
    });
    showToast(`Đã gỡ "${passage.title}" khỏi danh sách và chuyển về Bài đọc riêng lẻ!`);
  };

  // Quản lý Thư Mục (Folder / Danh mục Cấp 2)
  const handleSaveNoteFolder = async (folderPayload) => {
    if (folderPayload.id) {
      try {
        if (isBackendConnected) {
          const updated = await noteFolderApi.update(folderPayload.id, folderPayload);
          setNoteFolders((prev) =>
            prev.map((f) => (f.id === folderPayload.id ? { ...f, ...updated } : f))
          );
          setReadingLists((prev) =>
            prev.map((l) =>
              l.folderId === folderPayload.id
                ? { ...l, folderCode: updated.code, folderName: updated.name }
                : l
            )
          );
          showToast('Cập nhật thư mục thành công!');
          return updated;
        }
      } catch (err) {
        console.error('Lỗi khi cập nhật thư mục lên Backend:', err);
        throw err;
      }

      setNoteFolders((prev) =>
        prev.map((f) => (f.id === folderPayload.id ? { ...f, ...folderPayload } : f))
      );
      setReadingLists((prev) =>
        prev.map((l) =>
          l.folderId === folderPayload.id
            ? { ...l, folderCode: folderPayload.code, folderName: folderPayload.name }
            : l
        )
      );
      showToast('Cập nhật thư mục thành công!');
      return folderPayload;
    }

    try {
      if (isBackendConnected) {
        const created = await noteFolderApi.create(folderPayload);
        setNoteFolders((prev) => [...prev, created]);
        showToast('Tạo thư mục mới thành công!');
        return created;
      }
    } catch (err) {
      console.error('Lỗi khi tạo thư mục lên Backend:', err);
      throw err;
    }

    const localFolder = {
      id: Date.now(),
      code: folderPayload.code,
      name: folderPayload.name,
      description: folderPayload.description || null,
      createdAt: new Date().toISOString(),
      totalLists: 0,
      totalWords: 0,
    };
    setNoteFolders((prev) => [...prev, localFolder]);
    showToast('Tạo thư mục mới thành công!');
    return localFolder;
  };

  // Hộp thoại xóa thư mục / danh sách có nhiều lựa chọn
  const eventSeqRef = useRef(0);
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Phím ESC thoát chế độ Quiz (chỉ khi đang ở pha active và không có modal nào cao hơn đang mở)
  useEffect(() => {
    if (quizSession?.phase !== 'active') return undefined;
    const handleEscQuiz = (e) => {
      if (e.key !== 'Escape') return;
      if (
        isAddModalOpen ||
        selectedDetailVocab ||
        peekVocab ||
        relatedGroupModalData ||
        notification.isOpen ||
        deleteDialog ||
        isAddReadingListModalOpen ||
        isNoteFolderModalOpen ||
        isCategoryModalOpen
      ) {
        return;
      }
      e.preventDefault();
      handleRequestExitQuiz();
    };
    window.addEventListener('keydown', handleEscQuiz);
    return () => window.removeEventListener('keydown', handleEscQuiz);
  }, [
    quizSession?.phase,
    isAddModalOpen,
    selectedDetailVocab,
    peekVocab,
    relatedGroupModalData,
    notification.isOpen,
    deleteDialog,
    isAddReadingListModalOpen,
    isNoteFolderModalOpen,
    isCategoryModalOpen,
    handleRequestExitQuiz,
  ]);

  const handleDeleteFolder = (folderId) => {
    const folder = noteFolders.find((f) => String(f.id) === String(folderId));
    const listsInFolder = readingLists.filter((l) => String(l.folderId) === String(folderId));
    const { linked, exclusive } = getVocabImpact(vocabList, listsInFolder.map((l) => l.id));
    const keptCount = linked.length - exclusive.length;

    setDeleteDialog({
      key: ++eventSeqRef.current,
      kind: 'folder',
      targetId: folderId,
      title: folder?.name ? `Xóa thư mục "${folder.name}"` : 'Xóa thư mục',
      summary: `Thư mục có ${listsInFolder.length} danh sách và ${linked.length} từ vựng. Chọn cách xóa:`,
      defaultValue: 'FOLDER_ONLY',
      options: [
        {
          value: 'FOLDER_ONLY',
          label: 'Chỉ xóa thư mục',
          description: 'Các danh sách bên trong được giữ lại dưới dạng danh sách riêng lẻ.',
          confirmText: 'Xóa thư mục',
        },
        {
          value: 'LISTS',
          label: 'Xóa thư mục và các danh sách',
          description: `Xóa ${listsInFolder.length} danh sách. Từ vựng vẫn được giữ trong kho từ vựng.`,
          confirmText: 'Xóa thư mục và danh sách',
          danger: true,
        },
        {
          value: 'ALL',
          label: 'Xóa tất cả',
          description:
            `Xóa thư mục, ${listsInFolder.length} danh sách và ${exclusive.length} từ vựng bên trong.` +
            (keptCount > 0 ? ` ${keptCount} từ còn nằm trong danh sách khác sẽ được giữ lại.` : ''),
          confirmText: 'Xóa tất cả',
          danger: true,
        },
      ],
    });
  };

  const handleDeleteReadingList = (id) => {
    const list = readingLists.find((l) => String(l.id) === String(id));
    const { linked, exclusive } = getVocabImpact(vocabList, [id]);
    const keptCount = linked.length - exclusive.length;
    const listCode = list?.shortTitle || list?.code || '';
    const listTitle = list?.title || '';
    const headerLabel = listCode || listTitle;
    const displayListName = listTitle || listCode;

    setDeleteDialog({
      key: ++eventSeqRef.current,
      kind: 'list',
      targetId: id,
      title: headerLabel ? `Xóa danh sách "${headerLabel}"` : 'Xóa danh sách',
      summary: (
        <div className="text-center">
          <p className="text-xs text-slate-500">Chọn cách xóa đối với danh sách</p>
          {displayListName && (
            <p className="text-sm font-bold text-crimson-primary mt-1 break-words">
              {displayListName}
            </p>
          )}
        </div>
      ),
      defaultValue: 'LIST_ONLY',
      options: [
        {
          value: 'LIST_ONLY',
          label: 'Chỉ xóa danh sách',
          description: 'Từ vựng vẫn được giữ trong kho từ vựng.',
          confirmText: 'Xóa danh sách',
        },
        {
          value: 'WITH_VOCAB',
          label: 'Xóa danh sách và từ vựng bên trong',
          description:
            `Xóa ${exclusive.length} từ vựng chỉ thuộc danh sách này.` +
            (keptCount > 0 ? ` ${keptCount} từ còn nằm trong danh sách khác sẽ được giữ lại.` : ''),
          confirmText: 'Xóa danh sách và từ vựng',
          danger: true,
        },
      ],
    });
  };

  // Gỡ các danh sách khỏi state; deleteVocab = true thì gỡ luôn từ vựng chỉ thuộc các danh sách đó
  const removeReadingListsLocally = (listIds, deleteVocab) => {
    const idSet = new Set(listIds.map(String));
    if (idSet.size === 0) return;
    setReadingLists((prev) => prev.filter((l) => !idSet.has(String(l.id))));
    try {
      const saved = localStorage.getItem('reading_list_custom_order');
      if (saved) {
        const orderIds = JSON.parse(saved).filter((item) => !idSet.has(String(item)));
        localStorage.setItem('reading_list_custom_order', JSON.stringify(orderIds));
      }
    } catch (err) {
      console.warn('Không cập nhật được thứ tự danh sách đã lưu:', err);
    }
    if (deleteVocab) {
      setVocabList((prev) =>
        prev.filter((v) => {
          const ids = getVocabListIds(v);
          return !(ids.length > 0 && ids.every((listId) => idSet.has(listId)));
        })
      );
    }
    if (selectedReadingListId && idSet.has(String(selectedReadingListId))) {
      setSelectedReadingListId(null);
      setCurrentView('master');
    }
  };

  const deleteFolderWithMode = async (folderId, mode) => {
    const listIds = readingLists
      .filter((l) => String(l.folderId) === String(folderId))
      .map((l) => l.id);
    const { exclusive } = getVocabImpact(vocabList, listIds);

    const result = isBackendConnected ? await noteFolderApi.delete(folderId, mode) : null;

    setNoteFolders((prev) => {
      const next = prev.filter((f) => String(f.id) !== String(folderId));
      try {
        localStorage.setItem('note_folder_custom_order', JSON.stringify(next.map((f) => f.id)));
      } catch (err) {
        console.warn('Không cập nhật được thứ tự thư mục đã lưu:', err);
      }
      return next;
    });
    if (currentView === 'folder' && String(selectedFolderId) === String(folderId)) {
      setCurrentView('list-vocabulary');
      setSelectedFolderId(null);
    }

    if (mode === 'FOLDER_ONLY') {
      setReadingLists((prev) =>
        prev.map((l) =>
          String(l.folderId) === String(folderId)
            ? { ...l, folderId: null, folderCode: null, folderName: null }
            : l
        )
      );
      showToast('Đã xóa thư mục. Các danh sách bên trong được giữ lại.');
      return;
    }

    removeReadingListsLocally(listIds, mode === 'ALL');
    if (isBackendConnected) {
      refreshLightweightCounts({ categories: mode === 'ALL', families: mode === 'ALL', folders: true });
    }

    const listCount = result?.deletedListCount ?? listIds.length;
    const vocabCount = result?.deletedVocabCount ?? exclusive.length;
    showToast(
      mode === 'ALL'
        ? `Đã xóa thư mục, ${listCount} danh sách và ${vocabCount} từ vựng.`
        : `Đã xóa thư mục và ${listCount} danh sách.`
    );
  };

  const deleteReadingListWithMode = async (id, mode) => {
    const { exclusive } = getVocabImpact(vocabList, [id]);
    const result = isBackendConnected ? await noteListApi.delete(id, mode) : null;

    removeReadingListsLocally([id], mode === 'WITH_VOCAB');
    if (isBackendConnected) {
      refreshLightweightCounts({ categories: mode === 'WITH_VOCAB', families: mode === 'WITH_VOCAB', folders: true });
    }

    const vocabCount = result?.deletedVocabCount ?? exclusive.length;
    showToast(
      mode === 'WITH_VOCAB'
        ? `Đã xóa danh sách và ${vocabCount} từ vựng.`
        : 'Đã xóa danh sách. Từ vựng vẫn được giữ lại.'
    );
  };

  const deleteVocabWithMode = async (id, mode, listId, categoryId) => {
    if (mode === 'TOPIC_ONLY') {
      const cat = categories.find((c) => String(c.id) === String(categoryId));
      if (isBackendConnected) await vocabApi.unlinkFromCategory(id, categoryId);
      setVocabList((prev) =>
        prev.map((v) =>
          String(v.id) === String(id)
            ? { ...v, categories: (v.categories || []).filter((n) => n !== cat?.name) }
            : v
        )
      );
      showToast('Đã xóa từ khỏi topic. Thẻ vẫn còn trong All Vocabulary.');
    } else if (mode === 'LIST_ONLY') {
      if (isBackendConnected) await vocabApi.unlinkFromList(id, listId);
      setVocabList((prev) =>
        prev.map((v) => {
          if (String(v.id) !== String(id)) return v;
          const remaining = getVocabNoteListIds(v).filter((x) => x !== String(listId));
          return {
            ...v,
            noteLists: (v.noteLists || []).filter((nl) => remaining.includes(String(nl?.id ?? nl))),
            noteListIds: remaining,
            readingListId: remaining[0] || null,
          };
        })
      );
      showToast('Đã xóa từ khỏi danh sách. Thẻ vẫn còn trong All Vocabulary.');
    } else {
      if (isBackendConnected) await vocabApi.delete(id);
      setVocabList((prev) => prev.filter((v) => String(v.id) !== String(id)));
      setLastMutation({ type: 'delete', data: id, timestamp: ++eventSeqRef.current });
      setSelectedDetailVocab((prev) => (prev?.id === id ? null : prev));
      showToast('Đã xóa vĩnh viễn từ vựng.');
    }
    if (isBackendConnected) {
      refreshLightweightCounts({
        categories: mode !== 'LIST_ONLY',
        families: mode === 'ALL' || !mode,
        folders: mode !== 'TOPIC_ONLY',
      });
    }
  };

  const handleConfirmDelete = async (mode) => {
    if (!deleteDialog || isDeleting) return;
    const { kind, targetId } = deleteDialog;
    setIsDeleting(true);
    try {
      if (kind === 'folder') {
        await deleteFolderWithMode(targetId, mode);
      } else if (kind === 'vocab') {
        await deleteVocabWithMode(targetId, mode, deleteDialog.listId, deleteDialog.categoryId);
      } else {
        await deleteReadingListWithMode(targetId, mode);
      }
      setDeleteDialog(null);
    } catch (err) {
      console.error('Lỗi khi xóa:', err);
      setDeleteDialog(null);
      showNotification({
        title: 'Xóa không thành công',
        message: err?.message || 'Đã xảy ra lỗi khi xóa. Vui lòng thử lại.',
        type: 'danger',
        isAlertOnly: true,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Reorder Reading Lists (Drag and drop)
  const handleReorderReadingLists = async (reorderedLists) => {
    setReadingLists(reorderedLists);
    try {
      const orderIds = reorderedLists.map((l) => l.id);
      localStorage.setItem('reading_list_custom_order', JSON.stringify(orderIds));
      if (isBackendConnected) {
        await noteListApi.reorder(orderIds);
      }
    } catch (e) {
      console.warn('Lỗi khi lưu thứ tự reading list vào backend/localStorage:', e);
    }
  };

  // Reorder Note Folders (Drag and drop thư mục bên menu trái)
  const handleReorderNoteFolders = async (reorderedFolders) => {
    setNoteFolders(reorderedFolders);
    try {
      const orderIds = reorderedFolders.map((f) => f.id);
      localStorage.setItem('note_folder_custom_order', JSON.stringify(orderIds));
      if (isBackendConnected) {
        await noteFolderApi.reorder(orderIds);
      }
    } catch (e) {
      console.warn('Lỗi khi lưu thứ tự noteFolders vào backend/localStorage:', e);
    }
  };

  // Di chuyển danh sách từ vựng sang thư mục khác (hoặc ra ngoài danh sách riêng lẻ)
  const handleMoveReadingListToFolder = async ({
    listId,
    targetFolderId,
    targetListId = null,
    dropPosition = 'after',
  }) => {
    const list = readingLists.find((l) => String(l.id) === String(listId));
    if (!list) return;

    const targetFolder = targetFolderId
      ? noteFolders.find((f) => String(f.id) === String(targetFolderId))
      : null;

    const updatedPayload = {
      ...list,
      folderId: targetFolder ? targetFolder.id : null,
      folderCode: targetFolder ? targetFolder.code : null,
      folderName: targetFolder ? targetFolder.name : null,
    };

    try {
      if (isBackendConnected) {
        // [FIX update_v1] Chỉ đổi thư mục: không gửi bài đọc (bản tóm tắt không có nội dung) -> server giữ nguyên bài đọc
        const folderOnlyPayload = { ...updatedPayload };
        delete folderOnlyPayload.passages;
        delete folderOnlyPayload.passage;
        await noteListApi.update(list.id, folderOnlyPayload);
      }
    } catch (err) {
      console.error('Lỗi khi cập nhật thư mục cho danh sách trên backend:', err);
    }

    setReadingLists((prev) => {
      let nextLists = prev.map((l) =>
        String(l.id) === String(listId)
          ? {
              ...l,
              folderId: targetFolder ? targetFolder.id : null,
              folderCode: targetFolder ? targetFolder.code : null,
              folderName: targetFolder ? targetFolder.name : null,
            }
          : l
      );

      // Nếu có thả trước/sau một danh sách cụ thể ở thư mục đích
      if (targetListId && String(targetListId) !== String(listId)) {
        const movedItem = nextLists.find((l) => String(l.id) === String(listId));
        if (movedItem) {
          nextLists = nextLists.filter((l) => String(l.id) !== String(listId));
          const targetIdx = nextLists.findIndex((l) => String(l.id) === String(targetListId));
          if (targetIdx !== -1) {
            const insertIdx = dropPosition === 'before' ? targetIdx : targetIdx + 1;
            nextLists.splice(insertIdx, 0, movedItem);
          } else {
            nextLists.push(movedItem);
          }
        }
      }

      try {
        const orderIds = nextLists.map((l) => l.id);
        localStorage.setItem('reading_list_custom_order', JSON.stringify(orderIds));
        if (isBackendConnected) {
          noteListApi.reorder(orderIds).catch((err) => console.warn('Lỗi đồng bộ thứ tự list sau khi di chuyển:', err));
        }
      } catch {}

      return nextLists;
    });

    const targetName = targetFolder ? targetFolder.name : 'Danh sách riêng lẻ';
    showToast({
      title: 'Chuyển thư mục thành công',
      message: `Đã chuyển danh sách "${list.title || list.code || 'LIST'}" sang "${targetName}"`,
      type: 'success',
    });
  };

  // Update Reading List (syncs to Spring Boot if available)
  const handleUpdateReadingList = async (id, updatedPayload, options = {}) => {
    // Kiểm tra trùng mã danh sách khi cập nhật (ngoại trừ chính nó)
    if (updatedPayload.code !== undefined && updatedPayload.code !== null) {
      const targetCode = String(updatedPayload.code).trim().toUpperCase();
      if (
        targetCode &&
        readingLists.some(
          (r) =>
            String(r.id) !== String(id) &&
            (r.code || r.shortTitle || '').trim().toUpperCase() === targetCode
        )
      ) {
        showNotification({
          title: 'Trùng mã danh sách',
          message: `Mã danh sách "${updatedPayload.code}" đã được sử dụng bởi danh sách khác. Vui lòng chọn một mã khác!`,
          type: 'danger',
          isAlertOnly: true,
          confirmText: 'Đã hiểu',
        });
        return;
      }
    }

    try {
      if (isBackendConnected) {
        const updated = await noteListApi.update(id, updatedPayload);
        if (updated) {
          const folder = updatedPayload.folderId
            ? noteFolders.find((f) => String(f.id) === String(updatedPayload.folderId))
            : null;
          const enriched = {
            ...updated,
            folderId: updated.folderId !== undefined ? updated.folderId : (folder ? folder.id : null),
            folderCode: updated.folderCode !== undefined ? updated.folderCode : (folder ? folder.code : null),
            folderName: updated.folderName !== undefined ? updated.folderName : (folder ? folder.name : null),
          };
          setReadingLists((prev) =>
            prev.map((r) => (r.id === id ? { ...r, ...enriched } : r))
          );
          if (!options?.silent) {
            showToast('Cập nhật bài đọc thành công!');
          }
          return enriched;
        }
      }
    } catch (err) {
      console.error('Lỗi khi cập nhật Reading List lên Backend:', err);
      if (options?.throwOnError) {
        throw err;
      }
    }

    // Local fallback
    setReadingLists((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const code = updatedPayload.code !== undefined ? updatedPayload.code : r.code;
        const title = updatedPayload.title !== undefined ? updatedPayload.title : r.title;
        const folder = updatedPayload.folderId
          ? noteFolders.find((f) => String(f.id) === String(updatedPayload.folderId))
          : null;
        return {
          ...r,
          ...updatedPayload,
          code,
          title,
          shortTitle: code || r.shortTitle,
          fullTitle: code ? `${code}: ${title}` : title,
          folderId: updatedPayload.folderId !== undefined ? (folder ? folder.id : null) : r.folderId,
          folderCode: updatedPayload.folderId !== undefined ? (folder ? folder.code : null) : r.folderCode,
          folderName: updatedPayload.folderId !== undefined ? (folder ? folder.name : null) : r.folderName,
        };
      })
    );
    if (!options?.silent) {
      showToast('Cập nhật bài đọc thành công!');
    }
  };

  // Add or update Category (syncs to Spring Boot if available)
  const handleSaveCategory = async (categoryPayload, editId) => {
    const targetId = editId || editingCategory?.id;

    try {
      if (targetId && isBackendConnected) {
        const updated = await categoryApi.update(targetId, categoryPayload);
        setCategories((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  ...categoryPayload,
                  ...updated,
                  icon: updated?.icon || categoryPayload.icon || c.icon || 'label',
                }
              : c
          )
        );
        if (editingCategory && selectedCategory === editingCategory.name) {
          setSelectedCategory(categoryPayload.name);
        }
        if (editingCategory && editingCategory.name !== categoryPayload.name) {
          setVocabList((prev) =>
            prev.map((v) => ({
              ...v,
              categories: (v.categories || []).map((catName) =>
                catName === editingCategory.name ? categoryPayload.name : catName
              ),
            }))
          );
        }
        setIsCategoryModalOpen(false);
        setEditingCategory(null);
        return updated;
      }

      if (isBackendConnected) {
        const created = await categoryApi.create(categoryPayload);
        const normalizedCreated = {
          ...created,
          icon: created?.icon || categoryPayload.icon || 'label',
        };
        setCategories((prev) => [...prev, normalizedCreated]);
        setIsCategoryModalOpen(false);
        setEditingCategory(null);
        return normalizedCreated;
      }
    } catch (err) {
      console.error('Lỗi khi lưu/cập nhật danh mục lên Backend:', err);
    }

    // Local fallback
    if (targetId) {
      setCategories((prev) =>
        prev.map((c) =>
          c.id === targetId ? { ...c, ...categoryPayload } : c
        )
      );
      if (editingCategory && selectedCategory === editingCategory.name) {
        setSelectedCategory(categoryPayload.name);
      }
      if (editingCategory && editingCategory.name !== categoryPayload.name) {
        setVocabList((prev) =>
          prev.map((v) => ({
            ...v,
            categories: (v.categories || []).map((catName) =>
              catName === editingCategory.name ? categoryPayload.name : catName
            ),
          }))
        );
      }
    } else {
      const localNewCat = {
        id: Date.now(),
        name: categoryPayload.name,
        colorCode: categoryPayload.colorCode || '#E31E24',
        icon: categoryPayload.icon || 'label',
        description: categoryPayload.description || '',
        count: 0,
      };
      setCategories((prev) => [...prev, localNewCat]);
    }

    setIsCategoryModalOpen(false);
    setEditingCategory(null);
  };

  // Delete Category (Topic Vocabulary)
  const handleDeleteCategory = (cat) => {
    showNotification({
      title: 'Xóa chủ đề từ vựng',
      message: `Bạn có chắc chắn muốn xóa chủ đề "${cat.name}" khỏi hệ thống Topic Vocabulary? Các từ vựng sẽ không bị xóa mà chỉ được gỡ bỏ khỏi chủ đề này.`,
      type: 'danger',
      confirmText: 'Xóa chủ đề',
      onConfirm: async () => {
        try {
          if (isBackendConnected) {
            await categoryApi.delete(cat.id);
          }
        } catch (err) {
          console.error('Lỗi khi xóa danh mục trên Backend:', err);
        }
        setCategories((prev) => prev.filter((c) => c.id !== cat.id));
        if (selectedCategory === cat.name) {
          setSelectedCategory(null);
        }
        // Remove category from vocabs locally
        setVocabList((prev) =>
          prev.map((v) => ({
            ...v,
            categories: (v.categories || []).filter((catName) => catName !== cat.name),
          }))
        );
      },
    });
  };

  // Gom nhóm các từ vựng cùng họ vào một Word Family (tạo mới hoặc gắn vào cụm có sẵn)
  const handleGroupWordFamily = async ({ rootWord, description = '', vocabIds = [] }) => {
    const trimmedRoot = (rootWord || '').trim();
    if (!trimmedRoot) return;

    const idSet = new Set((vocabIds || []).map(String));
    try {
      if (isBackendConnected) {
        await wordFamilyApi.groupVocabs({
          rootWord: trimmedRoot,
          description,
          vocabIds: Array.from(idSet),
        });
        setVocabList((prev) =>
          prev.map((v) =>
            idSet.has(String(v.id)) ? { ...v, rootWord: trimmedRoot } : v
          )
        );
        await refreshLightweightCounts({ families: true });
        showToast({
          title: 'Đã gom gia đình từ',
          message: `Đã cập nhật gia đình từ "${trimmedRoot}" thành công!`,
          type: 'success',
        });
        return;
      }
    } catch (err) {
      console.warn('Gom Word Family trên Backend thất bại, cập nhật cục bộ:', err);
    }

    // Fallback cục bộ khi offline
    setVocabList((prev) =>
      prev.map((v) =>
        idSet.has(String(v.id))
          ? { ...v, rootWord: trimmedRoot, wordFamily: [trimmedRoot] }
          : v
      )
    );
    showToast({
      title: 'Đã gom gia đình từ',
      message: `Đã gom nhóm vào gia đình từ "${trimmedRoot}".`,
      type: 'success',
    });
  };

  // Update Word Family (representative root word & member ordering)
  const handleUpdateWordFamily = async ({ id, rootWord, oldRootWord, memberOrder }) => {
    try {
      if (id && isBackendConnected) {
        await wordFamilyApi.update(id, { rootWord, memberOrder });
      }
    } catch (err) {
      console.warn('Lưu Word Family lên Backend thất bại, lưu cục bộ:', err);
    }

    // Update wordFamilies list
    setWordFamilies((prev) => {
      const idx = prev.findIndex(
        (wf) => (id && wf.id === id) || (oldRootWord && wf.rootWord?.toLowerCase() === oldRootWord.toLowerCase())
      );
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          rootWord: rootWord || next[idx].rootWord,
          memberOrder: Array.isArray(memberOrder) ? memberOrder.join(',') : (memberOrder || next[idx].memberOrder),
        };
        return next;
      }
      return prev;
    });

    // Update vocabularies belonging to this word family so their rootWord matches
    setVocabList((prev) =>
      prev.map((v) => {
        const matchesFamily =
          (id && v.wordFamilyId === id) ||
          (oldRootWord && v.rootWord?.toLowerCase() === oldRootWord.toLowerCase()) ||
          (memberOrder &&
            memberOrder.some(
              (token) =>
                String(token) === String(v.id) ||
                String(token).toLowerCase() === v.word?.toLowerCase()
            ));

        if (matchesFamily) {
          return {
            ...v,
            rootWord: rootWord || v.rootWord,
            wordFamilyId: id || v.wordFamilyId,
          };
        }
        return v;
      })
    );
  };

  // Delete Word Family
  const handleDeleteWordFamily = (family) => {
    if (!family) return;
    const { id, rootWord, items = [] } = family;
    const memberWords = items.map((it) => it?.word).filter(Boolean);
    const previewWords =
      memberWords.length > 3
        ? `${memberWords.slice(0, 3).join(', ')} và ${memberWords.length - 3} từ khác`
        : memberWords.join(', ');

    showNotification({
      title: `Xóa gia đình từ "${rootWord}"?`,
      message: (
        <div className="flex flex-col gap-3">
          <p>
            Cụm gia đình từ{' '}
            <span className="font-bold text-slate-900">"{rootWord}"</span>
            {memberWords.length > 0 ? ` (${memberWords.length} từ)` : ''} sẽ bị gỡ khỏi danh sách.
          </p>
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
            <span className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0 mt-0.5">
              verified_user
            </span>
            <span>
              Các từ vựng bên trong
              {previewWords ? (
                <>
                  {' '}
                  (<span className="font-semibold text-slate-800">{previewWords}</span>)
                </>
              ) : null}{' '}
              vẫn được giữ nguyên an toàn trong kho từ vựng của bạn.
            </span>
          </div>
        </div>
      ),
      type: 'danger',
      confirmText: 'Xóa cụm từ',
      cancelText: 'Hủy bỏ',
      onConfirm: async () => {
        try {
          if (id && isBackendConnected) {
            await wordFamilyApi.delete(id);
          }
        } catch (err) {
          console.warn('Lỗi khi xóa Word Family trên Backend, xóa cục bộ:', err);
        }

        // 1. Remove from wordFamilies
        setWordFamilies((prev) =>
          prev.filter(
            (wf) => !((id && wf.id === id) || (rootWord && wf.rootWord?.toLowerCase() === rootWord.toLowerCase()))
          )
        );

        // 2. Unlink vocabularies that belonged to this family
        setVocabList((prev) =>
          prev.map((v) => {
            const matchesFamily =
              (id && v.wordFamilyId === id) ||
              (rootWord && v.rootWord?.toLowerCase() === rootWord.toLowerCase()) ||
              (Array.isArray(v.wordFamily) && v.wordFamily.some((w) => w?.toLowerCase() === rootWord.toLowerCase()));

            if (matchesFamily) {
              return {
                ...v,
                wordFamilyId: null,
                rootWord: null,
                wordFamily: [],
              };
            }
            return v;
          })
        );

        // 3. Clean up localStorage
        try {
          ['lexiconvocab_family_config', 'linearvocab_family_config'].forEach((STORAGE_KEY) => {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
              const cfg = JSON.parse(raw);
              if (id) delete cfg[String(id)];
              if (rootWord) delete cfg[rootWord.toLowerCase()];
              localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
            }
          });
        } catch (e) {
          console.error('Cannot clean up family config in localStorage', e);
        }

        showToast({
          title: 'Đã xóa gia đình từ',
          message: `Gia đình từ "${rootWord}" đã được gỡ bỏ thành công!`,
          type: 'success',
        });
      },
    });
  };

  // Danh sách từ vựng thực sự (ẩn kho bài đọc riêng lẻ READING_VAULT khỏi List Vocabulary & các modal chọn danh sách từ)
  const vocabReadingLists = React.useMemo(
    () => (readingLists || []).filter((l) => !isStandaloneReadingVault(l)),
    [readingLists]
  );

  // Active reading list object (hỗ trợ so khớp id dạng số hoặc chuỗi, hoặc code)
  const activeReadingList = readingLists.find(
    (r) => String(r.id) === String(selectedReadingListId) || r.code === selectedReadingListId
  );

  // Lazy-load nội dung chi tiết (HTML bài đọc & bộ câu hỏi) khi mở Reading List lần đầu
  useEffect(() => {
    if (currentView !== 'reading-list' || !isBackendConnected || !activeReadingList?.id) return;
    if (activeReadingList._detailLoaded) return;
    ensureReadingListDetailLoaded(activeReadingList.id);
  }, [currentView, isBackendConnected, activeReadingList?.id, activeReadingList?._detailLoaded, ensureReadingListDetailLoaded]);

  // Active category object
  const activeCategory = categories.find(
    (c) => String(c.id) === String(selectedCategory) || c.name === selectedCategory
  );

  const renderPage = () => {
  // Trang chủ: DOL English
  if (currentView === 'home') {
    return (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="min-h-screen max-lg:min-h-dvh bg-white">
        <HomePage
          currentUser={currentUser}
          onNavigateLogin={() => navigateTo('login')}
          onNavigateRegister={() => navigateTo('register')}
          onNavigateVocab={handleEnterWorkspaceFromHome}
          onLogout={handleLogout}
          onNavigateProfile={() => {
            setCurrentView('profile');
            setSelectedReadingListId(null);
            setSelectedCategory(null);
          }}
        />
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={closeNotification}
          onConfirm={notification.onConfirm}
          title={notification.title}
          message={notification.message}
          type={notification.type}
          confirmText={notification.confirmText}
          cancelText={notification.cancelText}
          isAlertOnly={notification.isAlertOnly}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  // Trang riêng: Đăng nhập
  if (currentView === 'login') {
    return (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)]">
        <LoginPage
          key={authEmailPrefill}
          initialEmail={authEmailPrefill}
          onNavigateRegister={() => navigateTo('register')}
          onNavigateHome={() => navigateTo('home')}
          onNavigateForgotPassword={(email) => {
            setAuthEmailPrefill(email || '');
            navigateTo('forgot-password');
          }}
          onLoginSuccess={(user, message) => {
            handleAuthSuccess(user, message);
          }}
        />
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={closeNotification}
          onConfirm={notification.onConfirm}
          title={notification.title}
          message={notification.message}
          type={notification.type}
          confirmText={notification.confirmText}
          cancelText={notification.cancelText}
          isAlertOnly={notification.isAlertOnly}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  // Trang riêng: Quên mật khẩu (gửi OTP qua email)
  if (currentView === 'forgot-password') {
    return (
      <ForgotPasswordPage
        initialEmail={authEmailPrefill}
        onNavigateHome={() => navigateTo('home')}
        onBackToLogin={(email) => {
          setAuthEmailPrefill(email || '');
          navigateTo('login');
        }}
      />
    );
  }

  // Trang riêng: Đăng ký
  if (currentView === 'register') {
    return (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)]">
        <RegisterPage
          initialData={pendingRegistrationData}
          onNavigateLogin={() => navigateTo('login')}
          onNavigateHome={() => navigateTo('home')}
          onNavigateOtp={handleNavigateOtpWithLaunch}
          onRegisterSuccess={(user, message) => {
            setPendingRegistrationData(null);
            try {
              sessionStorage.removeItem('pending_registration');
            } catch (e) {}
            handleAuthSuccess(user, message, 'register');
          }}
        />
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={closeNotification}
          onConfirm={notification.onConfirm}
          title={notification.title}
          message={notification.message}
          type={notification.type}
          confirmText={notification.confirmText}
          cancelText={notification.cancelText}
          isAlertOnly={notification.isAlertOnly}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  // Trang riêng: Xác thực OTP 6 số
  if (currentView === 'verify-otp') {
    return (
      <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)]">
        <VerifyOtpPage
          registrationData={pendingRegistrationData}
          onNavigateHome={() => navigateTo('home')}
          onRegisterSuccess={(user, message) => {
            setPendingRegistrationData(null);
            try {
              sessionStorage.removeItem('pending_registration');
            } catch (e) {}
            handleAuthSuccess(user, message, 'register');
          }}
        />
        <NotificationModal
          isOpen={notification.isOpen}
          onClose={closeNotification}
          onConfirm={notification.onConfirm}
          title={notification.title}
          message={notification.message}
          type={notification.type}
          confirmText={notification.confirmText}
          cancelText={notification.cancelText}
          isAlertOnly={notification.isAlertOnly}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </div>
    );
  }

  const isCosmicDark = Boolean(quizSession?.isViewSwitched);

  return (
    <div
      /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ 
      className={`h-screen max-lg:h-dvh overflow-hidden font-body antialiased ${
        isCosmicDark ? 'bg-[#091022] text-slate-100' : 'bg-canvas-slate text-text-body'
      }`}
    >
      {/* Nút Floating Action Button (FAB) thêm từ vựng mới (ẩn khi đang ở chế độ Flashcard, Quiz Vũ trụ hoặc trang quản lý bài đọc Reading Lists) */}
      {/* [MOBILE] Ẩn FAB khi ngăn kéo sidebar đang mở trên màn nhỏ; né thanh Home iPhone (safe-area) */}
      {!flashcardSession && !isCosmicDark && !(isCompact && !isSidebarCollapsed) && currentView !== 'reading-lists' && (
      <button
        type="button"
        onClick={handleOpenAddModal}
        title="Thêm từ vựng mới"
        aria-label="Thêm từ vựng mới"
        className="max-sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-sm:right-4 fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-crimson-primary hover:bg-crimson-dark text-white flex items-center justify-center shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer group focus:outline-none focus:ring-4 focus:ring-red-300/50"
      >
        <svg
          className="w-7 h-7 text-white transition-transform duration-200 group-hover:rotate-90"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      </button>
      )}

      {/* Sidebar Navigation */}
      <Sidebar
        isCosmicMode={isCosmicDark}
        currentView={currentView}
        setCurrentView={setCurrentView}
        selectedReadingListId={selectedReadingListId}
        setSelectedReadingListId={setSelectedReadingListId}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        selectedFolderId={selectedFolderId}
        onOpenFolder={handleOpenFolder}
        readingLists={readingLists}
        noteFolders={noteFolders}
        categories={categories}
        vocabList={vocabList}
        onOpenAddModal={handleOpenAddModal}
        onOpenAddReadingListModal={handleOpenAddReadingListModal}
        onOpenRedeemShareCode={() => setIsRedeemModalOpen(true)} // [READING]
        onOpenAddFolderModal={handleOpenAddFolderModal}
        onEditFolder={handleEditFolder}
        onDeleteFolder={handleDeleteFolder}
        onOpenAddCategoryModal={handleOpenAddCategoryModal}
        onEditCategory={handleEditCategory}
        onDeleteCategory={handleDeleteCategory}
        onEditReadingList={handleEditReadingList}
        onDeleteReadingList={handleDeleteReadingList}
        onReorderReadingLists={handleReorderReadingLists}
        onReorderNoteFolders={handleReorderNoteFolders}
        onMoveReadingListToFolder={handleMoveReadingListToFolder}
        showNotification={showNotification}
        onNavigateHome={() => navigateTo('home')}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
      />

      {/* Backdrop overlay khi Sidebar đang mở trên thiết bị màn hình nhỏ (<lg) */}
      {!isSidebarCollapsed && (
        <div
          /* [MOBILE] max-lg:z-[45]: class z-45 không tồn tại trong Tailwind 3 nên lớp phủ trước đây không có z-index; touch-none: vuốt trên lớp phủ không cuộn nội dung */
          className="fixed inset-0 bg-slate-900/30 backdrop-blur-2xs z-45 lg:hidden transition-opacity duration-300 max-lg:z-[45] max-lg:touch-none"
          onClick={handleToggleSidebar}
          aria-label="Đóng thanh điều hướng"
        />
      )}

      {/* Main Content Area: Tự động co giãn mượt mà khi thu nhỏ / mở rộng Sidebar */}
      <div className={`h-full flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
        isSidebarCollapsed ? 'pl-0' : 'pl-0 lg:pl-[260px]'
      }`}>
        {/* Top Header */}
        <Header
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          selectedPos={selectedPos}
          setSelectedPos={setSelectedPos}
          onOpenAddModal={handleOpenAddModal}
          currentView={currentView}
          currentUser={currentUser}
          onOpenAuthModal={handleOpenAuthModal}
          onLogout={handleLogout}
          onNavigateProfile={() => {
            setCurrentView('profile');
            setSelectedReadingListId(null);
            setSelectedCategory(null);
          }}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={handleToggleSidebar}
          currentFolderName={
            currentView === 'folder'
              ? noteFolders.find((f) => String(f.id) === String(selectedFolderId))?.name || null
              : currentView === 'reading-list' && activeReadingList?.folderId
              ? noteFolders.find((f) => String(f.id) === String(activeReadingList.folderId))?.name || null
              : null
          }
          currentListTitle={currentView === 'reading-list' ? activeReadingList?.title || null : null}
          onNavigateFolder={
            currentView === 'reading-list' && activeReadingList?.folderId
              ? () => handleOpenFolder(activeReadingList.folderId)
              : null
          }
          onNavigateListVocabulary={() => {
            setCurrentView('list-vocabulary');
            setSelectedFolderId(null);
            setSelectedReadingListId(null);
            setSelectedCategory(null);
          }}
          onNavigateReadingLists={() => {
            setCurrentView('reading-lists');
            setSelectedFolderId(null);
            setSelectedReadingListId(null);
            setFocusPassageId(null);
            setSelectedCategory(null);
          }}
          isStandaloneReadingVault={Boolean(
            currentView === 'reading-list' && isStandaloneReadingVault(activeReadingList)
          )}
          isFlashcardMode={Boolean(flashcardSession)}
          flashcardTitle={flashcardSession?.title || null}
          onExitFlashcard={handleExitFlashcard}
          isQuizMode={Boolean(quizSession?.isViewSwitched)}
          quizTitle={quizSession?.title || null}
          onExitQuiz={handleRequestExitQuiz}
          isCosmicMode={isCosmicDark}
        />

        {/* Hiệu ứng Cơn lốc bài 3D + Sóng hạt Crimson thu gom từ vựng vào bộ thẻ Flashcard */}
        {flashcardSession?.phase === 'gathering' && (
          <FlashcardGatherOverlay
            snapshots={flashcardSession.snapshots}
            words={flashcardSession.words}
            title={flashcardSession.title}
            targetRect={flashcardSession.targetRect}
            onComplete={handleGatherComplete}
            onCancel={handleExitFlashcard}
          />
        )}

        {/* Hiệu ứng Cổng Không Gian 2D Toàn Màn Hình (Vào: lan vũ trụ đen phủ kín | Ra: hút toàn bộ màu đen về trắng) */}
        {quizSession?.phase === 'portal' && (
          <QuizPortalOverlay
            mode="enter"
            title={quizSession.title}
            originPoint={quizSession.originPoint}
            onSwitchView={handleQuizPortalSwitch}
            onComplete={handleQuizPortalComplete}
            onCancel={handleCancelQuizPortal}
          />
        )}

        {quizSession?.phase === 'exiting' && (
          <QuizPortalOverlay
            mode="exit"
            title={quizSession.title}
            onSwitchView={handleQuizExitSwitch}
            onComplete={handleQuizExitComplete}
            onCancel={handleQuizExitComplete}
          />
        )}

        {/* Dynamic Page Views */}
        {/* [MOBILE] max-sm:pb-24: chừa chỗ để FAB không che nội dung cuối trang */}
        <main id="app-main-scroll" ref={mainScrollRef} className="flex-1 min-h-0 stable-scroll-y max-sm:pb-24">
          {quizSession && quizSession.isViewSwitched ? (
            <div
              className={`min-h-full transition-all duration-350 ease-in ${
                quizSession.phase === 'exiting'
                  ? 'scale-[0.93] opacity-75 pointer-events-none select-none'
                  : 'opacity-100'
              }`}
            >
              <QuizStage
                sourceWords={
                  quizSession.sourceWords.length > 0
                    ? quizSession.sourceWords
                    : Array.isArray(quizSession.sourceWordIds) && quizSession.sourceWordIds.length > 0 && vocabList.length > 0
                    ? vocabList.filter((v) =>
                        quizSession.sourceWordIds.includes(String(v.id ?? v.word))
                      )
                    : vocabList
                }
                allVocabs={vocabList.length > 0 ? vocabList : quizSession.sourceWords}
                title={quizSession.title}
                restoredSession={quizSession.restoredSession}
                isExiting={quizSession.phase === 'exiting'}
                exitRequestToken={quizExitRequestToken}
                onExit={handleExitQuiz}
                onInspectVocab={(vocabItem) => {
                  setDetailSourceWord(null);
                  setSelectedDetailVocab(vocabItem);
                }}
              />
            </div>
          ) : flashcardSession && (flashcardSession.phase === 'active' || flashcardSession.phase === 'exiting') ? (
            <FlashcardStage
              words={
                flashcardSession.words.length > 0
                  ? flashcardSession.words
                  : Array.isArray(flashcardSession.wordIds) &&
                    flashcardSession.wordIds.length > 0 &&
                    vocabList.length > 0
                  ? vocabList.filter((v) =>
                      flashcardSession.wordIds.includes(getFlashcardVocabKey(v))
                    )
                  : vocabList
              }
              allVocabs={vocabList.length > 0 ? vocabList : flashcardSession.words}
              title={flashcardSession.title}
              restoredSession={flashcardSession.restoredSession}
              onPronounce={handlePronounce}
              onExit={handleExitFlashcard}
              isExiting={flashcardSession.phase === 'exiting'}
            />
          ) : (
            <div
              className={`transition-all duration-350 ease-out ${
                flashcardSession?.phase === 'gathering'
                  ? 'opacity-0 scale-[0.96] blur-[3px] pointer-events-none select-none'
                  : quizSession?.phase === 'portal'
                  ? 'scale-[0.98] pointer-events-none select-none'
                  : 'opacity-100 scale-100 blur-0'
              }`}
            >
          {currentView === 'profile' && (
            <ProfilePage
              currentUser={currentUser}
              onUpdateUser={setCurrentUser}
              vocabList={vocabList || []}
              readingLists={readingLists || []}
              categories={categories || []}
              wordFamilies={wordFamilies || []}
              onNavigateVocab={() => {
                setCurrentView('master');
                setSelectedReadingListId(null);
                setSelectedCategory(null);
              }}
              onOpenAddModal={handleOpenAddModal}
            />
          )}

          {currentView === 'master' && (
            <MasterListPage
              vocabList={vocabList}
              onOpenAddModal={handleOpenAddModal}
              onEditVocab={handleEditVocab}
              onDeleteVocab={handleDeleteVocab}
              onPronounce={handlePronounce}
              onSelectRelatedWord={handleSelectRelatedWord}
              onOpenRelatedGroup={handleOpenRelatedGroup}
              onSelectReadingList={handleSelectReadingList}
              onMergeCollocation={handleMergeCollocationIntoVocab}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              selectedPos={selectedPos}
              setSelectedPos={setSelectedPos}
              selectedCategory={selectedCategory}
              lastMutation={lastMutation}
              sortBy={sortBy}
              setSortBy={setSortBy}
              onStartQuiz={handleStartQuiz}
            />
          )}

          {currentView === 'reading-list' && (
            activeReadingList ? (
              <ReadingListView
                readingList={activeReadingList}
                vocabList={vocabList}
                existingLists={readingLists}
                noteFolders={noteFolders}
                onOpenAddModal={handleOpenAddModal}
                onOpenRedeemShareCode={handleOpenRedeemShareCode} // [READING]
                onEditVocab={handleEditVocab}
                onPronounce={handlePronounce}
                onDeleteVocab={handleDeleteVocab}
                onDeleteReadingList={handleDeleteReadingList}
                onUpdateReadingList={handleUpdateReadingList}
                onPatchReadingListLocal={handlePatchReadingListLocal}
                onPassageQuestionsSaved={handlePassageQuestionsSaved} // [READING]
                initialPassageId={focusPassageId} // [READING]
                onActivePassageChange={setFocusPassageId} // [READING]
                onEditReadingList={handleEditReadingList}
                showNotification={showNotification}
                onSelectRelatedWord={handleSelectRelatedWord}
                onOpenRelatedGroup={handleOpenRelatedGroup}
                onMergeCollocation={handleMergeCollocationIntoVocab}
                onBackToListVocabulary={() => {
                  setCurrentView('list-vocabulary');
                  setSelectedReadingListId(null);
                  setFocusPassageId(null);
                  setSelectedCategory(null);
                }}
                onBackToReadingLists={() => {
                  setCurrentView('reading-lists');
                  setSelectedReadingListId(null);
                  setFocusPassageId(null);
                  setSelectedCategory(null);
                }}
                onMovePassageToList={handleMovePassageToList}
                onDetachPassageToStandalone={handleDetachPassageToStandalone}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                selectedPos={selectedPos}
                setSelectedPos={setSelectedPos}
                sortBy={sortBy}
                setSortBy={setSortBy}
                onStartFlashcard={handleStartFlashcard}
                onStartQuiz={handleStartQuiz}
              />
            ) : loading ? (
              <div className="p-16 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                <span className="material-symbols-outlined text-4xl text-crimson-primary animate-spin">progress_activity</span>
                <p className="font-bold text-base text-text-high-contrast">Đang tải danh sách bài đọc...</p>
                <p className="text-xs text-text-muted">Hệ thống đang đồng bộ dữ liệu từ máy chủ...</p>
              </div>
            ) : (
              <div className="p-12 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                <span className="material-symbols-outlined text-4xl text-text-disabled">menu_book</span>
                <p className="font-bold text-base text-text-high-contrast">Chưa chọn danh sách bài đọc</p>
                <p className="text-xs text-text-muted">
                  Vui lòng chọn một danh sách bài đọc từ menu bên trái hoặc tạo một danh sách bài đọc mới.
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleOpenAddReadingListModal}
                    className="px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs"
                  >
                    + Tạo danh sách mới
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentView('list-vocabulary');
                      setSelectedReadingListId(null);
                      setSelectedCategory(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-red-50 text-crimson-primary text-xs font-bold hover:bg-red-100"
                  >
                    Xem List Vocabulary
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('master')}
                    className="px-4 py-2 rounded-lg bg-slate-100 text-text-body text-xs font-semibold hover:bg-slate-200"
                  >
                    Quay lại Tất cả từ vựng
                  </button>
                </div>
              </div>
            )
          )}

          {currentView === 'category' && (
            activeCategory ? (
              <CategoryView
                category={activeCategory}
                vocabList={vocabList}
                onOpenAddModal={handleOpenAddModal}
                onPronounce={handlePronounce}
                onEditVocab={handleEditVocab}
                onDeleteVocab={handleDeleteVocab}
                onSelectRelatedWord={handleSelectRelatedWord}
                onOpenRelatedGroup={handleOpenRelatedGroup}
                onSelectReadingList={handleSelectReadingList}
                onMergeCollocation={handleMergeCollocationIntoVocab}
                onEditCategory={handleEditCategory}
                onDeleteCategory={handleDeleteCategory}
                onBackToTopicVocabulary={() => {
                  setCurrentView('topic-vocabulary');
                  setSelectedCategory(null);
                  setSelectedReadingListId(null);
                }}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                selectedPos={selectedPos}
                setSelectedPos={setSelectedPos}
                sortBy={sortBy}
                setSortBy={setSortBy}
                onStartFlashcard={handleStartFlashcard}
                onStartQuiz={handleStartQuiz}
              />
            ) : loading ? (
              <div className="p-16 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                <span className="material-symbols-outlined text-4xl text-crimson-primary animate-spin">progress_activity</span>
                <p className="font-bold text-base text-text-high-contrast">Đang tải chủ đề...</p>
                <p className="text-xs text-text-muted">Hệ thống đang đồng bộ dữ liệu từ máy chủ...</p>
              </div>
            ) : (
              <div className="p-12 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                <span className="material-symbols-outlined text-4xl text-text-disabled">category</span>
                <p className="font-bold text-base text-text-high-contrast">Chưa chọn chủ đề từ vựng</p>
                <p className="text-xs text-text-muted">
                  Vui lòng chọn một chủ đề từ menu bên trái hoặc tạo một chủ đề mới.
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleOpenAddCategoryModal}
                    className="px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs"
                  >
                    + Tạo chủ đề mới
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentView('topic-vocabulary');
                      setSelectedReadingListId(null);
                      setSelectedCategory(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-red-50 text-crimson-primary text-xs font-bold hover:bg-red-100"
                  >
                    Xem Topic Vocabulary
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('master')}
                    className="px-4 py-2 rounded-lg bg-slate-100 text-text-body text-xs font-semibold hover:bg-slate-200"
                  >
                    Quay lại Tất cả từ vựng
                  </button>
                </div>
              </div>
            )
          )}

          {currentView === 'topic-vocabulary' && (
            <div /* [MOBILE] max-sm:px-4: lề ngang 16px trên điện thoại */ className="max-sm:px-4 px-6 lg:px-8 pt-5 pb-8 max-w-[1600px] mx-auto w-full">
              <TopicVocabularyPage
                categories={categories}
                vocabList={vocabList}
                onSelectCategory={(catName) => {
                  setSelectedCategory(catName);
                  setSelectedReadingListId(null);
                  setCurrentView('category');
                }}
                onOpenAddCategoryModal={handleOpenAddCategoryModal}
                onOpenAddModal={handleOpenAddModal}
                onEditCategory={handleEditCategory}
                onDeleteCategory={handleDeleteCategory}
              />
            </div>
          )}

          {currentView === 'word-families' && (
            <WordFamiliesPage
              vocabList={vocabList}
              wordFamilies={wordFamilies}
              onPronounce={handlePronounce}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onSelectVocab={(vocabItem) => {
                setDetailSourceWord(null);
                setSelectedDetailVocab(vocabItem);
              }}
              onEditVocab={handleEditVocab}
              onGroupWordFamily={handleGroupWordFamily}
              onUpdateWordFamily={handleUpdateWordFamily}
              onDeleteWordFamily={handleDeleteWordFamily}
              onStartFlashcard={handleStartFlashcard}
            />
          )}

          {currentView === 'phrasal-verbs' && (
            <PhrasalVerbsPage
              vocabList={vocabList}
              onOpenAddModal={() => handleOpenAddModal()}
              onSelectVocab={(vocabItem) => {
                setDetailSourceWord(null);
                setSelectedDetailVocab(vocabItem);
              }}
              onStartFlashcard={handleStartFlashcard}
              onStartQuiz={handleStartQuiz}
            />
          )}

          {currentView === 'reading-lists' && (
            <ReadingListsOverviewPage
              readingLists={readingLists}
              noteFolders={noteFolders}
              onSelectReadingList={(listId) => {
                setSelectedReadingListId(listId);
                setFocusPassageId(null);
                setSelectedCategory(null);
                setCurrentView('reading-list');
              }}
              onOpenPassage={(listId, passageId) => {
                setSelectedReadingListId(listId);
                setFocusPassageId(passageId || null);
                setSelectedCategory(null);
                setCurrentView('reading-list');
              }}
              onNavigateToListVocabulary={() => {
                setCurrentView('list-vocabulary');
                setSelectedReadingListId(null);
                setSelectedCategory(null);
              }}
              onDeleteReadingTopic={handleDeleteReadingTopic}
              onCreateStandalonePassage={handleCreateStandalonePassage}
              onOpenRedeemShareCode={handleOpenRedeemShareCode}
            />
          )}

          {currentView === 'list-vocabulary' && (
            <div className="px-4 sm:px-6 pt-5 pb-8 w-full">
              <ListVocabularyPage
                readingLists={vocabReadingLists}
                noteFolders={noteFolders}
                vocabList={vocabList}
                onSelectList={(listId) => {
                  setSelectedReadingListId(listId);
                  setSelectedCategory(null);
                  setCurrentView('reading-list');
                }}
                onOpenAddReadingListModal={handleOpenAddReadingListModal}
                onOpenRedeemShareCode={() => setIsRedeemModalOpen(true)} // [READING]
                onOpenAddFolderModal={handleOpenAddFolderModal}
                onOpenAddModal={handleOpenAddModal}
                onEditReadingList={handleEditReadingList}
                onDeleteReadingList={handleDeleteReadingList}
                onEditFolder={handleEditFolder}
                onDeleteFolder={handleDeleteFolder}
                onReorderReadingLists={handleReorderReadingLists}
                onMoveReadingListToFolder={handleMoveReadingListToFolder}
                showNotification={showNotification}
                onOpenFolder={handleOpenFolder}
              />
            </div>
          )}

          {currentView === 'folder' && (
            <div className="px-4 sm:px-6 pt-5 pb-8 w-full">
              {noteFolders.some((f) => String(f.id) === String(selectedFolderId)) ? (
                <ListVocabularyPage
                  key={`folder-${selectedFolderId}`}
                  focusedFolderId={selectedFolderId}
                  readingLists={vocabReadingLists}
                  noteFolders={noteFolders}
                  vocabList={vocabList}
                  onSelectList={(listId) => {
                    setSelectedReadingListId(listId);
                    setSelectedCategory(null);
                    setCurrentView('reading-list');
                  }}
                  onOpenAddReadingListModal={handleOpenAddReadingListModal}
                  onOpenRedeemShareCode={() => setIsRedeemModalOpen(true)} // [READING]
                  onOpenAddFolderModal={handleOpenAddFolderModal}
                  onOpenAddModal={handleOpenAddModal}
                  onEditReadingList={handleEditReadingList}
                  onDeleteReadingList={handleDeleteReadingList}
                  onEditFolder={handleEditFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onReorderReadingLists={handleReorderReadingLists}
                  onMoveReadingListToFolder={handleMoveReadingListToFolder}
                  showNotification={showNotification}
                />
              ) : loading ? (
                <div className="p-16 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                  <span className="material-symbols-outlined text-4xl text-crimson-primary animate-spin">progress_activity</span>
                  <p className="font-bold text-base text-text-high-contrast">Đang tải thư mục...</p>
                </div>
              ) : (
                <div className="p-12 max-w-lg mx-auto text-center flex flex-col items-center justify-center gap-3">
                  <span className="material-symbols-outlined text-4xl text-text-disabled">folder_off</span>
                  <p className="font-bold text-base text-text-high-contrast">Không tìm thấy thư mục</p>
                  <p className="text-xs text-text-muted">Thư mục có thể đã bị xóa hoặc đường dẫn không đúng.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentView('list-vocabulary');
                      setSelectedFolderId(null);
                    }}
                    className="mt-2 px-4 py-2 rounded-lg bg-crimson-primary text-white text-xs font-bold hover:bg-crimson-dark shadow-xs"
                  >
                    Về List Vocabulary
                  </button>
                </div>
              )}
            </div>
          )}
            </div>
          )}
        </main>
      </div>

      {/* Modal Thêm Từ Vựng Mới (Google Stitch Form đa tầng) */}
      <AddVocabModal
        isOpen={isAddModalOpen}
        initialVocab={editingVocab}
        prefillWord={prefillAddData.word}
        prefillContext={prefillAddData.context}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingVocab(null);
          setPrefillAddData({ word: '', context: null });
        }}
        onSave={handleSaveVocab}
        readingLists={vocabReadingLists}
        categories={categories}
        vocabList={vocabList}
        wordFamilies={wordFamilies}
        defaultCategory={currentView === 'category' ? selectedCategory : null}
        defaultReadingList={currentView === 'reading-list' ? selectedReadingListId : null}
        defaultPos={currentView === 'phrasal-verbs' ? 'phrasal_verb' : null}
        onOpenAddReadingListModal={handleOpenAddReadingListModal}
        onOpenAddCategoryModal={handleOpenAddCategoryModal}
        onPreviewVocab={setPeekVocab}
        onMergeCollocation={handleMergeCollocationIntoVocab}
        onEditLinkedVocab={(linkedVocab) => {
          setEditingVocab(linkedVocab);
          setIsAddModalOpen(true);
        }}
        onViewExistingVocab={(vocab) => {
          setIsAddModalOpen(false);
          setEditingVocab(null);
          setSelectedDetailVocab(vocab);
        }}
        onLinkExisting={async (vocab, { listIds = [], categoryIds = [] }) => {
          try {
            await Promise.all([
              ...listIds.map((listId) => vocabApi.linkToList(vocab.id, listId)),
              ...categoryIds.map((categoryId) => vocabApi.linkToCategory(vocab.id, categoryId)),
            ]);
            // Cập nhật cục bộ ngay trong RAM thay vì gọi lại toàn bộ 5 API
            const addedCatNames = categoryIds
              .map((cid) => categories.find((c) => String(c.id) === String(cid))?.name)
              .filter(Boolean);
            setVocabList((prev) =>
              prev.map((v) => {
                if (String(v.id) !== String(vocab.id)) return v;
                const existingListIds = getVocabNoteListIds(v);
                const mergedListIds = Array.from(new Set([...existingListIds, ...listIds.map(String)]));
                const mergedCats = Array.from(new Set([...(v.categories || []), ...addedCatNames]));
                return {
                  ...v,
                  noteListIds: mergedListIds,
                  readingListId: v.readingListId || mergedListIds[0] || null,
                  categories: mergedCats,
                };
              })
            );
            setIsAddModalOpen(false);
            setEditingVocab(null);
            const parts = [];
            if (listIds.length > 0) parts.push(`${listIds.length} danh sách`);
            if (categoryIds.length > 0) {
              parts.push(categoryIds.length === 1 && addedCatNames[0] ? `topic ${addedCatNames[0]}` : `${categoryIds.length} topic`);
            }
            showToast(`Đã gắn "${vocab.word}" vào ${parts.join(' và ')}.`);
            refreshLightweightCounts({
              categories: categoryIds.length > 0,
              folders: listIds.length > 0,
            });
          } catch (err) {
            showNotification({
              title: 'Không gắn được thẻ có sẵn',
              message: err?.message || 'Vui lòng thử lại.',
              type: 'danger',
              isAlertOnly: true,
            });
          }
        }}
      />

      {/* Modal Chi Tiết Thẻ Từ Vựng Liên Quan Riêng Lẻ (mở khi click vào từng từ riêng lẻ) */}
      <VocabDetailModal
        isOpen={Boolean(selectedDetailVocab)}
        vocab={selectedDetailVocab}
        vocabList={vocabList}
        sourceWord={detailSourceWord}
        onClose={() => {
          setSelectedDetailVocab(null);
          setDetailSourceWord(null);
        }}
        onPronounce={handlePronounce}
        onEdit={(vocabToEdit) => {
          handleEditVocab(vocabToEdit);
        }}
        onDelete={handleDeleteVocab}
        onSelectRelatedWord={handleSelectRelatedWord}
        onOpenRelatedGroup={handleOpenRelatedGroup}
        onSelectReadingList={handleSelectReadingList}
        onMergeCollocation={handleMergeCollocationIntoVocab}
        onScrollToCard={handleScrollToCard}
      />

      {/* Thẻ xem nhanh nằm trên form chỉnh sửa (chỉ xem, không sửa/xóa) */}
      <VocabDetailModal
        stacked
        isOpen={Boolean(peekVocab)}
        vocab={peekVocab}
        vocabList={vocabList}
        onClose={() => setPeekVocab(null)}
        onPronounce={handlePronounce}
        onSelectRelatedWord={(wordStr) => {
          const found = (vocabList || []).find(
            (v) => (v.word || '').trim().toLowerCase() === (wordStr || '').trim().toLowerCase()
          );
          if (found) setPeekVocab(found);
        }}
      />

      {/* Hộp Thoại Cuộn Toàn Bộ Nhóm Từ Liên Quan (mở khi click vào nút Nét nghĩa tương đương / Đồng nghĩa) */}
      <RelatedVocabGroupModal
        isOpen={Boolean(relatedGroupModalData)}
        data={relatedGroupModalData}
        vocabList={vocabList}
        onClose={() => setRelatedGroupModalData(null)}
        onPronounce={handlePronounce}
        onEdit={(vocabToEdit) => {
          handleEditVocab(vocabToEdit);
        }}
        onDelete={handleDeleteVocab}
        onSelectRelatedWord={handleSelectRelatedWord}
        onOpenRelatedGroup={handleOpenRelatedGroup}
        onSelectReadingList={handleSelectReadingList}
        onMergeCollocation={handleMergeCollocationIntoVocab}
        onScrollToCard={handleScrollToCard}
        onCreateVocab={(newWord) => {
          setEditingVocab({ word: newWord });
          setIsAddModalOpen(true);
        }}
      />

      {/* [READING] Modal nhập mã bài đọc được chia sẻ */}
      {isRedeemModalOpen && (
        <RedeemShareCodeModal
          existingLists={vocabReadingLists}
          noteFolders={noteFolders}
          defaultTargetListId={redeemDefaultListId}
          onClose={() => {
            setIsRedeemModalOpen(false);
            setRedeemDefaultListId(null);
          }}
          onRedeemed={handleShareCodeRedeemed}
          onCreateFolder={handleSaveNoteFolder}
          onEnsureStandaloneVault={handleEnsureStandaloneVault}
        />
      )}

      {/* Modal Thêm / Chỉnh Sửa Danh Sách Bài Đọc (Cấp 3) */}
      <AddReadingListModal
        isOpen={isAddReadingListModalOpen}
        initialData={editingReadingList}
        onClose={() => {
          setIsAddReadingListModalOpen(false);
          setEditingReadingList(null);
          setDefaultFolderForNewList(null);
        }}
        onSave={handleSaveReadingList}
        existingLists={vocabReadingLists}
        existingFolders={noteFolders}
        defaultFolderId={defaultFolderForNewList}
        onOpenCreateFolder={() => {
          setIsNoteFolderModalOpen(true);
        }}
      />

      {/* Modal Thêm / Chỉnh Sửa Thư Mục / Bộ Đề (Cấp 2) */}
      <AddNoteFolderModal
        isOpen={isNoteFolderModalOpen}
        initialData={editingNoteFolder}
        onClose={() => {
          setIsNoteFolderModalOpen(false);
          setEditingNoteFolder(null);
        }}
        onSave={handleSaveNoteFolder}
        existingFolders={noteFolders}
      />

      {/* Modal Thêm / Chỉnh Sửa Danh Mục (Categories) */}
      <CategoryModal
        isOpen={isCategoryModalOpen}
        initialCategory={editingCategory}
        onClose={() => {
          setIsCategoryModalOpen(false);
          setEditingCategory(null);
        }}
        onSave={handleSaveCategory}
        existingCategories={categories}
      />

      {/* Modal Thông Báo / Xác Nhận Chung (Popup Center) */}
      <NotificationModal
        isOpen={notification.isOpen}
        onClose={closeNotification}
        onConfirm={notification.onConfirm}
        title={notification.title}
        message={notification.message}
        type={notification.type}
        confirmText={notification.confirmText}
        cancelText={notification.cancelText}
        isAlertOnly={notification.isAlertOnly}
      />

      {/* Hộp thoại xóa thư mục / danh sách có lựa chọn */}
      {deleteDialog && (
        <DeleteOptionsModal
          key={deleteDialog.key}
          isOpen
          title={deleteDialog.title}
          summary={deleteDialog.summary}
          options={deleteDialog.options}
          defaultValue={deleteDialog.defaultValue}
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={() => !isDeleting && setDeleteDialog(null)}
        />
      )}

      {/* Toast Notification (Góc trên cùng bên phải) */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
  };

  return (
    <>
      {renderPage()}
      {loginLaunch && (
        <LoginLaunchOverlay
          user={loginLaunch.user}
          mode={loginLaunch.mode}
          email={loginLaunch.email}
          startRect={loginLaunch.startRect}
          onSwitchView={handleLoginLaunchSwitch}
          onComplete={handleLoginLaunchComplete}
        />
      )}
      {workspaceTransition && (
        <EnterWorkspaceOverlay2D
          origin={workspaceTransition.origin}
          onSwitchView={handleWorkspaceTransitionSwitch}
          onComplete={handleWorkspaceTransitionComplete}
        />
      )}
    </>
  );
}
