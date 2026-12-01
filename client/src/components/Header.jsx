import { useState, useRef, useEffect } from 'react';

export default function Header({
  searchTerm,
  setSearchTerm,
  selectedPos,
  setSelectedPos,
  onOpenAddModal,
  currentView,
  currentUser = null,
  onOpenAuthModal,
  onLogout,
  onNavigateProfile,
  isSidebarCollapsed = false,
  onToggleSidebar,
  currentFolderName = null,
  onNavigateListVocabulary,
  onNavigateFolder = null,
  currentListTitle = null,
  isFlashcardMode = false,
  flashcardTitle = null,
  onExitFlashcard = null,
}) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getUserInitial = () => {
    if (!currentUser || !currentUser.fullName) return 'U';
    const parts = currentUser.fullName.trim().split(' ');
    return parts[parts.length - 1].charAt(0).toUpperCase();
  };

  return (
    <header className="relative shrink-0 w-full h-16 bg-card-white/90 backdrop-blur-xl border-b border-slate-line/80 z-40 flex items-center justify-between px-4 sm:px-6 gap-3 sm:gap-4 transition-all duration-300 ease-in-out">
      {/* Left side: Hamburger Toggle & Clean Section Breadcrumb / App Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 text-xs min-w-0">
        {/* Nút 3 gạch ngang: CHỈ xuất hiện trên header khi thanh nav bên trái ĐANG THU NHỎ */}
        {isSidebarCollapsed && onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Mở rộng thanh điều hướng (Ctrl+B)"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-text-high-contrast hover:text-crimson-primary hover:bg-surface-crimson-subtle border border-slate-200/80 bg-white shadow-2xs transition-all cursor-pointer active:scale-95 shrink-0 animate-in fade-in zoom-in-95 duration-200 group"
            aria-label="Mở rộng thanh điều hướng"
          >
            {/* Icon xoay 180 độ theo chiều ngang (scaleX(-1)) hướng mũi tên sang phải để mở sidebar */}
            <span
              className="material-symbols-outlined text-[22px] transition-transform duration-300 inline-block group-hover:scale-105"
              style={{ transform: 'scaleX(-1)' }}
            >
              menu_open
            </span>
          </button>
        )}

        {/* Khi Sidebar bị thu nhỏ: Hiển thị thêm Logo LexiconVocab nhỏ gọn cạnh nút 3 gạch */}
        {isSidebarCollapsed && (
          <div 
            className="hidden sm:flex items-center gap-2 cursor-pointer pr-2.5 border-r border-slate-200/80 shrink-0 animate-in fade-in duration-200"
            onClick={onToggleSidebar}
            title="Mở thanh điều hướng"
          >
            <div className="w-7 h-7 rounded-lg bg-crimson-primary flex items-center justify-center text-white shadow-2xs">
              <span className="material-symbols-outlined text-[16px]">menu_book</span>
            </div>
            <span className="font-headline font-bold text-sm text-text-high-contrast tracking-tight">
              LexiconVocab
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 min-w-0 truncate">
          <span className="font-bold text-text-high-contrast flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full bg-crimson-primary animate-pulse" />
            <span className={isSidebarCollapsed ? 'inline' : 'hidden md:inline'}>LexiconVocab LMS</span>
          </span>
          <span className="material-symbols-outlined text-[14px] text-text-disabled shrink-0">chevron_right</span>
          {currentView === 'folder' || currentView === 'reading-list' ? (
            <span className="flex items-center gap-1.5 min-w-0 font-semibold">
              <button
                type="button"
                onClick={onNavigateListVocabulary}
                className="shrink-0 text-text-muted hover:text-crimson-primary hover:underline underline-offset-4 decoration-2 transition-colors cursor-pointer"
                title="Về trang List Vocabulary"
              >
                List Vocabulary
              </button>
              <span className="text-text-disabled shrink-0">/</span>
              {currentView === 'reading-list' && currentFolderName && onNavigateFolder ? (
                <button
                  type="button"
                  onClick={onNavigateFolder}
                  className="text-crimson-primary truncate hover:underline underline-offset-4 decoration-2 cursor-pointer"
                  title={`Về thư mục ${currentFolderName}`}
                >
                  {currentFolderName}
                </button>
              ) : (
                <span
                  className="text-crimson-primary truncate"
                  title={currentFolderName || currentListTitle || ''}
                >
                  {currentFolderName ||
                    (currentView === 'reading-list' ? currentListTitle || 'Danh sách từ vựng' : 'Thư mục')}
                </span>
              )}
            </span>
          ) : (
          <span className="text-crimson-primary font-semibold truncate">
            {currentView === 'profile'
              ? 'Hồ sơ người dùng & Sơ đồ năng lực'
              : currentView === 'word-families'
              ? 'Word Families (Gia đình từ)'
              : currentView === 'list-vocabulary'
              ? 'List Vocabulary (Danh sách từ vựng)'
              : currentView === 'reading-list'
              ? 'Reading List'
              : currentView === 'topic-vocabulary'
              ? 'Topic Vocabulary'
              : currentView === 'category'
              ? 'Topic Vocabulary'
              : 'Kho từ vựng trung tâm'}
          </span>
          )}
        </div>
      </div>

      {/* Right Controls & User Profile */}
      <div className="flex items-center gap-2">
        {isFlashcardMode && onExitFlashcard && (
          <button
            type="button"
            onClick={onExitFlashcard}
            title="Thoát chế độ Flashcard (ESC)"
            aria-label="Thoát chế độ Flashcard"
            className="h-9 pl-3 pr-2.5 rounded-xl bg-surface-crimson-subtle hover:bg-crimson-primary text-crimson-primary hover:text-white border border-border-crimson-tint hover:border-crimson-primary text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer active:scale-95 group/exit"
          >
            <span className="hidden sm:inline">Thoát Flashcard</span>
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-white/80 group-hover/exit:bg-white/20 text-[10px] font-mono text-crimson-primary group-hover/exit:text-white border border-border-crimson-tint/80 group-hover/exit:border-white/30 transition-colors">
              ESC
            </kbd>
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAddModal}
          className="lg:hidden flex items-center gap-1 px-3 py-1.5 rounded-lg bg-crimson-primary text-white text-xs font-semibold"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          <span>Thêm từ</span>
        </button>

        <button
          type="button"
          title="Thông báo"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-crimson-primary hover:bg-surface-crimson-subtle transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">notifications</span>
        </button>

        <button
          type="button"
          title="Cài đặt hệ thống"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-crimson-primary hover:bg-surface-crimson-subtle transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">settings</span>
        </button>

        <div className="h-5 w-px bg-slate-line mx-1"></div>

        {/* User Profile / Auth Action */}
        {currentUser ? (
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 pl-1 py-1 pr-2 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer group"
              title="Thông tin tài khoản"
            >
              <div className="w-8 h-8 rounded-full bg-crimson-primary text-white flex items-center justify-center shadow-xs font-bold text-xs ring-2 ring-transparent group-hover:ring-crimson-primary/20 transition-all">
                {getUserInitial()}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-text-high-contrast max-w-[120px] truncate leading-tight">
                  {currentUser.fullName}
                </span>
                <span className="text-[10px] text-text-muted max-w-[120px] truncate leading-tight">
                  {currentUser.email}
                </span>
              </div>
              <span className="material-symbols-outlined text-text-muted text-[16px]">
                {isDropdownOpen ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {/* Profile Dropdown Menu */}
            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-[0_12px_32px_rgba(15,23,42,0.15)] border border-slate-200/90 py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-2 py-1 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      if (onNavigateProfile) { onNavigateProfile(); } else { window.scrollTo({ top: 0, behavior: 'smooth' }); }
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-crimson-primary">account_circle</span>
                    <span>Thông tin cá nhân</span>
                  </button>
                </div>

                {/* Logout Action */}
                <div className="px-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">logout</span>
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAuthModal && onOpenAuthModal('login')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white text-xs font-bold shadow-[0_2px_8px_rgba(227,30,36,0.25)] hover:shadow-[0_4px_12px_rgba(227,30,36,0.35)] transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              <span>Đăng nhập</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
