import { useId } from 'react';
import astronautImg from '@/assets/Chibi_PhiHanhGia_LoginRegister.png';
import brandLogo from '@/assets/Avatar.png';

const INK = '#261512';

/**
 * Hành tinh có vành đai 3D tách lớp (nửa sau nằm sau cầu, nửa trước vắt qua mặt cầu)
 * Vẽ đồng bộ nét mực đậm + tô cel-shaded cùng phong cách với linh vật Chibi Phi hành gia.
 */
function RingedChibiPlanet({
  idPrefix,
  baseColor,
  highlightColor,
  shadowColor,
  bandDark,
  bandLight,
  ringOuterColor,
  ringInnerColor,
  wobbleClass = 'animate-planet-ring-wobble',
  className = '',
  style = {},
}) {
  const clipId = `${idPrefix}-sphere-clip`;
  const pivot = { transformOrigin: '70px 50px' };

  return (
    <svg
      viewBox="0 0 140 100"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{
        filter: 'drop-shadow(0px 9px 14px rgba(92, 10, 14, 0.34))',
        ...style,
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="70" cy="50" r="24" />
        </clipPath>
      </defs>

      {/* Nửa sau vành đai (nằm sau thân hành tinh) */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 12 50 A 58 16 0 0 1 128 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
          fill={ringOuterColor}
        />
        <path
          d="M 22 50 A 48 12.8 0 0 1 118 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
          fill={ringInnerColor}
        />
        <path
          d="M 12 50 A 58 16 0 0 1 128 50"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 34 50 A 36 9.5 0 0 1 106 50"
          stroke={INK}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>

      {/* Thân hành tinh cel-shaded có sọc vĩ độ + bóng lưỡi liềm */}
      <circle cx="70" cy="50" r="24" fill={baseColor} />
      <g clipPath={`url(#${clipId})`}>
        {/* Dải sọc cong đặc trưng phong cách chibi */}
        <path
          d="M 40 42 Q 70 35 100 42 L 100 48 Q 70 41 40 48 Z"
          fill={bandLight}
          opacity="0.78"
        />
        <path
          d="M 40 53 Q 70 47 100 54 L 100 60 Q 70 53 40 60 Z"
          fill={bandDark}
          opacity="0.55"
        />
        {/* Vệt sáng phía trên bên trái */}
        <ellipse
          cx="60"
          cy="38"
          rx="11"
          ry="6"
          transform="rotate(-24 60 38)"
          fill={highlightColor}
          opacity="0.7"
        />
        {/* Bóng cel-shaded phía dưới bên phải */}
        <path
          d="M 88 26 A 24 24 0 0 1 46 69 A 22 22 0 0 0 88 26 Z"
          fill={shadowColor}
          opacity="0.82"
        />
      </g>
      <circle cx="70" cy="50" r="24" stroke={INK} strokeWidth="3.2" />

      {/* Nửa trước vành đai (vắt nổi phía trước thân hành tinh) */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 12 49.4 A 58 16 0 0 0 128 49.4 L 106 49.4 A 36 9.5 0 0 1 34 49.4 Z"
          fill={ringOuterColor}
        />
        <path
          d="M 22 49.4 A 48 12.8 0 0 0 118 49.4 L 106 49.4 A 36 9.5 0 0 1 34 49.4 Z"
          fill={ringInnerColor}
        />
        {/* Điểm nhấn sáng bóng trên mép vành đai trước */}
        <path
          d="M 24 54.5 Q 48 63 72 63.5"
          stroke="#FFF7E6"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M 12 50 A 58 16 0 0 0 128 50"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 34 50 A 36 9.5 0 0 0 106 50"
          stroke={INK}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * Hành tinh mặt trăng có miệng hố (craters) đúng phong cách hành tinh phi hành gia đang ngồi
 */
function CraterChibiMoon({
  idPrefix,
  baseColor = '#D89563',
  highlightColor = '#EBB88D',
  shadowColor = '#A86138',
  craterFill = '#96542F',
  craterRim = '#B97349',
  craters = [
    { cx: 34, cy: 36, rx: 9, ry: 7.5, rot: -16 },
    { cx: 61, cy: 48, rx: 6.5, ry: 5.5, rot: 14 },
    { cx: 43, cy: 61, rx: 5.5, ry: 4.5, rot: -10 },
    { cx: 56, cy: 28, rx: 4, ry: 3.4, rot: 18 },
  ],
  className = '',
  style = {},
}) {
  const clipId = `${idPrefix}-moon-clip`;

  return (
    <svg
      viewBox="0 0 92 92"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{
        filter: 'drop-shadow(0px 9px 14px rgba(92, 10, 14, 0.34))',
        ...style,
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="46" cy="46" r="36" />
        </clipPath>
      </defs>

      <circle cx="46" cy="46" r="36" fill={baseColor} />
      <g clipPath={`url(#${clipId})`}>
        {/* Vệt sáng phía trên bên trái */}
        <ellipse
          cx="32"
          cy="27"
          rx="18"
          ry="10"
          transform="rotate(-28 32 27)"
          fill={highlightColor}
          opacity="0.72"
        />
        {/* Bóng lưỡi liềm dưới phải */}
        <path
          d="M 74 17 A 36 36 0 0 1 18 75 A 33 33 0 0 0 74 17 Z"
          fill={shadowColor}
          opacity="0.82"
        />
        {/* Các hố thiên thạch có lòng sâu & viền mực đậm giống hành tinh dưới chân phi hành gia */}
        {craters.map((c, idx) => (
          <g key={idx} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`}>
            <ellipse
              cx={c.cx}
              cy={c.cy}
              rx={c.rx}
              ry={c.ry}
              fill={craterFill}
              stroke={INK}
              strokeWidth="2.4"
            />
            <path
              d={`M ${c.cx - c.rx * 0.55} ${c.cy + c.ry * 0.45} A ${c.rx * 0.72} ${c.ry * 0.72} 0 0 0 ${
                c.cx + c.rx * 0.55
              } ${c.cy + c.ry * 0.35}`}
              stroke={craterRim}
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity="0.85"
            />
          </g>
        ))}
      </g>
      <circle cx="46" cy="46" r="36" stroke={INK} strokeWidth="3.5" />
    </svg>
  );
}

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
  const uid = useId().replace(/:/g, '');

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
      {/* Background Decorative Soft Light */}
      <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white/10 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-28 -left-24 w-80 h-80 rounded-full bg-black/10 blur-3xl pointer-events-none" />

      {/* Quỹ đạo đứt nét rất mảnh làm nền nối kết các hành tinh */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 600 800"
        fill="none"
        aria-hidden="true"
      >
        <ellipse
          cx="305"
          cy="525"
          rx="245"
          ry="178"
          transform="rotate(-14 305 525)"
          stroke="#FFE4D6"
          strokeWidth="1.5"
          strokeDasharray="6 10"
        />
        <ellipse
          cx="305"
          cy="525"
          rx="320"
          ry="236"
          transform="rotate(9 305 525)"
          stroke="#FFE4D6"
          strokeWidth="1.2"
          strokeDasharray="4 12"
          opacity="0.7"
        />
      </svg>

      {/* ================================================================= */}
      {/* CÁC HÀNH TINH CHIBI CEL-SHADED ĐỒNG BỘ PHONG CÁCH LINH VẬT        */}
      {/* ================================================================= */}

      {/* 1. Trên-trái: Hành tinh vàng cam có vành đai 3D lắc lư */}
      <div
        className="pointer-events-none absolute top-[23%] left-[5%] xl:left-[7%] z-[5] animate-planet-float-a"
        style={{ animationDelay: '-0.6s' }}
      >
        <RingedChibiPlanet
          idPrefix={`${uid}-saturn`}
          baseColor="#E99A4C"
          highlightColor="#F9CC8D"
          shadowColor="#BF6B2B"
          bandDark="#C97331"
          bandLight="#F6C584"
          ringOuterColor="#F8D79E"
          ringInnerColor="#E4A354"
          wobbleClass="animate-planet-ring-wobble"
          className="w-[104px] xl:w-[122px] h-auto"
        />
      </div>

      {/* 2. Trên-phải: Mặt trăng hố thiên thạch (giống hành tinh phi hành gia đang ngồi) + vệ tinh nhỏ xoay quanh */}
      <div
        className="pointer-events-none absolute top-[25%] right-[6%] xl:right-[9%] z-[5] animate-planet-float-b"
        style={{ animationDelay: '-2.1s' }}
      >
        <div className="relative flex items-center justify-center">
          <CraterChibiMoon
            idPrefix={`${uid}-moon-tr`}
            baseColor="#D89563"
            highlightColor="#EBB88D"
            shadowColor="#A76037"
            craterFill="#93512D"
            craterRim="#BA744A"
            className="w-[62px] xl:w-[74px] h-auto"
          />
          {/* Vệ tinh tí hon có viền mực đậm quay quanh mặt trăng */}
          <span
            className="absolute w-3.5 h-3.5 rounded-full bg-[#F5CFA0] border-[2.2px] border-[#261512] shadow-xs animate-planet-moon-orbit"
            style={{ animationDuration: '12s' }}
          />
        </div>
      </div>

      {/* 3. Giữa-trái: Tiểu hành tinh hố thiên thạch nhỏ trôi lửng */}
      <div
        className="pointer-events-none absolute top-[50%] left-[9%] xl:left-[12%] z-[5] animate-planet-float-c"
        style={{ animationDelay: '-3.4s' }}
      >
        <CraterChibiMoon
          idPrefix={`${uid}-moon-ml`}
          baseColor="#E6B27C"
          highlightColor="#F7D5AC"
          shadowColor="#BC814B"
          craterFill="#A36938"
          craterRim="#CD945F"
          craters={[
            { cx: 36, cy: 38, rx: 10, ry: 8.5, rot: -14 },
            { cx: 59, cy: 55, rx: 7.5, ry: 6, rot: 20 },
          ]}
          className="w-[34px] xl:w-[40px] h-auto"
        />
      </div>

      {/* 4. Dưới-trái: Hành tinh xanh xám (đồng màu giày phi hành gia) có vành đai nghiêng ngược chiều */}
      <div
        className="pointer-events-none absolute bottom-[12%] left-[4%] xl:left-[7%] z-[5] animate-planet-float-c"
        style={{ animationDelay: '-1.4s' }}
      >
        <RingedChibiPlanet
          idPrefix={`${uid}-ice`}
          baseColor="#8FB5C9"
          highlightColor="#C3DFEC"
          shadowColor="#63879C"
          bandDark="#6E94AA"
          bandLight="#B7D7E7"
          ringOuterColor="#F5DAB0"
          ringInnerColor="#DFB47A"
          wobbleClass="animate-planet-ring-wobble-alt"
          className="w-[88px] xl:w-[104px] h-auto"
        />
      </div>

      {/* 5. Dưới-phải: Hành tinh đất nung có miệng hố + vệ tinh nhỏ */}
      <div
        className="pointer-events-none absolute bottom-[16%] right-[6%] xl:right-[9%] z-[5] animate-planet-float-a"
        style={{ animationDelay: '-4.2s' }}
      >
        <div className="relative flex items-center justify-center">
          <CraterChibiMoon
            idPrefix={`${uid}-moon-br`}
            baseColor="#DF9D64"
            highlightColor="#F4C594"
            shadowColor="#B26B37"
            craterFill="#99582C"
            craterRim="#C6804D"
            craters={[
              { cx: 35, cy: 42, rx: 8.5, ry: 7, rot: 12 },
              { cx: 58, cy: 36, rx: 6, ry: 5, rot: -18 },
              { cx: 54, cy: 61, rx: 7, ry: 5.5, rot: 8 },
            ]}
            className="w-[50px] xl:w-[58px] h-auto"
          />
        </div>
      </div>

      {/* Top Banner Text */}
      <div className="relative z-10 max-w-2xl mx-auto text-center pt-2 px-2">
        {showLogo && (
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-white p-1 flex items-center justify-center overflow-hidden shadow-[0_10px_25px_rgba(0,0,0,0.2)] transition-transform hover:scale-105">
              <img
                src={brandLogo}
                alt="LexiconVocab"
                className="w-full h-full rounded-xl object-cover"
              />
            </div>
          </div>
        )}
        <h2 className="text-2xl sm:text-3xl lg:text-[34px] xl:text-4xl font-extrabold tracking-tight drop-shadow-sm font-sans leading-tight">
          {title}
        </h2>
        {description && (
          <p className="mt-3.5 text-xs sm:text-sm text-white/90 leading-relaxed font-normal max-w-[620px] mx-auto">
            {description}
          </p>
        )}
      </div>

      {/* Center-Lower Mascot Character (Dịch xuống dưới tạo độ thoáng với tiêu đề) */}
      <div className="relative z-10 mt-auto mb-1 lg:mb-2 flex items-center justify-center pt-12 lg:pt-16 pb-1 translate-y-2 lg:translate-y-4">
        {/* Soft Ambient Glow under mascot */}
        <div className="absolute w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-full bg-white/18 blur-3xl scale-95 pointer-events-none" />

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
