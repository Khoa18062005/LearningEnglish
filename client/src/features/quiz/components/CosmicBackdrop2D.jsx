import { useId } from 'react';

const INK = '#261512';

// Tọa độ cố định cho các ngôi sao 2D (thuần khiết, không dùng Math.random khi render)
const STAR_DOTS = [
  { x: 6, y: 11, r: 1.8, delay: '0s', opacity: 0.85 },
  { x: 14, y: 26, r: 1.2, delay: '1.1s', opacity: 0.6 },
  { x: 22, y: 8, r: 1.5, delay: '2.2s', opacity: 0.75 },
  { x: 31, y: 17, r: 1.1, delay: '0.5s', opacity: 0.55 },
  { x: 43, y: 7, r: 1.7, delay: '1.8s', opacity: 0.8 },
  { x: 54, y: 14, r: 1.2, delay: '0.9s', opacity: 0.65 },
  { x: 66, y: 9, r: 1.6, delay: '2.6s', opacity: 0.85 },
  { x: 78, y: 19, r: 1.3, delay: '0.3s', opacity: 0.6 },
  { x: 89, y: 10, r: 1.8, delay: '1.5s', opacity: 0.9 },
  { x: 94, y: 28, r: 1.3, delay: '2.1s', opacity: 0.7 },
  { x: 8, y: 52, r: 1.4, delay: '1.4s', opacity: 0.65 },
  { x: 16, y: 69, r: 1.6, delay: '0.7s', opacity: 0.8 },
  { x: 85, y: 58, r: 1.5, delay: '1.9s', opacity: 0.75 },
  { x: 92, y: 72, r: 1.7, delay: '0.4s', opacity: 0.85 },
  { x: 26, y: 84, r: 1.3, delay: '2.4s', opacity: 0.6 },
  { x: 73, y: 86, r: 1.4, delay: '1.2s', opacity: 0.7 },
  { x: 47, y: 91, r: 1.2, delay: '2.8s', opacity: 0.5 },
  { x: 3, y: 38, r: 1.3, delay: '1.7s', opacity: 0.6 },
  { x: 96, y: 44, r: 1.5, delay: '0.6s', opacity: 0.75 },
];

const SPARKLE_STARS = [
  { left: '19%', top: '16%', size: 16, color: '#FDE68A', delay: '0.2s' },
  { left: '79%', top: '13%', size: 14, color: '#F8FAFC', delay: '1.6s' },
  { left: '9%', top: '62%', size: 13, color: '#99F6E4', delay: '0.9s' },
  { left: '89%', top: '66%', size: 16, color: '#FDE68A', delay: '2.1s' },
  { left: '49%', top: '9%', size: 11, color: '#FECACA', delay: '1.2s' },
];

function RingedPlanet2D({
  idPrefix,
  baseColor,
  highlightColor,
  shadowColor,
  bandLight,
  bandDark,
  ringOuter,
  ringInner,
  wobbleClass = 'animate-planet-ring-wobble',
  className = '',
}) {
  const clipId = `${idPrefix}-clip`;
  const pivot = { transformOrigin: '70px 50px' };

  return (
    <svg viewBox="0 0 140 100" fill="none" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={clipId}>
          <circle cx="70" cy="50" r="24" />
        </clipPath>
      </defs>

      {/* Nửa sau vành đai */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 12 50 A 58 16 0 0 1 128 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
          fill={ringOuter}
        />
        <path
          d="M 22 50 A 48 12.8 0 0 1 118 50 L 106 50 A 36 9.5 0 0 0 34 50 Z"
          fill={ringInner}
        />
        <path d="M 12 50 A 58 16 0 0 1 128 50" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M 34 50 A 36 9.5 0 0 1 106 50" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      </g>

      {/* Thân hành tinh cel-shaded */}
      <circle cx="70" cy="50" r="24" fill={baseColor} />
      <g clipPath={`url(#${clipId})`}>
        <path d="M 40 42 Q 70 35 100 42 L 100 48 Q 70 41 40 48 Z" fill={bandLight} opacity="0.78" />
        <path d="M 40 53 Q 70 47 100 54 L 100 60 Q 70 53 40 60 Z" fill={bandDark} opacity="0.52" />
        <ellipse cx="60" cy="38" rx="10" ry="5.5" transform="rotate(-24 60 38)" fill={highlightColor} opacity="0.72" />
        <path d="M 88 26 A 24 24 0 0 1 46 69 A 22 22 0 0 0 88 26 Z" fill={shadowColor} opacity="0.82" />
      </g>
      <circle cx="70" cy="50" r="24" stroke={INK} strokeWidth="3.2" />

      {/* Nửa trước vành đai vắt qua thân hành tinh */}
      <g className={wobbleClass} style={pivot}>
        <path
          d="M 128 50 A 58 16 0 0 1 12 50 L 34 50 A 36 9.5 0 0 0 106 50 Z"
          fill={ringOuter}
        />
        <path
          d="M 118 50 A 48 12.8 0 0 1 22 50 L 34 50 A 36 9.5 0 0 0 106 50 Z"
          fill={ringInner}
        />
        <path d="M 128 50 A 58 16 0 0 1 12 50" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M 106 50 A 36 9.5 0 0 1 34 50" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function CraterMoon2D({ idPrefix, className = '' }) {
  const clipId = `${idPrefix}-moon-clip`;
  return (
    <svg viewBox="0 0 88 88" fill="none" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={clipId}>
          <circle cx="44" cy="44" r="30" />
        </clipPath>
      </defs>
      <circle cx="44" cy="44" r="30" fill="#FDE68A" />
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx="32" cy="30" rx="12" ry="7" transform="rotate(-22 32 30)" fill="#FEF9C3" opacity="0.85" />
        <path d="M 66 17 A 30 30 0 0 1 17 66 A 27 27 0 0 0 66 17 Z" fill="#F59E0B" opacity="0.72" />
        <circle cx="34" cy="44" r="6" fill="#FCD34D" stroke={INK} strokeWidth="2.4" />
        <circle cx="52" cy="36" r="4" fill="#F59E0B" stroke={INK} strokeWidth="2.2" />
        <circle cx="48" cy="56" r="5" fill="#F59E0B" stroke={INK} strokeWidth="2.2" />
      </g>
      <circle cx="44" cy="44" r="30" stroke={INK} strokeWidth="3.2" />
    </svg>
  );
}

function TealPlanet2D({ idPrefix, className = '' }) {
  const clipId = `${idPrefix}-teal-clip`;
  return (
    <svg viewBox="0 0 84 84" fill="none" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={clipId}>
          <circle cx="42" cy="42" r="28" />
        </clipPath>
      </defs>
      <circle cx="42" cy="42" r="28" fill="#14B8A6" />
      <g clipPath={`url(#${clipId})`}>
        <path d="M 10 34 Q 42 26 74 34 L 74 42 Q 42 34 10 42 Z" fill="#5EEAD4" opacity="0.78" />
        <path d="M 10 48 Q 42 41 74 49 L 74 56 Q 42 49 10 56 Z" fill="#0F766E" opacity="0.65" />
        <ellipse cx="30" cy="28" rx="9" ry="5" transform="rotate(-24 30 28)" fill="#CCFBF1" opacity="0.8" />
        <path d="M 63 18 A 28 28 0 0 1 18 63 A 25 25 0 0 0 63 18 Z" fill="#115E59" opacity="0.78" />
      </g>
      <circle cx="42" cy="42" r="28" stroke={INK} strokeWidth="3.2" />
    </svg>
  );
}

/**
 * Tên lửa 2D cel-shaded bay ngang theo tiến độ bài kiểm tra
 */
export function CosmicRocket2D({ className = 'w-12 h-9', isBoosting = false }) {
  return (
    <svg viewBox="0 8 46 32" fill="none" aria-hidden="true" className={className}>
      {/* Lửa đẩy đuôi tên lửa */}
      <path
        d={isBoosting ? 'M 3 24 L 13 18.5 L 11 24 L 13 29.5 Z' : 'M 6 24 L 13 20 L 11.5 24 L 13 28 Z'}
        fill="#FACC15"
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
        className="quiz-rocket-flame"
      />
      {/* Cánh đuôi đỏ Crimson */}
      <path d="M 14 18 L 10 11 L 20 15 Z" fill="#E31E24" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M 14 30 L 10 37 L 20 33 Z" fill="#B91C1C" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      {/* Thân tên lửa trắng kem */}
      <path
        d="M 13 18 C 20 14 32 15 41 24 C 32 33 20 34 13 30 Z"
        fill="#FFFDF9"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Mũi đỏ Crimson */}
      <path
        d="M 33 18.2 C 36.4 19.8 39 21.8 41 24 C 39 26.2 36.4 28.2 33 29.8 Z"
        fill="#E31E24"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Cửa sổ phi hành gia */}
      <circle cx="24.5" cy="24" r="4.3" fill="#38BDF8" stroke={INK} strokeWidth="2.3" />
      <circle cx="23.2" cy="22.8" r="1.4" fill="#E0F2FE" />
    </svg>
  );
}

/**
 * Thanh tiến độ quỹ đạo 2D: Tên lửa bay từ Trạm xuất phát qua các mốc câu hỏi
 */
export function CosmicOrbitProgress({ total = 1, currentIndex = 0, answers = [] }) {
  const safeTotal = Math.max(1, total);
  const completedCount = answers.length;
  const pct = Math.min(100, Math.max(0, (completedCount / safeTotal) * 100));
  const showIndividualWaypoints = safeTotal <= 15;

  return (
    <div className="relative w-full py-3.5 select-none">
      {/* Đường quỹ đạo nền */}
      <div className="relative h-2.5 rounded-full bg-slate-800/90 border border-slate-700/80 overflow-hidden">
        <div
          className="h-full rounded-full bg-crimson-primary transition-all duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Các trạm quỹ đạo (từng câu hỏi nếu <= 15 câu) */}
      {showIndividualWaypoints && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-0.5">
          {Array.from({ length: safeTotal }).map((_, idx) => {
            const ans = answers[idx];
            const isCurrent = idx === currentIndex && !ans;
            let dotClass = 'w-2.5 h-2.5 bg-slate-700 border-slate-500';
            if (ans?.isCorrect) {
              dotClass = 'w-3 h-3 bg-emerald-400 border-emerald-950';
            } else if (ans && !ans.isCorrect) {
              dotClass = 'w-3 h-3 bg-rose-400 border-rose-950';
            } else if (isCurrent) {
              dotClass = 'w-3.5 h-3.5 bg-amber-300 border-slate-950 ring-2 ring-amber-300/40';
            }
            return (
              <span
                key={idx}
                className={`rounded-full border transition-all duration-300 ${dotClass}`}
              />
            );
          })}
        </div>
      )}

      {/* Tên lửa 2D lướt dọc theo quỹ đạo */}
      <div
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10 transition-all duration-500 ease-out"
        style={{ left: `${Math.min(96.5, Math.max(3.5, pct))}%` }}
      >
        <CosmicRocket2D className="w-14 h-10 drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]" isBoosting={completedCount > 0} />
      </div>
    </div>
  );
}

/**
 * Phông nền 2D Vũ trụ Illustrated Cel-Shaded (không blur tím lòe loẹt, sắc nét chuẩn vector)
 */
export default function CosmicBackdrop2D() {
  const uid = useId().replace(/:/g, '');

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden -z-10"
      style={{
        background: 'linear-gradient(180deg, #091022 0%, #101B36 52%, #162447 100%)',
      }}
    >
      {/* Dải ngân hà 2D cắt lớp phẳng (Cel-shaded layered horizon bands) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-90"
      >
        {/* Đường quỹ đạo chấm đứt thanh mảnh */}
        <ellipse
          cx="720"
          cy="470"
          rx="620"
          ry="285"
          fill="none"
          stroke="#334E82"
          strokeWidth="1.5"
          strokeDasharray="6 10"
          opacity="0.42"
        />
        <ellipse
          cx="720"
          cy="470"
          rx="470"
          ry="205"
          fill="none"
          stroke="#2A406E"
          strokeWidth="1.2"
          strokeDasharray="4 12"
          opacity="0.34"
        />

        {/* Lớp mây tinh vân 2D phía chân trời */}
        <path
          d="M 0 740 Q 220 690 460 735 T 960 725 T 1440 745 L 1440 900 L 0 900 Z"
          fill="#111E3D"
        />
        <path
          d="M 0 805 Q 320 755 680 805 T 1440 790 L 1440 900 L 0 900 Z"
          fill="#0B142B"
        />
        <path
          d="M 0 805 Q 320 755 680 805 T 1440 790"
          fill="none"
          stroke="#293E6E"
          strokeWidth="2"
          opacity="0.7"
        />

        {/* Các chấm sao cố định */}
        {STAR_DOTS.map((star, idx) => (
          <circle
            key={idx}
            cx={(star.x / 100) * 1440}
            cy={(star.y / 100) * 900}
            r={star.r}
            fill="#F8FAFC"
            opacity={star.opacity}
            className="quiz-star-twinkle"
            style={{ animationDelay: star.delay }}
          />
        ))}
      </svg>

      {/* Sao 4 cánh sắc nét */}
      {SPARKLE_STARS.map((sp, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          fill="none"
          className="absolute quiz-star-twinkle"
          style={{
            left: sp.left,
            top: sp.top,
            width: sp.size,
            height: sp.size,
            animationDelay: sp.delay,
          }}
        >
          <path
            d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
            fill={sp.color}
          />
        </svg>
      ))}

      {/* Hành tinh 1 (Góc trên trái): Hành tinh đỏ Crimson có vành đai 3D */}
      <div className="hidden sm:block absolute top-4 left-1 lg:left-3 xl:left-5 w-24 lg:w-28 animate-planet-float-a opacity-95">
        <RingedPlanet2D
          idPrefix={`${uid}-crimson`}
          baseColor="#E31E24"
          highlightColor="#FCA5A5"
          shadowColor="#991B1B"
          bandLight="#F87171"
          bandDark="#7F1D1D"
          ringOuter="#FDE68A"
          ringInner="#F59E0B"
          wobbleClass="animate-planet-ring-wobble"
          className="w-full h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.42)]"
        />
      </div>

      {/* Hành tinh 2 (Góc trên phải): Mặt trăng vàng có hố thiên thạch + vệ tinh nhỏ */}
      <div className="hidden sm:block absolute top-5 right-2 lg:right-4 xl:right-6 w-16 lg:w-20 animate-planet-float-b opacity-95">
        <div className="relative flex items-center justify-center">
          <CraterMoon2D
            idPrefix={`${uid}-moon`}
            className="w-full h-auto drop-shadow-[0_10px_18px_rgba(0,0,0,0.4)]"
          />
          <span
            className="absolute w-3 h-3 rounded-full bg-[#FDA4AF] border-2 border-[#261512] animate-planet-moon-orbit"
          />
        </div>
      </div>

      {/* Hành tinh 3 (Góc dưới trái): Hành tinh ngọc bích có dải vĩ độ */}
      <div className="hidden md:block absolute bottom-5 left-2 lg:left-4 xl:left-6 w-16 lg:w-20 animate-planet-float-c opacity-90">
        <TealPlanet2D
          idPrefix={`${uid}-teal`}
          className="w-full h-auto drop-shadow-[0_10px_18px_rgba(0,0,0,0.42)]"
        />
      </div>

      {/* Hành tinh 4 (Góc dưới phải): Hành tinh cam có vành đai nghiêng */}
      <div className="hidden md:block absolute bottom-4 right-1 lg:right-3 xl:right-5 w-24 lg:w-28 animate-planet-float-a opacity-90">
        <RingedPlanet2D
          idPrefix={`${uid}-amber`}
          baseColor="#F97316"
          highlightColor="#FED7AA"
          shadowColor="#9A3412"
          bandLight="#FDBA74"
          bandDark="#7C2D12"
          ringOuter="#E0F2FE"
          ringInner="#7DD3FC"
          wobbleClass="animate-planet-ring-wobble-alt"
          className="w-full h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.42)]"
        />
      </div>
    </div>
  );
}
