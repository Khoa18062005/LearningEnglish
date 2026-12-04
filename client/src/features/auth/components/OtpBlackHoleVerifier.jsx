import React, { useEffect, useRef, useState } from 'react';

const SWALLOW_ORDER = [0, 5, 1, 4, 2, 3];
const DIGIT_STAGGER_MS = 95;
const DIGIT_FLIGHT_MS = 740;
const MIN_SWALLOW_MS = 1320;

const easeInCubic = (t) => t * t * t;
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

const BURST_STARS = Array.from({ length: 12 }, (_, idx) => {
  const angle = (Math.PI * 2 * idx) / 12 + (idx % 2 === 0 ? 0.12 : -0.1);
  const dist = idx % 2 === 0 ? 96 : 74;
  return {
    tx: `${Math.round(Math.cos(angle) * dist)}px`,
    ty: `${Math.round(Math.sin(angle) * dist)}px`,
    size: idx % 2 === 0 ? 14 : 10,
    color: idx % 3 === 0 ? '#10B981' : idx % 3 === 1 ? '#F59E0B' : '#34D399',
    delay: `${(idx % 4) * 35}ms`,
  };
});

/**
 * OtpBlackHoleVerifier — Hiệu ứng 2D Vector Hố đen vũ trụ xác thực 6 số OTP:
 *  1. 6 ô chữ số OTP bị lực hấp dẫn kéo xoắn ốc (logarithmic spiral) hút vào chân trời sự kiện.
 *  2. Chờ đồng bộ kết quả từ API thực tế (đúng OTP / sai OTP).
 *  3. Đúng OTP: Hố đen bùng nở thành Huy hiệu 2D Vector xanh ngọc + dấu tích vẽ nét + sao 4 cánh.
 *  4. Sai OTP : Hố đen rung lắc đỏ Crimson, đẩy văng 6 số OTP ngược ra ngoài + dấu X cảnh báo.
 */
export default function OtpBlackHoleVerifier({
  digits = [],
  status = 'verifying', // 'verifying' | 'success' | 'error'
  errorMessage = '',
  successSubtitle = 'Đang chuyển sang bước tiếp theo...',
  onFinish,
}) {
  const digitRefs = useRef([]);
  const coreGroupRef = useRef(null);
  const [swallowDone, setSwallowDone] = useState(false);
  const [swallowedCount, setSwallowedCount] = useState(0);
  const [verdict, setVerdict] = useState('absorbing'); // 'absorbing' | 'success' | 'error'

  const statusRef = useRef(status);
  statusRef.current = status;

  const finishedRef = useRef(false);

  // Vòng lặp vật lý xoắn ốc 2D hút 6 số OTP vào hố đen
  useEffect(() => {
    setSwallowDone(false);
    setSwallowedCount(0);
    setVerdict('absorbing');
    finishedRef.current = false;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t = setTimeout(() => {
        setSwallowedCount(6);
        setSwallowDone(true);
      }, 240);
      return () => clearTimeout(t);
    }

    const startPositions = [
      { x: -135, y: -102 },
      { x: -81, y: -102 },
      { x: -27, y: -102 },
      { x: 27, y: -102 },
      { x: 81, y: -102 },
      { x: 135, y: -102 },
    ];
    const holeY = 18;
    const swallowedFlags = new Array(6).fill(false);
    let localSwallowed = 0;
    let corePulse = 0;
    let rafId = null;
    let markedDone = false;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;

      // Tính vị trí xoắn ốc từng chữ số theo thứ tự đối xứng ngoài -> trong
      for (let orderIdx = 0; orderIdx < SWALLOW_ORDER.length; orderIdx += 1) {
        const dIdx = SWALLOW_ORDER[orderIdx];
        const el = digitRefs.current[dIdx];
        if (!el) continue;

        const delay = 160 + orderIdx * DIGIT_STAGGER_MS;
        const start = startPositions[dIdx];

        if (elapsed < delay) {
          // Rung nhẹ trước khi bị lực hút kéo đi
          const preP = Math.max(0, (elapsed - (delay - 140)) / 140);
          const jitterX = preP > 0 ? Math.sin(elapsed * 0.08 + dIdx) * 2.2 * preP : 0;
          const jitterY = preP > 0 ? Math.cos(elapsed * 0.09 + dIdx) * 1.8 * preP : 0;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${start.x + jitterX}px, ${start.y + jitterY}px, 0) scale(1) rotate(0deg)`;
          continue;
        }

        const rawT = Math.min(1, (elapsed - delay) / DIGIT_FLIGHT_MS);

        if (rawT < 1) {
          const dx0 = start.x;
          const dy0 = start.y - holeY;
          const r0 = Math.hypot(dx0, dy0);
          const theta0 = Math.atan2(dy0, dx0);

          // Xoắn ốc hội tụ vào tâm hố đen
          const radiusP = easeInCubic(rawT);
          const r = r0 * (1 - radiusP);
          const spinDir = dIdx < 3 ? 1 : -1;
          const swirlAngle = theta0 + spinDir * rawT * rawT * Math.PI * 1.95;

          const x = Math.cos(swirlAngle) * r;
          const y = holeY + Math.sin(swirlAngle) * r;

          // Hiệu ứng kéo giãn 2D vector (spaghettification) & thu nhỏ dần vào chân trời sự kiện
          const scaleBase = Math.max(0.14, 1 - radiusP * 0.86);
          const stretch = 1 + Math.sin(rawT * Math.PI) * 0.28;
          const rotDeg = ((swirlAngle * 180) / Math.PI) * 0.65 + spinDir * rawT * 240;
          const opacity = rawT > 0.8 ? Math.max(0, 1 - (rawT - 0.8) / 0.2) : 1;

          el.style.opacity = String(opacity);
          el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rotDeg}deg) scale(${
            scaleBase * stretch
          }, ${scaleBase / Math.sqrt(stretch)})`;
        } else {
          el.style.opacity = '0';
          el.style.transform = `translate3d(0px, ${holeY}px, 0) scale(0.08)`;

          if (!swallowedFlags[dIdx]) {
            swallowedFlags[dIdx] = true;
            localSwallowed += 1;
            corePulse = 1;
            setSwallowedCount(localSwallowed);
          }
        }
      }

      // Nhịp phập phồng của lõi hố đen mỗi lần nuốt 1 chữ số
      corePulse *= 0.85;
      if (coreGroupRef.current) {
        const idleBreath = Math.sin(elapsed * 0.008) * 0.025;
        const scale = 1 + corePulse * 0.14 + idleBreath;
        coreGroupRef.current.style.transform = `scale(${scale})`;
      }

      if (elapsed >= MIN_SWALLOW_MS && localSwallowed >= 6 && !markedDone) {
        markedDone = true;
        setSwallowDone(true);
      }

      // Tiếp tục chạy nhịp thở lõi hố đen nếu API chưa trả về xong
      if (!markedDone || statusRef.current === 'verifying') {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Khi cả hiệu ứng hút 6 số lẫn API đã xong -> hiển thị kết quả Đúng / Sai OTP
  useEffect(() => {
    if (!swallowDone || status === 'verifying') return;

    setVerdict(status);

    // Nếu SAI OTP: bắn văng 6 số OTP ngược từ lõi hố đen ra ngoài!
    let ejectRaf = null;
    if (status === 'error') {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!prefersReduced) {
        const ejectStart = performance.now();
        const ejectDuration = 580;
        const targets = [
          { x: -165, y: -95, rot: -155 },
          { x: -105, y: -125, rot: -110 },
          { x: -35, y: -135, rot: -65 },
          { x: 40, y: -135, rot: 75 },
          { x: 112, y: -120, rot: 120 },
          { x: 168, y: -90, rot: 165 },
        ];
        const holeY = 18;

        const runEject = (now) => {
          const p = Math.min(1, (now - ejectStart) / ejectDuration);
          const ep = easeOutExpo(p);
          const fade = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;

          targets.forEach((tg, i) => {
            const el = digitRefs.current[i];
            if (!el) return;
            const x = tg.x * ep;
            const y = holeY + (tg.y - holeY) * ep;
            const sc = 0.25 + ep * 0.72;
            el.style.opacity = String(fade);
            el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${tg.rot * ep}deg) scale(${sc})`;
          });

          if (p < 1) {
            ejectRaf = requestAnimationFrame(runEject);
          }
        };
        ejectRaf = requestAnimationFrame(runEject);
      }
    }

    const holdDuration = status === 'success' ? 980 : 1320;
    const doneTimer = setTimeout(() => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      if (onFinish) onFinish(status);
    }, holdDuration);

    return () => {
      clearTimeout(doneTimer);
      if (ejectRaf !== null) cancelAnimationFrame(ejectRaf);
    };
  }, [swallowDone, status, onFinish]);

  const isSuccess = verdict === 'success';
  const isError = verdict === 'error';

  return (
    <div
      className="fixed inset-0 lg:right-1/2 z-50 flex items-center justify-center p-5 bg-white/92 backdrop-blur-md animate-in fade-in duration-200 select-none"
      role="status"
      aria-live="assertive"
    >
      <div className="w-full max-w-[400px] flex flex-col items-center text-center">
        {/* SÂN KHẤU 2D VECTOR (360 × 270) */}
        <div
          /* [MOBILE] Màn hình rộng < 380px (iPhone SE, Android nhỏ): thu nhỏ cả khối để không tràn ngang */
          className={`relative w-[340px] sm:w-[360px] h-[270px] flex items-center justify-center overflow-visible max-[380px]:scale-[0.82] max-[380px]:origin-center ${
            isError ? 'bh-reject-shake' : ''
          }`}
        >
          {/* 6 Ô SỐ OTP BAY XOẮN ỐC VÀO HỐ ĐEN (HOẶC BỊ ĐẨY VĂNG RA KHI SAI) */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                ref={(el) => {
                  digitRefs.current[idx] = el;
                }}
                style={{
                  position: 'absolute',
                  willChange: 'transform, opacity',
                }}
                className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center font-headline text-xl font-black shadow-sm ${
                  isError
                    ? 'bg-red-50 border-crimson-primary text-crimson-primary'
                    : 'bg-white border-slate-900 text-slate-900'
                }`}
              >
                {digits[idx] || '•'}
              </div>
            ))}
          </div>

          {/* 12 NGÔI SAO 4 CÁNH 2D VECTOR BUNG NỞ KHI ĐÚNG OTP */}
          {isSuccess && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30 translate-y-[18px]">
              {BURST_STARS.map((star, idx) => (
                <svg
                  key={idx}
                  width={star.size}
                  height={star.size}
                  viewBox="0 0 20 20"
                  fill="none"
                  className="absolute bh-burst-star"
                  style={{
                    '--tx': star.tx,
                    '--ty': star.ty,
                    animationDelay: star.delay,
                  }}
                >
                  <path
                    d="M10 0 L12.4 7.6 L20 10 L12.4 12.4 L10 20 L7.6 12.4 L0 10 L7.6 7.6 Z"
                    fill={star.color}
                  />
                </svg>
              ))}
            </div>
          )}

          {/* HỐ ĐEN VŨ TRỤ 2D VECTOR / HUY HIỆU KẾT QUẢ (ĐẶT TẠI Y = +18px) */}
          <div className="relative z-10 translate-y-[18px] bh-pop-in">
            <div ref={coreGroupRef} style={{ willChange: 'transform' }}>
              {isSuccess ? (
                /* TRẠNG THÁI ĐÚNG OTP: HUY HIỆU 2D VECTOR XANH NGỌC + DẤU TÍCH VẼ NÉT */
                <svg
                  width="176"
                  height="176"
                  viewBox="0 0 180 180"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="80"
                    stroke="#A7F3D0"
                    strokeWidth="2"
                    strokeDasharray="8 8"
                    className="bh-spin-slow"
                  />
                  <circle cx="90" cy="90" r="62" fill="#ECFDF5" stroke="#10B981" strokeWidth="2.5" />
                  <circle cx="90" cy="90" r="46" fill="#10B981" stroke="#0F172A" strokeWidth="2.5" />
                  <path
                    d="M69 91 L84 106 L114 75"
                    stroke="#FFFFFF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="bh-draw-stroke"
                  />
                </svg>
              ) : isError ? (
                /* TRẠNG THÁI SAI OTP: HỐ ĐEN TỪ CHỐI ĐỎ CRIMSON + DẤU X VẼ NÉT */
                <svg
                  width="176"
                  height="176"
                  viewBox="0 0 180 180"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="80"
                    stroke="#FECACA"
                    strokeWidth="2.2"
                    strokeDasharray="7 7"
                    className="bh-spin-reverse"
                  />
                  <circle cx="90" cy="90" r="62" fill="#FEF2F2" stroke="#E31E24" strokeWidth="2.5" />
                  <circle cx="90" cy="90" r="46" fill="#E31E24" stroke="#0F172A" strokeWidth="2.5" />
                  <path
                    d="M72 72 L108 108"
                    stroke="#FFFFFF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    className="bh-draw-stroke"
                  />
                  <path
                    d="M108 72 L72 108"
                    stroke="#FFFFFF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    className="bh-draw-stroke"
                    style={{ animationDelay: '180ms' }}
                  />
                </svg>
              ) : (
                /* TRẠNG THÁI HÚT 6 SỐ OTP: HỐ ĐEN VŨ TRỤ 2D VECTOR ĐỒNG ĐIỆU MINH HỌA PHI HÀNH GIA */
                <svg
                  width="220"
                  height="190"
                  viewBox="0 0 220 190"
                  fill="none"
                  aria-hidden="true"
                >
                  {/* Vòng thấu kính hấp dẫn nét đứt ngoài cùng */}
                  <g className="bh-spin-slow">
                    <circle
                      cx="110"
                      cy="95"
                      r="82"
                      stroke="#CBD5E1"
                      strokeWidth="1.6"
                      strokeDasharray="6 8"
                    />
                    <circle cx="192" cy="95" r="3.5" fill="#E31E24" />
                    <circle cx="28" cy="95" r="2.6" fill="#F59E0B" />
                  </g>

                  {/* Vòng hấp dẫn lớp trong xoay ngược */}
                  <g className="bh-spin-reverse">
                    <circle
                      cx="110"
                      cy="95"
                      r="64"
                      stroke="#FECACA"
                      strokeWidth="2"
                      strokeDasharray="12 10"
                    />
                    <path
                      d="M110 26 L112 31 L117 33 L112 35 L110 40 L108 35 L103 33 L108 31 Z"
                      fill="#F59E0B"
                    />
                  </g>

                  {/* Nửa sau Đĩa bồi tụ (Accretion Disk nghiêng -16°) */}
                  <g transform="rotate(-16 110 95)">
                    <path
                      d="M 18 95 A 92 26 0 0 1 202 95"
                      stroke="#F59E0B"
                      strokeWidth="11"
                      strokeLinecap="round"
                      opacity="0.92"
                    />
                    <path
                      d="M 28 95 A 82 21 0 0 1 192 95"
                      stroke="#E31E24"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                  </g>

                  {/* Chân trời sự kiện (Event Horizon Core - Đen tuyền viền vector sắc nét) */}
                  <circle
                    cx="110"
                    cy="95"
                    r="42"
                    fill="#0F172A"
                    stroke="#E31E24"
                    strokeWidth="3.5"
                  />
                  {/* Vành photon phát sáng bên trong */}
                  <circle
                    cx="110"
                    cy="95"
                    r="35"
                    stroke="#FFFFFF"
                    strokeOpacity="0.85"
                    strokeWidth="1.8"
                    strokeDasharray="18 8 6 8"
                    className="bh-spin-fast"
                  />
                  {/* Xoáy hấp dẫn nội tâm */}
                  <g className="bh-spin-fast">
                    <path
                      d="M110 72 A23 23 0 0 1 131 104"
                      stroke="#FB7185"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M110 118 A23 23 0 0 1 89 86"
                      stroke="#FDE68A"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </g>
                  <circle cx="110" cy="95" r="14" fill="#020617" />

                  {/* Nửa trước Đĩa bồi tụ vòng qua mặt trước hố đen */}
                  <g transform="rotate(-16 110 95)">
                    <path
                      d="M 202 95 A 92 26 0 0 1 18 95"
                      stroke="#0F172A"
                      strokeWidth="15"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 202 95 A 92 26 0 0 1 18 95"
                      stroke="#E31E24"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 190 95 A 80 20 0 0 1 30 95"
                      stroke="#FDE047"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </g>
                </svg>
              )}
            </div>
          </div>
        </div>

        {/* NHÃN TRẠNG THÁI & KẾT QUẢ */}
        <div className="mt-2 flex flex-col items-center gap-1.5 min-h-[76px]">
          {isSuccess ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                <span className="material-symbols-outlined text-[15px]">verified</span>
                <span>Xác thực thành công</span>
              </span>
              <h3 className="font-headline text-xl font-extrabold text-slate-900 tracking-tight">
                Mã OTP chính xác!
              </h3>
              <p className="text-xs text-slate-500">{successSubtitle}</p>
            </>
          ) : isError ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-crimson-subtle text-crimson-primary border border-border-crimson-tint text-xs font-bold">
                <span className="material-symbols-outlined text-[15px]">gpp_bad</span>
                <span>Xác thực thất bại</span>
              </span>
              <h3 className="font-headline text-xl font-extrabold text-crimson-primary tracking-tight">
                Mã OTP không chính xác!
              </h3>
              <p className="text-xs text-slate-600 max-w-xs leading-relaxed">
                {errorMessage || 'Mã xác thực sai hoặc đã hết hạn. Vui lòng kiểm tra và thử lại.'}
              </p>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold tabular-nums">
                <span className="w-2 h-2 rounded-full bg-crimson-primary animate-pulse" />
                <span>
                  {swallowedCount < 6
                    ? `Đang thu nạp mã OTP (${swallowedCount}/6)`
                    : 'Đang giải mã tín hiệu OTP...'}
                </span>
              </span>
              <h3 className="font-headline text-lg font-extrabold text-slate-900 tracking-tight">
                Đang xác thực mã bảo mật
              </h3>
              <p className="text-xs text-slate-500">
                Vui lòng chờ trong giây lát...
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
