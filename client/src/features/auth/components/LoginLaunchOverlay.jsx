import React, { useEffect, useRef } from 'react';
import astronautImg from '@/assets/Chibi_PhiHanhGia_LoginRegister.png';

const CURTAIN_END_MS = 620;
const SWITCH_VIEW_MS = 680;
const IGNITION_END_MS = 1360;
const LIFTOFF_END_MS = 2020;
const IRIS_START_MS = 2020;
const TOTAL_DURATION_MS = 2680;

const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeInQuart = (t) => t * t * t * t;

/**
 * LoginLaunchOverlay — Hiệu ứng Đăng nhập "Phi hành gia Cất cánh & Bước nhảy Không gian" (~1.68s)
 *
 * 0–420ms    : Nửa đỏ bên phải tràn mượt ra toàn màn hình thành vũ trụ Crimson;
 *              Chibi Phi hành gia lướt từ đúng vị trí trên trang Login vào giữa màn hình.
 * 470ms      : Âm thầm chuyển trang nền phía sau sang Profile LMS trong khi dữ liệu đang tải.
 * 420–760ms  : Hiện lời chào cá nhân hóa; Phi hành gia lấy đà + kích hoạt luồng lửa vàng-trắng.
 * 760–1180ms : Sóng xung kích bùng nổ, Phi hành gia cất cánh bay vút lên trời,
 *              170 ngôi sao tăng tốc thành vệt Hyper-Warp trên Canvas 2D.
 * 1200–1680ms: Cổng tròn Iris mở rộng từ tâm bằng Canvas destination-out để lộ trọn vẹn LMS.
 */
export default function LoginLaunchOverlay({
  user = null,
  mode = 'login', // 'login' | 'register-otp' | 'register'
  email = '',
  startRect = null,
  onSwitchView,
  onComplete,
}) {
  const canvasRef = useRef(null);
  const astronautRef = useRef(null);
  const welcomeRef = useRef(null);
  const switchedRef = useRef(false);
  const completedRef = useRef(false);

  const displayName = user?.fullName?.trim() || user?.username?.trim() || 'bạn';

  const copy =
    mode === 'register-otp'
      ? {
          icon: 'mark_email_read',
          iconClass: 'text-amber-200',
          badge: 'Đã gửi mã xác thực OTP',
          prefix: 'Kiểm tra hộp thư của bạn,',
          subtitle: email
            ? `Mã xác thực 6 chữ số đã được gửi tới ${email}`
            : 'Đang chuyển tới màn hình nhập mã xác thực 6 chữ số...',
          ariaLabel: 'Đang chuyển sang màn hình xác thực OTP',
        }
      : mode === 'register'
      ? {
          icon: 'celebration',
          iconClass: 'text-amber-200',
          badge: 'Đăng ký tài khoản thành công',
          prefix: 'Chào mừng gia nhập,',
          subtitle: 'Khởi hành hành trình chinh phục từ vựng cùng LexiconVocab LMS...',
          ariaLabel: 'Đăng ký thành công, đang vào hệ thống LexiconVocab',
        }
      : {
          icon: 'check_circle',
          iconClass: 'text-emerald-200',
          badge: 'Đăng nhập thành công',
          prefix: 'Chào mừng trở lại,',
          subtitle: 'Đang khởi động không gian học tập LexiconVocab LMS...',
          ariaLabel: 'Đang đăng nhập vào hệ thống LexiconVocab',
        };

  useEffect(() => {
    switchedRef.current = false;
    completedRef.current = false;

    const triggerSwitch = () => {
      if (switchedRef.current) return;
      switchedRef.current = true;
      if (onSwitchView) onSwitchView();
    };

    const triggerComplete = () => {
      triggerSwitch();
      if (completedRef.current) return;
      completedRef.current = true;
      if (onComplete) onComplete();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const t1 = setTimeout(triggerSwitch, 100);
      const t2 = setTimeout(triggerComplete, 260);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cx = W / 2;
    const cy = H / 2;
    const isDesktopSplit = W >= 1024;
    const maxIrisR = Math.hypot(cx, cy) + 48;

    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Tọa độ bắt đầu & đích của Chibi Phi hành gia
    const astroSize = Math.min(280, Math.max(185, Math.min(W, H) * 0.34));
    const startAstroX = startRect ? startRect.left + startRect.width / 2 : cx;
    const startAstroY = startRect ? startRect.top + startRect.height / 2 : H + astroSize * 0.45;
    const startAstroScale = startRect
      ? Math.min(1.28, Math.max(0.75, startRect.width / astroSize))
      : 0.85;
    const centerAstroY = cy - Math.min(68, H * 0.08);

    // 170 ngôi sao không gian 3D cho hiệu ứng Hyper-Warp
    const starColors = ['#FFFFFF', '#FFFFFF', '#FECACA', '#FDE68A', '#FCA5A5'];
    const stars = Array.from({ length: 170 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const spread = 0.06 + Math.random() * 0.94;
      return {
        x: Math.cos(angle) * spread * W * 0.72,
        y: Math.sin(angle) * spread * H * 0.72,
        z: 0.2 + Math.random() * 1.4,
        prevZ: 0.2 + Math.random() * 1.4,
        size: 1.1 + Math.random() * 1.9,
        color: starColors[Math.floor(Math.random() * starColors.length)],
        twinkleOffset: Math.random() * Math.PI * 2,
      };
    });

    // Hạt lửa động cơ & sóng xung kích cất cánh
    const embers = [];
    const rings = [];
    let sonicBoomFired = false;
    let rafId = null;
    const startTime = performance.now();

    const spawnThrusterEmber = (originX, originY, boost = 1) => {
      if (embers.length > 180) return;
      const palette = ['#FFFFFF', '#FEF08A', '#FDE047', '#FB923C', '#FCA5A5'];
      embers.push({
        x: originX + (Math.random() - 0.5) * 44 * boost,
        y: originY + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 3.4 * boost,
        vy: (3.2 + Math.random() * 7.5) * boost,
        size: (2.2 + Math.random() * 4.5) * (boost > 1.2 ? 1.15 : 0.9),
        alpha: 0.92,
        decay: 0.016 + Math.random() * 0.014,
        color: palette[Math.floor(Math.random() * palette.length)],
        drag: 0.965,
      });
    };

    const tick = (now) => {
      const elapsed = now - startTime;

      // Chuyển view phía sau khi rèm đỏ đã che kín 100% màn hình
      if (elapsed >= SWITCH_VIEW_MS && !switchedRef.current) {
        triggerSwitch();
      }

      // 1. Tính vị trí rèm Crimson quét phủ màn hình (0 -> 420ms)
      const curtainP = easeOutExpo(Math.min(1, elapsed / CURTAIN_END_MS));
      const curtainLeft = isDesktopSplit
        ? (1 - curtainP) * (W * 0.5)
        : (1 - curtainP) * W;

      // 2. Tính tọa độ & biến hình Chibi Phi hành gia
      let astroX = cx;
      let astroY = centerAstroY;
      let astroScaleX = 1;
      let astroScaleY = 1;
      let astroRot = 0;
      let astroOpacity = 1;

      if (elapsed < CURTAIN_END_MS) {
        const moveP = easeInOutCubic(elapsed / CURTAIN_END_MS);
        astroX = startAstroX + (cx - startAstroX) * moveP;
        astroY = startAstroY + (centerAstroY - startAstroY) * moveP;
        const sc = startAstroScale + (1 - startAstroScale) * moveP;
        astroScaleX = sc;
        astroScaleY = sc;
        astroRot = (1 - moveP) * (startRect ? -4 : 0);
      } else if (elapsed < IGNITION_END_MS) {
        // Lấy đà + rung động cơ (Anticipation)
        const ignP = (elapsed - CURTAIN_END_MS) / (IGNITION_END_MS - CURTAIN_END_MS);
        const crouch = Math.sin(Math.min(1, ignP * 1.15) * (Math.PI / 2)) * 14;
        const shakeX = Math.sin(elapsed * 0.095) * (1.2 + ignP * 2.4);
        const shakeY = Math.cos(elapsed * 0.11) * (0.8 + ignP * 1.4);
        astroX = cx + shakeX;
        astroY = centerAstroY + crouch + shakeY;
        astroScaleX = 1 + ignP * 0.04;
        astroScaleY = 1 - ignP * 0.045;
        astroRot = Math.sin(elapsed * 0.07) * 1.6;

        // Tia lửa mồi động cơ bùng dưới chân phi hành gia
        if (Math.random() < 0.85) {
          spawnThrusterEmber(astroX, astroY + astroSize * 0.42, 0.9 + ignP * 0.5);
          spawnThrusterEmber(astroX, astroY + astroSize * 0.42, 0.8 + ignP * 0.4);
        }
      } else if (elapsed < LIFTOFF_END_MS) {
        // CẤT CÁNH VÚT LÊN KHÔNG GIAN!
        if (!sonicBoomFired) {
          sonicBoomFired = true;
          rings.push(
            {
              x: cx,
              y: centerAstroY + astroSize * 0.22,
              r: 28,
              maxR: Math.max(W, H) * 0.65,
              alpha: 0.85,
              lineWidth: 5,
              color: '#FFFFFF',
              speed: 0.055,
            },
            {
              x: cx,
              y: centerAstroY + astroSize * 0.22,
              r: 18,
              maxR: Math.max(W, H) * 0.48,
              alpha: 0.72,
              lineWidth: 3,
              color: '#FDE68A',
              speed: 0.068,
            }
          );
          for (let k = 0; k < 28; k += 1) {
            const ang = Math.PI * 0.15 + Math.random() * Math.PI * 0.7;
            const spd = 3.5 + Math.random() * 7.5;
            embers.push({
              x: cx + (Math.random() - 0.5) * 32,
              y: centerAstroY + astroSize * 0.36,
              vx: Math.cos(ang) * spd * (Math.random() < 0.5 ? -1 : 1),
              vy: Math.sin(ang) * spd,
              size: 3 + Math.random() * 4.5,
              alpha: 0.96,
              decay: 0.015 + Math.random() * 0.012,
              color: k % 3 === 0 ? '#FFFFFF' : k % 2 === 0 ? '#FDE047' : '#FCA5A5',
              drag: 0.95,
            });
          }
        }

        const liftP = (elapsed - IGNITION_END_MS) / (LIFTOFF_END_MS - IGNITION_END_MS);
        const launchY = easeInQuart(liftP) * (H * 0.95 + astroSize);
        astroX = cx;
        astroY = centerAstroY + 14 - launchY;
        // Giãn dọc nhẹ kiểu hoạt hình vector 2D khi vọt tốc
        astroScaleX = 1 - Math.min(0.12, liftP * 0.16);
        astroScaleY = 1 + Math.min(0.14, liftP * 0.2);
        astroRot = 0;
        astroOpacity = liftP > 0.72 ? Math.max(0, 1 - (liftP - 0.72) / 0.28) : 1;

        // Luồng phản lực dày rực rỡ kéo dài phía sau phi hành gia
        if (astroY + astroSize * 0.5 > -80) {
          for (let j = 0; j < 4; j += 1) {
            spawnThrusterEmber(astroX, astroY + astroSize * 0.4, 1.55);
          }
        }
      } else {
        astroOpacity = 0;
      }

      if (astronautRef.current) {
        astronautRef.current.style.opacity = String(astroOpacity);
        astronautRef.current.style.transform = `translate3d(${astroX - astroSize / 2}px, ${
          astroY - astroSize / 2
        }px, 0) rotate(${astroRot}deg) scale(${astroScaleX}, ${astroScaleY})`;
      }

      // 3. Cập nhật lời chào cá nhân hóa
      if (welcomeRef.current) {
        let wOpacity = 0;
        let wY = 18;
        let wScale = 0.96;

        if (elapsed >= 420 && elapsed < 1860) {
          const inP = easeOutExpo(Math.min(1, (elapsed - 420) / 420));
          wOpacity = inP;
          wY = (1 - inP) * 18;
          wScale = 0.96 + inP * 0.04;
        } else if (elapsed >= 1860) {
          const outP = Math.min(1, (elapsed - 1860) / 240);
          wOpacity = Math.max(0, 1 - outP);
          wY = -outP * 10;
          wScale = 1 + outP * 0.04;
        }

        welcomeRef.current.style.opacity = String(wOpacity);
        welcomeRef.current.style.transform = `translate3d(-50%, ${wY}px, 0) scale(${wScale})`;
      }

      // 4. Vẽ Canvas 2D: Vũ trụ Crimson + 170 sao Hyper-Warp + Lửa động cơ + Cổng Iris mở LMS
      if (ctx) {
        ctx.clearRect(0, 0, W, H);

        // Nền vũ trụ Crimson (khớp liền mạch gradient từ AuthBanner sang sâu hơn khi vào Warp)
        const warpIntensity =
          elapsed < IGNITION_END_MS
            ? Math.max(0, (elapsed - 260) / (IGNITION_END_MS - 260)) * 0.35
            : Math.min(1, 0.35 + ((elapsed - IGNITION_END_MS) / 360) * 0.65);

        ctx.save();
        ctx.beginPath();
        ctx.rect(curtainLeft, 0, W - curtainLeft, H);
        ctx.clip();

        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#D91A22');
        bgGrad.addColorStop(0.55, '#B91C1C');
        bgGrad.addColorStop(1, '#8E1118');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(curtainLeft, 0, W - curtainLeft, H);

        // Quầng sáng trung tâm rực ấm tăng dần khi kích hoạt động cơ
        const glowR = Math.max(W, H) * (0.34 + warpIntensity * 0.24);
        const radGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, glowR);
        radGrad.addColorStop(0, `rgba(255, 240, 220, ${0.14 + warpIntensity * 0.18})`);
        radGrad.addColorStop(0.45, `rgba(227, 30, 36, ${0.12 + warpIntensity * 0.1})`);
        radGrad.addColorStop(1, 'rgba(142, 17, 24, 0)');
        ctx.fillStyle = radGrad;
        ctx.fillRect(curtainLeft, 0, W - curtainLeft, H);

        // Quầng lửa động cơ ngay dưới chân phi hành gia
        if (elapsed >= CURTAIN_END_MS && elapsed < LIFTOFF_END_MS) {
          const thrustGlowAlpha =
            elapsed < IGNITION_END_MS
              ? ((elapsed - CURTAIN_END_MS) / (IGNITION_END_MS - CURTAIN_END_MS)) * 0.65
              : Math.max(0, 0.85 - ((elapsed - IGNITION_END_MS) / 360) * 0.7);
          const plumeY = astroY + astroSize * 0.44;
          const plumeGrad = ctx.createRadialGradient(
            astroX,
            plumeY,
            4,
            astroX,
            plumeY,
            95
          );
          plumeGrad.addColorStop(0, `rgba(255, 255, 255, ${thrustGlowAlpha})`);
          plumeGrad.addColorStop(0.35, `rgba(253, 224, 71, ${thrustGlowAlpha * 0.75})`);
          plumeGrad.addColorStop(1, 'rgba(227, 30, 36, 0)');
          ctx.fillStyle = plumeGrad;
          ctx.beginPath();
          ctx.arc(astroX, plumeY, 95, 0, Math.PI * 2);
          ctx.fill();
        }

        // 170 ngôi sao 3D & vệt tốc độ ánh sáng Hyper-Warp
        const speedZ =
          elapsed < IGNITION_END_MS
            ? 0.0035 + warpIntensity * 0.011
            : 0.042 + Math.min(0.085, ((elapsed - IGNITION_END_MS) / 560) * 0.085);
        const starAlphaBase = Math.min(1, elapsed / 380);

        for (let i = 0; i < stars.length; i += 1) {
          const st = stars[i];
          st.prevZ = st.z;
          st.z -= speedZ;

          if (st.z <= 0.04) {
            st.z = 1.45;
            st.prevZ = 1.45;
          }

          const px = cx + st.x / st.z;
          const py = cy + st.y / st.z;
          const streakFactor = elapsed >= IGNITION_END_MS ? 1.85 : 1.05;
          const prevZEffective = Math.min(1.5, st.z + speedZ * streakFactor);
          const ppx = cx + st.x / prevZEffective;
          const ppy = cy + st.y / prevZEffective;

          if (px < curtainLeft - 40 || px > W + 40 || py < -40 || py > H + 40) {
            continue;
          }

          const depthAlpha = Math.min(1, (1.5 - st.z) * 0.95) * starAlphaBase;
          const lineW = Math.max(0.8, st.size * (1.25 - st.z * 0.55));

          ctx.strokeStyle = st.color;
          ctx.fillStyle = st.color;
          ctx.globalAlpha = depthAlpha;

          if (elapsed >= IGNITION_END_MS - 90) {
            ctx.lineWidth = lineW;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(ppx, ppy);
            ctx.lineTo(px, py);
            ctx.stroke();
          } else {
            const twinkle = 0.65 + Math.sin(elapsed * 0.008 + st.twinkleOffset) * 0.35;
            ctx.globalAlpha = depthAlpha * twinkle;
            ctx.beginPath();
            ctx.arc(px, py, lineW * 0.72, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;

        // Vòng sóng xung kích Sonic-Boom
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const rg = rings[i];
          rg.r += (rg.maxR - rg.r) * rg.speed + 4;
          rg.alpha *= 0.9;
          if (rg.alpha < 0.02 || rg.r >= rg.maxR) {
            rings.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          ctx.strokeStyle = rg.color;
          ctx.globalAlpha = rg.alpha;
          ctx.lineWidth = rg.lineWidth * rg.alpha;
          ctx.stroke();
          ctx.restore();
        }

        // Hạt lửa phản lực & bụi sao
        for (let i = embers.length - 1; i >= 0; i -= 1) {
          const em = embers[i];
          em.x += em.vx;
          em.y += em.vy;
          em.vx *= em.drag;
          em.vy *= em.drag;
          em.alpha -= em.decay;
          if (em.alpha <= 0.02) {
            embers.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = em.alpha;
          ctx.fillStyle = em.color;
          ctx.beginPath();
          ctx.arc(em.x, em.y, em.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();

        // PHASE 4: Cổng tròn Iris mở rộng từ tâm để lộ toàn bộ LMS bên dưới!
        if (elapsed >= IRIS_START_MS) {
          const irisP = Math.min(
            1,
            (elapsed - IRIS_START_MS) / (TOTAL_DURATION_MS - IRIS_START_MS)
          );
          const irisRadius = easeOutExpo(irisP) * maxIrisR;

          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          ctx.arc(cx, cy, irisRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Viền ánh sáng trắng-hồng mảnh dọc mép cổng tròn đang mở
          const rimAlpha = Math.max(0, 1 - irisP * 1.15);
          if (rimAlpha > 0.01 && irisRadius > 2) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, irisRadius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 255, 255, ${rimAlpha * 0.9})`;
            ctx.lineWidth = 4 * rimAlpha + 1;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, irisRadius + 6, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(254, 202, 202, ${rimAlpha * 0.55})`;
            ctx.lineWidth = 2.5 * rimAlpha;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      if (elapsed < TOTAL_DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        triggerComplete();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [startRect, onSwitchView, onComplete]);

  const astroSize =
    typeof window !== 'undefined'
      ? Math.min(280, Math.max(185, Math.min(window.innerWidth, window.innerHeight) * 0.34))
      : 240;

  return (
    <div
      className="fixed inset-0 z-[100] pointer-events-none overflow-hidden select-none"
      aria-live="polite"
      aria-label={copy.ariaLabel}
    >
      {/* Canvas 2D: Vũ trụ Crimson + 170 sao Hyper-Warp + Lửa động cơ + Cổng Iris */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Linh vật Chibi Phi hành gia cất cánh sắc nét trên lớp GPU */}
      <img
        ref={astronautRef}
        src={astronautImg}
        alt=""
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          width: `${astroSize}px`,
          height: `${astroSize}px`,
          objectFit: 'contain',
          willChange: 'transform, opacity',
          filter: 'drop-shadow(0px 18px 28px rgba(0, 0, 0, 0.38))',
          opacity: startRect ? 1 : 0,
        }}
      />

      {/* Lời chào cá nhân hóa xuất hiện ngay dưới quỹ đạo cất cánh */}
      <div
        ref={welcomeRef}
        className="fixed left-1/2 z-10 flex flex-col items-center text-center px-6 w-full max-w-4xl"
        style={{
          top: 'calc(50% + 92px)',
          transform: 'translate3d(-50%, 18px, 0) scale(0.96)',
          opacity: 0,
          willChange: 'transform, opacity',
        }}
      >
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 border border-white/35 text-white text-xs font-bold backdrop-blur-md shadow-xs mb-3">
          <span className={`material-symbols-outlined text-[15px] ${copy.iconClass}`}>
            {copy.icon}
          </span>
          <span>{copy.badge}</span>
        </span>

        <h2 className="font-headline text-2xl sm:text-3xl font-extrabold text-white tracking-tight drop-shadow-sm sm:whitespace-nowrap">
          {copy.prefix} <span className="whitespace-nowrap">{displayName}!</span>
        </h2>

        <p className="mt-1.5 text-xs sm:text-sm text-red-100/90 font-medium">
          {copy.subtitle}
        </p>
      </div>
    </div>
  );
}
