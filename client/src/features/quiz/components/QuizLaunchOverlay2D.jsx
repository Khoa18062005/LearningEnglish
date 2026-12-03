import { useEffect } from 'react';

const INK = '#261512';

// Các vệt tốc độ 2D cel-shaded (vị trí & độ dài cố định, thuần GPU transform)
const SPEED_STREAKS = [
  { top: '14%', width: '26%', height: 3, color: '#38BDF8', delay: '60ms', duration: '520ms' },
  { top: '24%', width: '34%', height: 4, color: '#FDE68A', delay: '20ms', duration: '460ms' },
  { top: '34%', width: '22%', height: 2.5, color: '#F8FAFC', delay: '110ms', duration: '480ms' },
  { top: '46%', width: '42%', height: 5, color: '#E61E2A', delay: '40ms', duration: '440ms' },
  { top: '54%', width: '38%', height: 4, color: '#FDE68A', delay: '80ms', duration: '450ms' },
  { top: '65%', width: '28%', height: 3, color: '#38BDF8', delay: '30ms', duration: '500ms' },
  { top: '76%', width: '32%', height: 3.5, color: '#F8FAFC', delay: '95ms', duration: '470ms' },
  { top: '86%', width: '24%', height: 3, color: '#FCA5A5', delay: '55ms', duration: '510ms' },
];

// Các tia sao 4 cánh comic bật ra sau đuôi tên lửa
const COMIC_SPARKS = [
  { left: '26%', top: '42%', size: 22, color: '#FDE68A', delay: '130ms' },
  { left: '38%', top: '57%', size: 18, color: '#38BDF8', delay: '185ms' },
  { left: '52%', top: '39%', size: 26, color: '#F8FAFC', delay: '235ms' },
  { left: '64%', top: '56%', size: 20, color: '#FCA5A5', delay: '285ms' },
  { left: '76%', top: '43%', size: 24, color: '#FDE68A', delay: '335ms' },
];

/**
 * Hiệu ứng 2D cel-shaded khi bấm "Bắt đầu bài kiểm tra":
 * - Pha 1 (0 -> 500ms): Các vệt tốc độ vũ trụ & tên lửa 2D cel-shaded phóng ngang màn hình kéo theo sóng xung kích.
 * - Mốc chuyển pha (~460ms): `onRevealActive` bật câu hỏi đầu tiên ngay sau luồng năng lượng.
 * - Pha 2 (460 -> 860ms): Màn phủ tan mượt vào không gian, không che cản thao tác làm bài.
 * - Tôn trọng `prefers-reduced-motion`: chuyển thẳng không chạy bay lướt không gian.
 */
export default function QuizLaunchOverlay2D({ active = false, onRevealActive, onComplete }) {
  useEffect(() => {
    if (!active) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const revealTimer = setTimeout(() => {
        onRevealActive?.();
      }, 40);
      const doneTimer = setTimeout(() => {
        onComplete?.();
      }, 220);
      return () => {
        clearTimeout(revealTimer);
        clearTimeout(doneTimer);
      };
    }

    const revealTimer = setTimeout(() => {
      onRevealActive?.();
    }, 450);

    const doneTimer = setTimeout(() => {
      onComplete?.();
    }, 880);

    return () => {
      clearTimeout(revealTimer);
      clearTimeout(doneTimer);
    };
  }, [active, onRevealActive, onComplete]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[65] pointer-events-none overflow-hidden select-none"
    >
      {/* Tấm nền chuyển cảnh vũ trụ 2D chớp gọn theo quỹ đạo phóng */}
      <div className="quiz-launch-backdrop absolute inset-0 bg-[#091022]" />

      {/* Quầng sóng năng lượng 2D ở tâm màn hình */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="quiz-launch-shockwave w-56 h-56 rounded-full border-[5px] border-[#38BDF8] shadow-[0_0_0_3px_#261512]" />
        <div className="quiz-launch-shockwave-inner absolute w-40 h-40 rounded-full border-[4px] border-[#FDE68A]" />
      </div>

      {/* Các vệt tốc độ 2D comic lướt ngang */}
      {SPEED_STREAKS.map((s, idx) => (
        <span
          key={idx}
          className="quiz-launch-streak absolute left-0 rounded-full"
          style={{
            top: s.top,
            width: s.width,
            height: `${s.height}px`,
            backgroundColor: s.color,
            boxShadow: `0 0 0 1.5px ${INK}`,
            animationDelay: s.delay,
            animationDuration: s.duration,
          }}
        />
      ))}

      {/* Các ngôi sao 4 cánh 2D bật sáng dọc đường bay */}
      {COMIC_SPARKS.map((sp, idx) => (
        <svg
          key={idx}
          viewBox="0 0 28 28"
          width={sp.size}
          height={sp.size}
          fill="none"
          className="quiz-launch-spark absolute"
          style={{ left: sp.left, top: sp.top, animationDelay: sp.delay }}
        >
          <path
            d="M 14 2 Q 15.2 12.8 26 14 Q 15.2 15.2 14 26 Q 12.8 15.2 2 14 Q 12.8 12.8 14 2 Z"
            fill={sp.color}
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      ))}

      {/* Dải ánh sáng đuôi tên lửa 2D cel-shaded */}
      <div className="quiz-launch-ribbon absolute left-0 right-0 top-1/2 -translate-y-1/2 h-10 flex items-center">
        <div className="w-full h-3.5 rounded-full bg-gradient-to-r from-transparent via-[#F59E0B] to-[#FDE68A] border-y-2 border-[#261512] opacity-95" />
      </div>

      {/* Tên lửa 2D cel-shaded chủ đạo phóng ngang màn hình */}
      <div className="quiz-launch-rocket-track absolute top-1/2 left-0 -translate-y-1/2">
        <svg
          viewBox="0 0 176 84"
          className="w-40 sm:w-52 h-auto drop-shadow-[0_10px_0_rgba(9,16,34,0.45)]"
          fill="none"
        >
          {/* Cụm lửa phản lực 2D nhiều tầng */}
          <g className="quiz-rocket-flame">
            <path
              d="M 52 29 L 8 42 L 52 55 Z"
              fill="#E61E2A"
              stroke={INK}
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path
              d="M 54 33 L 22 42 L 54 51 Z"
              fill="#F59E0B"
              stroke={INK}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M 55 37 L 36 42 L 55 47 Z" fill="#FEF08A" />
          </g>

          {/* Ống xả */}
          <rect
            x="48"
            y="30"
            width="12"
            height="24"
            rx="3"
            fill="#475569"
            stroke={INK}
            strokeWidth="3.2"
          />

          {/* Cánh trên & dưới */}
          <path
            d="M 86 24 L 58 8 L 66 28 Z"
            fill="#E61E2A"
            stroke={INK}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <path
            d="M 86 60 L 58 76 L 66 56 Z"
            fill="#E61E2A"
            stroke={INK}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />

          {/* Thân tên lửa cel-shaded */}
          <path
            d="M 58 24 C 92 20 128 22 164 42 C 128 62 92 64 58 60 Z"
            fill="#F8FAFC"
            stroke={INK}
            strokeWidth="3.6"
            strokeLinejoin="round"
          />

          {/* Mảng bóng cel-shaded nửa dưới thân */}
          <path
            d="M 61 48 C 94 50 126 49 156 43 C 126 59 92 61 61 58 Z"
            fill="#CBD5E1"
          />

          {/* Vệt sáng bóng phía trên thân */}
          <path
            d="M 74 29 C 98 27 118 29 132 34"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Mũi đỏ */}
          <path
            d="M 129 29 C 142 32 154 37 164 42 C 154 47 142 52 129 55 C 134 46 134 38 129 29 Z"
            fill="#E61E2A"
            stroke={INK}
            strokeWidth="3.4"
            strokeLinejoin="round"
          />

          {/* Cửa sổ phi hành gia */}
          <circle cx="100" cy="42" r="11.5" fill="#0F1A34" stroke={INK} strokeWidth="3.2" />
          <circle cx="100" cy="42" r="8" fill="#38BDF8" />
          <path
            d="M 95.5 38.5 A 5.5 5.5 0 0 1 103 37.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* Sọc trang trí */}
          <line x1="74" y1="24" x2="74" y2="60" stroke={INK} strokeWidth="2.8" />
        </svg>
      </div>
    </div>
  );
}
