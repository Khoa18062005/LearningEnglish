import { useId } from 'react';

const INK = '#261512';

function MiniRingedPlanet({
  idPrefix,
  baseColor,
  highlightColor,
  shadowColor,
  bandLight,
  ringOuterColor,
  ringInnerColor,
  wobbleClass = 'animate-planet-ring-wobble',
  className = '',
}) {
  const clipId = `${idPrefix}-clip`;
  const pivot = { transformOrigin: '70px 50px' };

  return (
    <svg
      viewBox="0 0 140 100"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ filter: 'drop-shadow(0px 6px 12px rgba(15, 23, 42, 0.11))' }}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="70" cy="50" r="24" />
        </clipPath>
      </defs>

      {/* Nửa sau vành đai */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 14 50 A 56 15 0 0 1 126 50 L 105 50 A 35 9 0 0 0 35 50 Z"
          fill={ringOuterColor}
        />
        <path
          d="M 24 50 A 46 12 0 0 1 116 50 L 105 50 A 35 9 0 0 0 35 50 Z"
          fill={ringInnerColor}
        />
        <path d="M 14 50 A 56 15 0 0 1 126 50" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 35 50 A 35 9 0 0 1 105 50" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Thân hành tinh */}
      <circle cx="70" cy="50" r="24" fill={baseColor} />
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M 40 42 Q 70 35 100 42 L 100 48 Q 70 41 40 48 Z"
          fill={bandLight}
          opacity="0.8"
        />
        <ellipse
          cx="60"
          cy="38"
          rx="10"
          ry="5.5"
          transform="rotate(-24 60 38)"
          fill={highlightColor}
          opacity="0.78"
        />
        <path
          d="M 88 26 A 24 24 0 0 1 46 69 A 22 22 0 0 0 88 26 Z"
          fill={shadowColor}
          opacity="0.65"
        />
      </g>
      <circle cx="70" cy="50" r="24" stroke={INK} strokeWidth="2.8" />

      {/* Nửa trước vành đai */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 14 49.5 A 56 15 0 0 0 126 49.5 L 105 49.5 A 35 9 0 0 1 35 49.5 Z"
          fill={ringOuterColor}
        />
        <path
          d="M 24 49.5 A 46 12 0 0 0 116 49.5 L 105 49.5 A 35 9 0 0 1 35 49.5 Z"
          fill={ringInnerColor}
        />
        <path d="M 14 50 A 56 15 0 0 0 126 50" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 35 50 A 35 9 0 0 0 105 50" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function MiniCraterMoon({
  idPrefix,
  baseColor,
  highlightColor,
  shadowColor,
  craterFill,
  craters = [
    { cx: 35, cy: 38, rx: 9, ry: 7.5, rot: -14 },
    { cx: 60, cy: 50, rx: 6.5, ry: 5.5, rot: 16 },
    { cx: 44, cy: 62, rx: 5.5, ry: 4.5, rot: -8 },
  ],
  className = '',
}) {
  const clipId = `${idPrefix}-moon`;

  return (
    <svg
      viewBox="0 0 92 92"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ filter: 'drop-shadow(0px 6px 12px rgba(15, 23, 42, 0.1))' }}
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
          cy="28"
          rx="17"
          ry="9.5"
          transform="rotate(-26 32 28)"
          fill={highlightColor}
          opacity="0.82"
        />
        <path
          d="M 74 17 A 36 36 0 0 1 18 75 A 33 33 0 0 0 74 17 Z"
          fill={shadowColor}
          opacity="0.65"
        />
        {craters.map((c, idx) => (
          <ellipse
            key={idx}
            cx={c.cx}
            cy={c.cy}
            rx={c.rx}
            ry={c.ry}
            transform={`rotate(${c.rot} ${c.cx} ${c.cy})`}
            fill={craterFill}
            stroke={INK}
            strokeWidth="2.2"
          />
        ))}
      </g>
      <circle cx="46" cy="46" r="36" stroke={INK} strokeWidth="3" />
    </svg>
  );
}

function MiniSparkleStar({ color = '#E31E24', size = 14, className = '', style = {} }) {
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
        d="M12 2C12.7 7.7 16.3 11.3 22 12C16.3 12.7 12.7 16.3 12 22C11.3 16.3 7.7 12.7 2 12C7.7 11.3 11.3 7.7 12 2Z"
        fill={color}
      />
    </svg>
  );
}

/**
 * Lớp hiệu ứng 2D vũ trụ nhẹ nhàng đặt ở 4 góc nền trắng của cột form Đăng nhập / Đăng ký.
 * - Tuyệt đối không che nội dung form, pointer-events-none, tuân thủ prefers-reduced-motion.
 */
export default function AuthFormCosmicBackdrop2D() {
  const uid = useId().replace(/:/g, '');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Quỹ đạo đứt nét siêu mảnh ở góc trên-trái và dưới-phải */}
      <svg
        className="hidden sm:block absolute -top-14 -left-16 w-[250px] h-[220px] opacity-40"
        viewBox="0 0 250 220"
        fill="none"
      >
        <ellipse
          cx="95"
          cy="100"
          rx="96"
          ry="54"
          transform="rotate(-18 95 100)"
          stroke="#CBD5E1"
          strokeWidth="1.25"
          strokeDasharray="5 8"
        />
      </svg>

      <svg
        className="hidden sm:block absolute -bottom-16 -right-14 w-[260px] h-[220px] opacity-40"
        viewBox="0 0 260 220"
        fill="none"
      >
        <ellipse
          cx="165"
          cy="125"
          rx="102"
          ry="56"
          transform="rotate(14 165 125)"
          stroke="#FCA5A5"
          strokeWidth="1.2"
          strokeDasharray="4 9"
        />
      </svg>

      {/* Vệt sao băng 2D mảnh thưa ở góc trên */}
      <div
        className="hidden md:block absolute top-[11%] left-[12%] home-comet-glide"
        style={{ animationDelay: '-4s', animationDuration: '14s' }}
      >
        <div className="w-20 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-rose-300/50 to-[#E31E24]/70 relative">
          <span className="absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#E31E24]/80" />
        </div>
      </div>

      {/* 1. Góc trên-trái: Hành tinh xanh lam có vành đai nghiêng nhẹ */}
      <div
        className="hidden sm:block absolute top-[5%] left-[3%] xl:left-[5%] animate-planet-float-a opacity-90"
        style={{ animationDelay: '-0.5s' }}
      >
        <MiniRingedPlanet
          idPrefix={`${uid}-tl`}
          baseColor="#7CB2E8"
          highlightColor="#CBE5FF"
          shadowColor="#4A80BC"
          bandLight="#B8D9FA"
          ringOuterColor="#F8E2BA"
          ringInnerColor="#E5BF82"
          wobbleClass="animate-planet-ring-wobble"
          className="w-[68px] xl:w-[78px] h-auto"
        />
      </div>

      {/* 2. Góc trên-phải cột trắng: Mặt trăng đào + vệ tinh vàng nhỏ */}
      <div
        className="hidden sm:block absolute top-[7%] right-[4%] xl:right-[6%] animate-planet-float-b opacity-90"
        style={{ animationDelay: '-2.2s' }}
      >
        <div className="relative flex items-center justify-center">
          <MiniCraterMoon
            idPrefix={`${uid}-tr`}
            baseColor="#F3B47E"
            highlightColor="#FDE1C3"
            shadowColor="#D4874C"
            craterFill="#C2743D"
            className="w-[42px] xl:w-[48px] h-auto"
          />
          <span
            className="hidden xl:block absolute w-2.5 h-2.5 rounded-full bg-[#FDE047] border-[1.8px] border-[#261512] animate-planet-moon-orbit"
            style={{ animationDuration: '13s' }}
          />
        </div>
      </div>

      {/* 3. Góc dưới-trái: Hành tinh đỏ hồng mini đồng bộ màu thương hiệu */}
      <div
        className="hidden sm:block absolute bottom-[7%] left-[4%] xl:left-[6%] animate-planet-float-b opacity-85"
        style={{ animationDelay: '-3.4s' }}
      >
        <MiniCraterMoon
          idPrefix={`${uid}-bl`}
          baseColor="#F26B6B"
          highlightColor="#FFA6A6"
          shadowColor="#C83439"
          craterFill="#B42A2F"
          className="w-[38px] xl:w-[44px] h-auto"
        />
      </div>

      {/* 4. Góc dưới-phải cột trắng: Hành tinh Sao Thổ vàng cam mini */}
      <div
        className="hidden sm:block absolute bottom-[5%] right-[3%] xl:right-[5%] animate-planet-float-c opacity-90"
        style={{ animationDelay: '-1.6s' }}
      >
        <MiniRingedPlanet
          idPrefix={`${uid}-br`}
          baseColor="#F0A152"
          highlightColor="#FDE0A6"
          shadowColor="#C8722E"
          bandLight="#FAD08C"
          ringOuterColor="#FCE3B4"
          ringInnerColor="#EAB064"
          wobbleClass="animate-planet-ring-wobble-alt"
          className="w-[66px] xl:w-[76px] h-auto"
        />
      </div>

      {/* Các ngôi sao 4 cánh vector nhỏ lấp lánh nhẹ quanh 4 góc */}
      <MiniSparkleStar
        color="#E31E24"
        size={13}
        className="absolute top-[16%] left-[12%] animate-star-twinkle opacity-65"
        style={{ animationDelay: '0s' }}
      />
      <MiniSparkleStar
        color="#1E62DC"
        size={12}
        className="absolute top-[19%] right-[11%] animate-star-twinkle opacity-65"
        style={{ animationDelay: '-1.5s' }}
      />
      <MiniSparkleStar
        color="#F59E0B"
        size={13}
        className="hidden sm:block absolute bottom-[18%] left-[11%] animate-star-twinkle opacity-70"
        style={{ animationDelay: '-2.3s' }}
      />
      <MiniSparkleStar
        color="#94A3B8"
        size={11}
        className="hidden sm:block absolute bottom-[19%] right-[12%] animate-star-twinkle opacity-65"
        style={{ animationDelay: '-0.9s' }}
      />
    </div>
  );
}
