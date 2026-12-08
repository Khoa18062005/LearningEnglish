import { useId } from 'react';
import astronautMoonImg from '../../../assets/Chibi_PhiHanhGia.png';

const INK = '#261512';

/**
 * Hành tinh có vành đai 2D cel-shaded tách lớp (nửa sau nằm sau cầu, nửa trước vắt qua mặt cầu)
 * Đồng bộ nét mực đậm & sắc độ tươi sáng với linh vật Chibi Phi hành gia trên nền trắng trang chủ.
 */
function HomeRingedPlanet({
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
        filter: 'drop-shadow(0px 10px 18px rgba(15, 23, 42, 0.14))',
        ...style,
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="70" cy="50" r="24" />
        </clipPath>
      </defs>

      {/* Nửa sau vành đai */}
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
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M 34 50 A 36 9.5 0 0 1 106 50"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {/* Thân hành tinh cel-shaded */}
      <circle cx="70" cy="50" r="24" fill={baseColor} />
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M 40 42 Q 70 35 100 42 L 100 48 Q 70 41 40 48 Z"
          fill={bandLight}
          opacity="0.82"
        />
        <path
          d="M 40 53 Q 70 47 100 54 L 100 60 Q 70 53 40 60 Z"
          fill={bandDark}
          opacity="0.52"
        />
        <ellipse
          cx="60"
          cy="38"
          rx="11"
          ry="6"
          transform="rotate(-24 60 38)"
          fill={highlightColor}
          opacity="0.78"
        />
        <path
          d="M 88 26 A 24 24 0 0 1 46 69 A 22 22 0 0 0 88 26 Z"
          fill={shadowColor}
          opacity="0.72"
        />
      </g>
      <circle cx="70" cy="50" r="24" stroke={INK} strokeWidth="3" />

      {/* Nửa trước vành đai */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 12 49.4 A 58 16 0 0 0 128 49.4 L 106 49.4 A 36 9.5 0 0 1 34 49.4 Z"
          fill={ringOuterColor}
        />
        <path
          d="M 22 49.4 A 48 12.8 0 0 0 118 49.4 L 106 49.4 A 36 9.5 0 0 1 34 49.4 Z"
          fill={ringInnerColor}
        />
        <path
          d="M 24 54.5 Q 48 63 72 63.5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.82"
        />
        <path
          d="M 12 50 A 58 16 0 0 0 128 50"
          stroke={INK}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M 34 50 A 36 9.5 0 0 0 106 50"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * Hành tinh mặt trăng 2D có miệng hố thiên thạch
 */
function HomeCraterMoon({
  idPrefix,
  baseColor = '#F3B47E',
  highlightColor = '#FDE1C3',
  shadowColor = '#D4874C',
  craterFill = '#C2743D',
  craterRim = '#E59F67',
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
        filter: 'drop-shadow(0px 9px 16px rgba(15, 23, 42, 0.13))',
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
        <ellipse
          cx="32"
          cy="27"
          rx="18"
          ry="10"
          transform="rotate(-28 32 27)"
          fill={highlightColor}
          opacity="0.82"
        />
        <path
          d="M 74 17 A 36 36 0 0 1 18 75 A 33 33 0 0 0 74 17 Z"
          fill={shadowColor}
          opacity="0.72"
        />
        {craters.map((c, idx) => (
          <g key={idx} transform={`rotate(${c.rot} ${c.cx} ${c.cy})`}>
            <ellipse
              cx={c.cx}
              cy={c.cy}
              rx={c.rx}
              ry={c.ry}
              fill={craterFill}
              stroke={INK}
              strokeWidth="2.3"
            />
            <path
              d={`M ${c.cx - c.rx * 0.55} ${c.cy + c.ry * 0.45} A ${c.rx * 0.72} ${c.ry * 0.72} 0 0 0 ${
                c.cx + c.rx * 0.55
              } ${c.cy + c.ry * 0.35}`}
              stroke={craterRim}
              strokeWidth="1.7"
              strokeLinecap="round"
              opacity="0.88"
            />
          </g>
        ))}
      </g>
      <circle cx="46" cy="46" r="36" stroke={INK} strokeWidth="3.2" />
    </svg>
  );
}

/**
 * Ngôi sao 4 cánh vector 2D sắc nét (thay thế hoàn toàn ký tự emoji)
 */
function FourPointStar({ color = '#E31E24', size = 18, className = '', style = {} }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path
        d="M12 1.8C12.7 7.6 16.4 11.3 22.2 12C16.4 12.7 12.7 16.4 12 22.2C11.3 16.4 7.6 12.7 1.8 12C7.6 11.3 11.3 7.6 12 1.8Z"
        fill={color}
      />
    </svg>
  );
}

/**
 * Lớp hoạt ảnh 2D Phi hành gia & Hành tinh vũ trụ cho trang chủ Lexicon Vocab.
 * - Nằm gọn ở hai cánh trái/phải phía trên bánh xe chữ cái, không che bất kỳ văn bản hay nút nào.
 * - Hoàn toàn pointer-events-none và tuân thủ prefers-reduced-motion.
 */
export default function HomeCosmicLayer2D() {
  const uid = useId().replace(/:/g, '');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden select-none"
    >
      {/* 1. Vệt sao băng 2D mảnh lướt chéo nhẹ trên bầu trời sáng */}
      <div
        className="hidden md:block absolute top-[12%] left-[18%] home-comet-glide"
        style={{ animationDelay: '-2s' }}
      >
        <div className="w-28 h-[2px] rounded-full bg-gradient-to-r from-transparent via-rose-400/55 to-[#E31E24]/80 relative">
          <span className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#E31E24] shadow-[0_0_8px_rgba(227,30,36,0.55)]" />
        </div>
      </div>

      <div
        className="hidden lg:block absolute top-[20%] right-[24%] home-comet-glide"
        style={{ animationDelay: '-7.5s', animationDuration: '13.5s' }}
      >
        <div className="w-24 h-[2px] rounded-full bg-gradient-to-r from-transparent via-blue-400/50 to-[#1E62DC]/75 relative">
          <span className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#1E62DC] shadow-[0_0_8px_rgba(30,98,220,0.45)]" />
        </div>
      </div>

      {/* ===================================================================== */}
      {/* CÁNH TRÁI: HÀNH TINH VÀNH ĐAI + TIỂU HÀNH TINH + QUỸ ĐẠO MẢNH        */}
      {/* ===================================================================== */}

      {/* Quỹ đạo đứt nét tinh tế ở góc trên-trái */}
      <svg
        className="hidden lg:block absolute -top-10 -left-12 w-[380px] h-[340px] opacity-45"
        viewBox="0 0 380 340"
        fill="none"
      >
        <ellipse
          cx="145"
          cy="150"
          rx="138"
          ry="74"
          transform="rotate(-18 145 150)"
          stroke="#CBD5E1"
          strokeWidth="1.4"
          strokeDasharray="5 9"
        />
        <ellipse
          cx="155"
          cy="165"
          rx="178"
          ry="104"
          transform="rotate(11 155 165)"
          stroke="#FCA5A5"
          strokeWidth="1.15"
          strokeDasharray="4 11"
          opacity="0.65"
        />
      </svg>

      {/* Hành tinh Sao Thổ vàng cam + vệ tinh xanh quay quanh (Trên-trái) */}
      <div
        className="hidden md:block absolute top-[15%] left-[3%] lg:left-[5%] xl:left-[7.5%] animate-planet-float-a"
        style={{ animationDelay: '-0.8s' }}
      >
        <div className="relative flex items-center justify-center">
          {/* Vầng sáng ấm dịu phía sau hành tinh */}
          <div className="absolute w-24 h-24 rounded-full bg-amber-200/35 blur-2xl" />
          <HomeRingedPlanet
            idPrefix={`${uid}-saturn`}
            baseColor="#F0A152"
            highlightColor="#FDE0A6"
            shadowColor="#C8722E"
            bandDark="#D47E38"
            bandLight="#FAD08C"
            ringOuterColor="#FCE3B4"
            ringInnerColor="#EAB064"
            wobbleClass="animate-planet-ring-wobble"
            className="w-[104px] lg:w-[126px] xl:w-[140px] h-auto relative z-10"
          />
          {/* Vệ tinh nhỏ màu xanh PTE quay quanh */}
          <span
            className="hidden lg:block absolute w-3.5 h-3.5 rounded-full bg-[#60A5FA] border-[2.2px] border-[#261512] shadow-xs animate-planet-moon-orbit z-20"
            style={{ animationDuration: '14s' }}
          />
        </div>
      </div>

      {/* Hành tinh Băng xanh lam có vành đai nghiêng ngược chiều (Trái-giữa, phía trên vòng chữ R/S) */}
      <div
        className="hidden lg:block absolute top-[35%] left-[12%] xl:left-[15.5%] animate-planet-float-c"
        style={{ animationDelay: '-2.6s' }}
      >
        <HomeRingedPlanet
          idPrefix={`${uid}-ice`}
          baseColor="#7CB2E8"
          highlightColor="#CBE5FF"
          shadowColor="#4A80BC"
          bandDark="#5B92CC"
          bandLight="#B8D9FA"
          ringOuterColor="#F8E2BA"
          ringInnerColor="#E5BF82"
          wobbleClass="animate-planet-ring-wobble-alt"
          className="w-[74px] xl:w-[86px] h-auto"
        />
      </div>

      {/* Tiểu hành tinh hố thiên thạch nhỏ (Gần mép trái dưới vòng chữ) */}
      <div
        className="hidden xl:block absolute top-[54%] left-[4%] animate-planet-float-b"
        style={{ animationDelay: '-4.1s' }}
      >
        <HomeCraterMoon
          idPrefix={`${uid}-mini-left`}
          baseColor="#F4B982"
          highlightColor="#FDE4C8"
          shadowColor="#CE854B"
          craterFill="#B96F38"
          craterRim="#E29E66"
          craters={[
            { cx: 36, cy: 38, rx: 10, ry: 8.5, rot: -14 },
            { cx: 59, cy: 55, rx: 7.5, ry: 6, rot: 20 },
          ]}
          className="w-[44px] h-auto"
        />
      </div>

      {/* ===================================================================== */}
      {/* CÁNH PHẢI: PHI HÀNH GIA NGỒI TRĂNG CẦM TÊN LỬA + MẶT TRĂNG HỐ        */}
      {/* ===================================================================== */}

      {/* Quỹ đạo đứt nét tinh tế phía sau phi hành gia */}
      <svg
        className="hidden lg:block absolute -top-8 -right-10 w-[400px] h-[360px] opacity-45"
        viewBox="0 0 400 360"
        fill="none"
      >
        <ellipse
          cx="235"
          cy="170"
          rx="145"
          ry="82"
          transform="rotate(16 235 170)"
          stroke="#CBD5E1"
          strokeWidth="1.4"
          strokeDasharray="5 9"
        />
        <ellipse
          cx="225"
          cy="185"
          rx="182"
          ry="108"
          transform="rotate(-12 225 185)"
          stroke="#93C5FD"
          strokeWidth="1.2"
          strokeDasharray="4 11"
          opacity="0.7"
        />
      </svg>

      {/* Nhân vật chính: Chibi Phi hành gia ngồi trăng lưỡi liềm cầm tên lửa đỏ */}
      <div className="hidden md:block absolute top-[8%] right-[2.5%] lg:right-[4.5%] xl:right-[7%] home-astronaut-drift">
        <div className="relative flex items-center justify-center">
          {/* Vầng sáng ấm áp tách chủ thể mềm mại trên nền trắng */}
          <div className="absolute w-32 h-32 lg:w-44 lg:h-44 rounded-full bg-gradient-to-tr from-amber-200/45 via-rose-100/40 to-blue-100/35 blur-2xl" />

          {/* Vòng quỹ đạo nhỏ xoay chậm quanh phi hành gia */}
          <svg
            className="hidden lg:block absolute -inset-5 w-[calc(100%+40px)] h-[calc(100%+40px)] home-orbit-spin-slow opacity-55"
            viewBox="0 0 220 220"
            fill="none"
          >
            <circle
              cx="110"
              cy="110"
              r="98"
              stroke="#E2E8F0"
              strokeWidth="1.5"
              strokeDasharray="6 10"
            />
            <circle cx="110" cy="12" r="4.5" fill="#E31E24" stroke={INK} strokeWidth="1.8" />
            <circle cx="195" cy="158" r="3.5" fill="#1E62DC" stroke={INK} strokeWidth="1.6" />
          </svg>

          <img
            src={astronautMoonImg}
            alt=""
            className="relative z-10 w-[124px] lg:w-[156px] xl:w-[178px] h-auto object-contain"
            style={{
              filter: 'drop-shadow(0px 14px 18px rgba(15, 23, 42, 0.16))',
              WebkitBackfaceVisibility: 'hidden',
              backfaceVisibility: 'hidden',
            }}
          />
        </div>
      </div>

      {/* Mặt trăng hố thiên thạch + vệ tinh nhỏ (Phải-giữa, phía trên vùng chữ W/X) */}
      <div
        className="hidden lg:block absolute top-[38%] right-[13%] xl:right-[16.5%] animate-planet-float-b"
        style={{ animationDelay: '-1.9s' }}
      >
        <div className="relative flex items-center justify-center">
          <HomeCraterMoon
            idPrefix={`${uid}-moon-right`}
            baseColor="#EFA26E"
            highlightColor="#FCD4B2"
            shadowColor="#C4713E"
            craterFill="#AE5F30"
            craterRim="#D88754"
            className="w-[56px] xl:w-[66px] h-auto"
          />
          <span
            className="absolute w-3 h-3 rounded-full bg-[#FDE047] border-[2px] border-[#261512] shadow-xs animate-planet-moon-orbit"
            style={{ animationDuration: '11s' }}
          />
        </div>
      </div>

      {/* Hành tinh đỏ crimson mini đồng bộ badge IELTS (Mép phải dưới nhẹ) */}
      <div
        className="hidden xl:block absolute top-[55%] right-[4.5%] animate-planet-float-a"
        style={{ animationDelay: '-3.5s' }}
      >
        <HomeCraterMoon
          idPrefix={`${uid}-mars-right`}
          baseColor="#F26B6B"
          highlightColor="#FFA6A6"
          shadowColor="#C83439"
          craterFill="#B42A2F"
          craterRim="#E05256"
          craters={[
            { cx: 35, cy: 40, rx: 8.5, ry: 7, rot: 12 },
            { cx: 59, cy: 36, rx: 6, ry: 5, rot: -18 },
            { cx: 53, cy: 60, rx: 7, ry: 5.5, rot: 8 },
          ]}
          className="w-[46px] h-auto"
        />
      </div>

      {/* ===================================================================== */}
      {/* CÁC NGÔI SAO 4 CÁNH 2D LẤP LÁNH TINH TẾ                               */}
      {/* ===================================================================== */}
      <FourPointStar
        color="#E31E24"
        size={16}
        className="absolute top-[10%] left-[21%] sm:left-[23%] animate-star-twinkle opacity-75"
        style={{ animationDelay: '0s' }}
      />
      <FourPointStar
        color="#F59E0B"
        size={13}
        className="hidden sm:block absolute top-[26%] left-[8%] animate-star-twinkle opacity-80"
        style={{ animationDelay: '-1.3s' }}
      />
      <FourPointStar
        color="#1E62DC"
        size={14}
        className="absolute top-[11%] right-[21%] sm:right-[24%] animate-star-twinkle opacity-75"
        style={{ animationDelay: '-2.1s' }}
      />
      <FourPointStar
        color="#F59E0B"
        size={17}
        className="hidden md:block absolute top-[29%] right-[7%] animate-star-twinkle opacity-85"
        style={{ animationDelay: '-0.7s' }}
      />
      <FourPointStar
        color="#94A3B8"
        size={11}
        className="hidden lg:block absolute top-[46%] left-[22%] animate-star-twinkle opacity-70"
        style={{ animationDelay: '-2.8s' }}
      />
      <FourPointStar
        color="#94A3B8"
        size={11}
        className="hidden lg:block absolute top-[47%] right-[22%] animate-star-twinkle opacity-70"
        style={{ animationDelay: '-1.7s' }}
      />
    </div>
  );
}
