import astronautImg from '@/assets/Chibi_PhiHanhGia_LoginRegister.png';

export default function AuthBanner({
  title = 'LexiconVocab LMS',
  description = (
    <>
      Tham gia chương trình học từ vựng tư duy để học hỏi từ các chuyên gia,
      <br />
      rèn luyện kỹ năng thực tế và chuẩn bị vững vàng cho tương lai.
    </>
  ),
  showLogo = false,
  className = '',
  style = {},
  onNavigateHome,
}) {
  const handleGoHome = (e) => {
    if (e) e.preventDefault();
    if (onNavigateHome) {
      onNavigateHome();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  return (
    <div
      style={style}
      className={`relative w-full h-full min-h-[520px] bg-gradient-to-b from-[#E31E24] to-[#B91C1C] p-8 lg:p-12 xl:p-14 flex flex-col justify-between overflow-hidden text-white select-none ${className}`}
    >
      {/* Background Decorative Soft Light & 2D Starfield Glints */}
      <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white/10 blur-2xl pointer-events-none" />
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        viewBox="0 0 600 800"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="92" cy="142" r="2.2" fill="#FFFFFF" className="animate-star-twinkle" />
        <circle cx="515" cy="188" r="2.8" fill="#FDE68A" className="animate-star-twinkle" style={{ animationDelay: '0.8s' }} />
        <circle cx="144" cy="340" r="1.8" fill="#FECACA" className="animate-star-twinkle" style={{ animationDelay: '1.4s' }} />
        <circle cx="486" cy="435" r="2.2" fill="#FFFFFF" className="animate-star-twinkle" style={{ animationDelay: '0.4s' }} />
        <circle cx="98" cy="610" r="2.5" fill="#FDE68A" className="animate-star-twinkle" style={{ animationDelay: '1.9s' }} />
        <circle cx="525" cy="645" r="1.9" fill="#FFFFFF" className="animate-star-twinkle" style={{ animationDelay: '1.1s' }} />
        <path
          d="M470 262 L473 271 L482 274 L473 277 L470 286 L467 277 L458 274 L467 271 Z"
          fill="#FFFFFF"
          opacity="0.75"
          className="animate-star-twinkle"
          style={{ animationDelay: '0.5s' }}
        />
        <path
          d="M116 490 L118.5 497 L125.5 499.5 L118.5 502 L116 509 L113.5 502 L106.5 499.5 L113.5 497 Z"
          fill="#FDE68A"
          opacity="0.8"
          className="animate-star-twinkle"
          style={{ animationDelay: '1.6s' }}
        />
      </svg>

      {/* Top Banner Text */}
      <div className="relative z-10 max-w-2xl mx-auto text-center pt-2 px-2">
        {showLogo && (
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-white text-crimson-primary flex items-center justify-center shadow-[0_10px_25px_rgba(0,0,0,0.2)] transition-transform hover:scale-105">
              <span className="material-symbols-outlined text-[32px] sm:text-[34px]">menu_book</span>
            </div>
          </div>
        )}
        <h2 className="text-2xl sm:text-3xl lg:text-[34px] xl:text-4xl font-extrabold tracking-tight drop-shadow-sm font-sans leading-tight">
          {title}
        </h2>
        <p className="mt-3.5 text-xs sm:text-sm text-white/90 leading-relaxed font-normal max-w-[620px] mx-auto">
          {description}
        </p>
      </div>

      {/* Center 3D Mascot Character - Bấm vào để quay về trang chủ */}
      <div className="relative z-10 my-auto flex items-center justify-center py-6">
        {/* Soft Ambient Glow under mascot */}
        <div className="absolute w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-full bg-white/20 blur-3xl scale-95 pointer-events-none" />
        
        {/* Mascot Link to Home */}
        <a
          href="/"
          onClick={handleGoHome}
          title="Bấm vào phi hành gia để quay về trang chủ LexiconVocab"
          className="group relative z-10 flex flex-col items-center cursor-pointer transition-transform duration-300 ease-out hover:scale-105 active:scale-95 will-change-transform select-none"
        >
          <img
            src={astronautImg}
            data-auth-astronaut="true"
            alt="LexiconVocab Mascot 3D - Bấm để quay về trang chủ"
            className="w-52 sm:w-64 lg:w-80 xl:w-[340px] max-h-[380px] lg:max-h-[440px] xl:max-h-[480px] object-contain animate-astronaut-float"
            style={{
              filter: 'drop-shadow(0px 16px 20px rgba(0, 0, 0, 0.42))',
              WebkitBackfaceVisibility: 'hidden',
              backfaceVisibility: 'hidden',
            }}
          />
          {/* Floating Pill Badge on Hover */}
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 backdrop-blur-md border border-white/40 text-white text-xs font-bold opacity-0 group-hover:opacity-100 transition-all duration-200 transform translate-y-1 group-hover:translate-y-0 shadow-md">
            <span className="material-symbols-outlined text-[15px]">home</span>
            <span>Về trang chủ</span>
          </div>
        </a>
      </div>
    </div>
  );
}
