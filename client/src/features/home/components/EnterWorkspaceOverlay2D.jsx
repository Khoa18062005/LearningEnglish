import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import astronautMoonImg from '../../../assets/Chibi_PhiHanhGia.png';

const SWITCH_VIEW_MS = 560;
const TOTAL_DURATION_MS = 1350;

/**
 * EnterWorkspaceOverlay2D — Hoạt ảnh chuyển cảnh 2D đơn giản (~0.88s)
 * khi người dùng đã đăng nhập bấm "VÀO HỌC" từ trang chủ để vào không gian làm việc.
 *
 * - 0–360ms   : Màn chuyển cảnh sáng mượt kèm vòng quỹ đạo 2D & phi hành gia lướt vào tâm.
 * - 380ms     : Chuyển view nền phía sau sang trang làm việc (All Vocabulary).
 * - 500–880ms : Phi hành gia vút nhẹ lên trên, màn phủ tan mượt để lộ không gian học tập.
 * - Reduced motion: Chỉ cross-fade nhanh 180ms, không chuyển động không gian.
 */
export default function EnterWorkspaceOverlay2D({
  origin = null,
  onSwitchView,
  onComplete,
}) {
  const switchedRef = useRef(false);
  const completedRef = useRef(false);
  const onSwitchViewRef = useRef(onSwitchView);
  const onCompleteRef = useRef(onComplete);
  onSwitchViewRef.current = onSwitchView;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    switchedRef.current = false;
    completedRef.current = false;

    const triggerSwitch = () => {
      if (switchedRef.current) return;
      switchedRef.current = true;
      onSwitchViewRef.current?.();
    };

    const triggerComplete = () => {
      triggerSwitch();
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current?.();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t1 = setTimeout(triggerSwitch, 70);
      const t2 = setTimeout(triggerComplete, 180);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    const tSwitch = setTimeout(triggerSwitch, SWITCH_VIEW_MS);
    const tDone = setTimeout(triggerComplete, TOTAL_DURATION_MS);

    return () => {
      clearTimeout(tSwitch);
      clearTimeout(tDone);
    };
  }, []);

  const originX = origin?.x != null ? `${Math.round(origin.x)}px` : '50%';
  const originY = origin?.y != null ? `${Math.round(origin.y)}px` : '55%';

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang mở không gian học tập LexiconVocab"
      style={{
        '--ew-origin-x': originX,
        '--ew-origin-y': originY,
      }}
      className="fixed inset-0 z-[120] pointer-events-none select-none overflow-hidden flex items-center justify-center ew-backdrop-sequence"
    >
      {/* Nền chuyển cảnh 2D mở rộng từ nút Vào học */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#F8FAFC] via-white to-rose-50/60 ew-curtain-reveal" />

      {/* Vòng quỹ đạo 2D tinh gọn ở tâm */}
      <div className="relative flex flex-col items-center justify-center">
        <svg
          viewBox="0 0 260 260"
          fill="none"
          aria-hidden="true"
          className="absolute w-[230px] h-[230px] sm:w-[270px] sm:h-[270px] ew-orbit-ring"
        >
          <circle
            cx="130"
            cy="130"
            r="108"
            stroke="rgba(227, 30, 36, 0.22)"
            strokeWidth="1.8"
            strokeDasharray="7 10"
          />
          <circle
            cx="130"
            cy="130"
            r="84"
            stroke="rgba(30, 98, 220, 0.18)"
            strokeWidth="1.4"
            strokeDasharray="4 10"
          />
          <circle cx="130" cy="22" r="5" fill="#E31E24" stroke="#261512" strokeWidth="1.8" />
          <circle cx="204" cy="172" r="4" fill="#1E62DC" stroke="#261512" strokeWidth="1.6" />
          <circle cx="52" cy="166" r="3.5" fill="#F59E0B" stroke="#261512" strokeWidth="1.5" />
        </svg>

        {/* Vệt sáng nhẹ sau phi hành gia */}
        <div className="absolute w-36 h-36 rounded-full bg-rose-200/35 blur-2xl ew-glow-pulse" />

        {/* Linh vật phi hành gia lướt vào rồi vút lên */}
        <img
          src={astronautMoonImg}
          alt=""
          className="relative z-10 w-28 sm:w-32 h-auto object-contain ew-astronaut-hop"
          style={{
            filter: 'drop-shadow(0px 14px 20px rgba(15, 23, 42, 0.16))',
          }}
        />

        {/* Dòng trạng thái cực ngắn gọn */}
        <div className="relative z-10 mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-slate-200/90 shadow-xs ew-label-pop">
          <span className="w-2 h-2 rounded-full bg-crimson-primary" />
          <span className="text-xs font-extrabold tracking-wide text-slate-800">
            Đang vào không gian học...
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
