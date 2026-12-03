import { useEffect, useRef } from 'react';
import astronautImg from '../../../assets/Chibi_PhiHanhGia.png';

const INK = '#261512';

// Mốc thời gian ENTER: Mở Cổng Không Gian 2D lan bóng tối toàn màn hình (~2.68s)
const ENTER_RIFT_END_MS = 380;        // 0 -> 380ms: Tia năng lượng từ nút bấm & rạch khe không gian
const ENTER_PORTAL_OPEN_MS = 1380;    // 380 -> 1380ms: Cổng 2D mở rộng chậm rãi + hành tinh, phi hành gia, tên lửa 2D
const ENTER_CHARGE_END_MS = 1760;     // 1380 -> 1760ms: Nén năng lượng (anticipation)
const ENTER_SWALLOW_END_MS = 2080;    // 1760 -> 2080ms: Cổng mở toang lan vũ trụ đen phủ kín Header + Sidebar + Main
const ENTER_SWITCH_MS = 2040;         // 2040ms: Âm thầm chuyển toàn bộ trang sang Cosmic Dark & mount QuizStage
const ENTER_TOTAL_MS = 2680;          // 2080 -> 2680ms: Mở màn trập Iris 2D lộ toàn cảnh không gian tối

// Mốc thời gian EXIT: Hố Hút Không Gian 2D hút toàn bộ màu đen của Header, Sidebar & Quiz về trắng (~1.62s)
const EXIT_VORTEX_MS = 370;           // 0 -> 370ms: Mở xoáy hút 2D ở tâm + tia bóng tối bắt đầu kéo từ Header/Sidebar
const EXIT_SWITCH_MS = 380;           // 380ms: Đổi nền phía sau (Header, Sidebar, Main) về TRẮNG tinh khi màn tối vừa phủ kín
const EXIT_SUCTION_END_MS = 1220;     // 380 -> 1220ms: Vòng vũ trụ đen co rút từ 4 góc vào tâm, bóc sạch màu đen trên Header & Nav
const EXIT_TOTAL_MS = 1620;           // 1220 -> 1620ms: Cổng khép lại thành ngôi sao 4 cánh lóe sáng trên nền trắng tinh

const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeInCubic = (t) => t * t * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Vẽ ngôi sao 4 cánh kiểu truyện tranh 2D có viền mực
function drawComicStar(ctx, x, y, outerR, fill, stroke = INK, lineWidth = 1.6, rot = 0) {
  const innerR = outerR * 0.34;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 4;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke && lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

// Vẽ tên lửa 2D cel-shaded (đồng bộ với CosmicRocket2D) trên Canvas
function drawCanvasRocket(ctx, x, y, angle, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Lửa đẩy đuôi
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-12, -7.5);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-12, 7.5);
  ctx.closePath();
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Lõi lửa trắng sáng
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(-12, -3.5);
  ctx.lineTo(-12, 3.5);
  ctx.closePath();
  ctx.fillStyle = '#FEF9C3';
  ctx.fill();

  // Cánh đuôi đỏ Crimson
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(-16, -16);
  ctx.lineTo(-2, -10);
  ctx.closePath();
  ctx.fillStyle = '#E31E24';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-10, 7);
  ctx.lineTo(-16, 16);
  ctx.lineTo(-2, 10);
  ctx.closePath();
  ctx.fillStyle = '#B91C1C';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Thân tên lửa trắng kem
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.bezierCurveTo(-3, -13, 12, -11, 23, 0);
  ctx.bezierCurveTo(12, 11, -3, 13, -12, 8);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Mũi đỏ Crimson
  ctx.beginPath();
  ctx.moveTo(12, -7.5);
  ctx.quadraticCurveTo(18, -5, 23, 0);
  ctx.quadraticCurveTo(18, 5, 12, 7.5);
  ctx.closePath();
  ctx.fillStyle = '#E31E24';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Cửa sổ kính xanh
  ctx.beginPath();
  ctx.arc(2, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#38BDF8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0.4, -1.4, 1.7, 0, Math.PI * 2);
  ctx.fillStyle = '#E0F2FE';
  ctx.fill();

  ctx.restore();
}

// Vẽ hành tinh có vành đai 2D cel-shaded mini trong lòng cổng không gian
function drawMiniRingedPlanet(ctx, x, y, r, bodyColor, shadowColor, ringColor, tilt = -0.35) {
  if (r < 2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Nửa sau vành đai
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 2.15, r * 0.56, 0, Math.PI, Math.PI * 2);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = Math.max(2.4, r * 0.36);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Thân hành tinh
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = bodyColor;
  ctx.fill();

  // Bóng lưỡi liềm cel-shaded
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(r * 0.32, r * 0.28, r * 0.96, 0, Math.PI * 2);
  ctx.fillStyle = shadowColor;
  ctx.globalAlpha = 0.6;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.38, r * 0.2, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.globalAlpha = 0.65;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Nửa trước vành đai vắt qua hành tinh
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 2.15, r * 0.56, 0, 0, Math.PI);
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = Math.max(2.4, r * 0.36);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();
}

// Vẽ vành gợn năng lượng 2D cel-shaded quanh cổng không gian
function tracePortalWavyCircle(ctx, cx, cy, baseR, amp, lobes, phase) {
  const steps = 96;
  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const ang = (i / steps) * Math.PI * 2;
    const wave =
      Math.sin(ang * lobes + phase) * amp +
      Math.cos(ang * (lobes - 3) - phase * 1.4) * (amp * 0.45);
    const r = Math.max(2, baseR + wave);
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * QuizPortalOverlay — Hiệu ứng Cổng Không Gian 2D Toàn Màn Hình (Enter & Exit)
 *
 * - mode="enter": Mở cổng 2D ở tâm, lan vũ trụ đen phủ kín toàn bộ ứng dụng (Header + Sidebar + Main) rồi mở Iris vào Quiz.
 * - mode="exit" : Hố hút không gian 2D xuất hiện ở tâm, bóc & hút toàn bộ bóng tối trên Header, Sidebar và Quiz về lại nền trắng tinh.
 */
export default function QuizPortalOverlay({
  mode = 'enter', // 'enter' | 'exit'
  title = 'Bài kiểm tra từ vựng',
  originPoint = null,
  onSwitchView,
  onComplete,
  onCancel,
}) {
  const canvasRef = useRef(null);
  const mascotRef = useRef(null);
  const switchedRef = useRef(false);
  const completedRef = useRef(false);

  // Phím ESC: khi đang enter thì hủy, khi đang exit thì bỏ qua hoàn tất luôn
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'exit') {
          if (onSwitchView) onSwitchView();
          if (onComplete) onComplete();
        } else if (onCancel) {
          onCancel();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, onCancel, onSwitchView, onComplete]);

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

    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const W = window.innerWidth;
    const H = window.innerHeight;
    const cx = W / 2;
    const cy = H / 2;
    const maxRadius = Math.hypot(cx, cy) + 84;
    const portalBaseR = Math.min(220, Math.max(138, Math.min(W, H) * 0.285));

    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Lộ trình tối giản cho người dùng bật prefers-reduced-motion
    if (prefersReduced) {
      if (ctx) {
        ctx.fillStyle = mode === 'exit' ? 'rgba(248, 250, 252, 0.85)' : 'rgba(9, 16, 34, 0.9)';
        ctx.fillRect(0, 0, W, H);
        if (mode === 'enter') {
          ctx.beginPath();
          ctx.arc(cx, cy, portalBaseR, 0, Math.PI * 2);
          ctx.fillStyle = '#101B36';
          ctx.fill();
          ctx.strokeStyle = '#E31E24';
          ctx.lineWidth = 8;
          ctx.stroke();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
      if (mascotRef.current && mode === 'enter') {
        mascotRef.current.style.opacity = '1';
        mascotRef.current.style.transform = 'translate3d(-50%, -50%, 0) scale(1)';
      }
      const t1 = setTimeout(triggerSwitch, 120);
      const t2 = setTimeout(triggerComplete, 250);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    // Điểm phát tia năng lượng từ nút "Làm bài Quiz" vừa bấm (tọa độ toàn màn hình)
    const hasOrigin =
      mode === 'enter' &&
      originPoint &&
      Number.isFinite(originPoint.x) &&
      Number.isFinite(originPoint.y);
    const originX = hasOrigin ? originPoint.x : cx;
    const originY = hasOrigin ? originPoint.y : cy;
    const originDist = Math.hypot(originX - cx, originY - cy);

    // 135 ngôi sao đường hầm siêu không gian
    const starPalette = ['#FFFFFF', '#FFFFFF', '#FDE68A', '#99F6E4', '#FCA5A5', '#BAE6FD'];
    const tunnelStars = Array.from({ length: 135 }, (_, idx) => {
      const angle = (idx * 2.399963) % (Math.PI * 2);
      const depth = 0.14 + ((idx * 37) % 100) / 100;
      return {
        angle,
        radiusFactor: 0.12 + ((idx * 53) % 88) / 100,
        z: depth,
        prevZ: depth,
        size: 1.2 + (idx % 4) * 0.55,
        color: starPalette[idx % starPalette.length],
        isFourPoint: idx % 9 === 0,
      };
    });

    // Hạt năng lượng xoáy hút vào cổng
    const vortexParticles = Array.from({ length: 52 }, (_, idx) => ({
      angle: (idx / 52) * Math.PI * 2 + (idx % 3) * 0.17,
      dist: portalBaseR * (1.28 + ((idx * 29) % 100) / 105),
      speed: 0.032 + (idx % 5) * 0.008,
      size: 2.4 + (idx % 4) * 1.1,
      color: ['#FACC15', '#E31E24', '#38BDF8', '#14B8A6', '#FFFDF9'][idx % 5],
    }));

    // 48 dải hút bóng tối cong (cho chế độ EXIT: bóc màu đen trên Header, Sidebar & 4 cạnh hút vào cổng)
    const suctionRibbons = Array.from({ length: 48 }, (_, idx) => {
      const ang = (idx / 48) * Math.PI * 2 + (idx % 3) * 0.07;
      return {
        ang,
        tailLen: 48 + (idx % 5) * 26,
        curve: (idx % 2 === 0 ? 1 : -1) * (0.22 + (idx % 4) * 0.08),
        width: 2.6 + (idx % 4) * 1.4,
        color: ['#091022', '#101B36', '#1E3A8A', '#38BDF8', '#FACC15', '#E31E24'][idx % 6],
        offsetFrac: (idx % 7) * 0.04,
      };
    });

    // 32 ngôi sao truyện tranh 4 cánh bùng nổ
    const burstStars = Array.from({ length: 32 }, (_, idx) => {
      const ang = (idx / 32) * Math.PI * 2 + (idx % 2) * 0.09;
      return {
        ang,
        speed: 0.55 + ((idx * 17) % 10) * 0.09,
        size: 6 + (idx % 5) * 2.8,
        spin: (idx % 2 === 0 ? 1 : -1) * (1.5 + (idx % 3) * 0.9),
        color: ['#FACC15', '#FFFDF9', '#E31E24', '#5EEAD4', '#38BDF8'][idx % 5],
      };
    });

    const shockwaves = [];
    let openShockFired = false;
    let chargeShockFired = false;
    let swallowShockFired = false;
    let exitSnapFired = false;

    let rafId = null;
    const startTime = performance.now();

    // Vẽ lòng vũ trụ bên trong hình tròn hoặc viền sóng cổng 2D
    const drawPortalInterior = (tSec, radius, warpSpeed, direction = 'out', wavyClip = false) => {
      if (radius < 4) return;
      ctx.save();
      if (wavyClip && radius < maxRadius * 0.95) {
        tracePortalWavyCircle(ctx, cx, cy, radius, Math.min(10, radius * 0.055), 10, -tSec * 4.2);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      }
      ctx.clip();

      // Nền vũ trụ midnight sâu
      const bgGrad = ctx.createRadialGradient(cx, cy, Math.max(2, radius * 0.05), cx, cy, Math.max(8, radius * 1.08));
      bgGrad.addColorStop(0, '#1D3368');
      bgGrad.addColorStop(0.45, '#101B36');
      bgGrad.addColorStop(1, '#091022');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(cx - radius - 16, cy - radius - 16, radius * 2 + 32, radius * 2 + 32);

      // 3 dải xoáy ngân hà 2D cel-shaded (xoay ngược chiều khi hút EXIT)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(direction === 'in' ? -tSec * 2.3 : tSec * 1.05);
      const spiralColors = [
        'rgba(56, 189, 248, 0.22)',
        'rgba(20, 184, 166, 0.2)',
        'rgba(227, 30, 36, 0.22)',
      ];
      for (let arm = 0; arm < 3; arm += 1) {
        ctx.save();
        ctx.rotate((arm * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(
          radius * 0.25,
          -radius * 0.42,
          radius * 0.72,
          -radius * 0.34,
          radius * 1.04,
          radius * 0.22
        );
        ctx.bezierCurveTo(
          radius * 0.72,
          -radius * 0.06,
          radius * 0.28,
          -radius * 0.14,
          0,
          0
        );
        ctx.closePath();
        ctx.fillStyle = spiralColors[arm];
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Vòng quỹ đạo nét đứt bên trong cổng
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(direction === 'in' ? tSec * 0.9 : -tSec * 0.4);
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Các ngôi sao đường hầm (ENTER bay ra phía người xem; EXIT hút ngược vào tâm cổng!)
      for (let i = 0; i < tunnelStars.length; i += 1) {
        const st = tunnelStars[i];
        st.prevZ = st.z;
        if (direction === 'in') {
          st.z += warpSpeed;
          if (st.z >= 1.15) {
            st.z = 0.08;
            st.prevZ = 0.08;
          }
        } else {
          st.z -= warpSpeed;
          if (st.z <= 0.04) {
            st.z = 1.05;
            st.prevZ = 1.05;
          }
        }

        const scaleBasis = direction === 'in' ? Math.min(radius, maxRadius * 0.85) : radius;
        const curR = (st.radiusFactor / st.z) * scaleBasis * 0.48;
        const prevR = (st.radiusFactor / st.prevZ) * scaleBasis * 0.48;
        const sx = cx + Math.cos(st.angle) * curR;
        const sy = cy + Math.sin(st.angle) * curR;
        const px = cx + Math.cos(st.angle) * prevR;
        const py = cy + Math.sin(st.angle) * prevR;

        if (warpSpeed > 0.022) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = st.color;
          ctx.globalAlpha = Math.min(0.95, 1.1 - st.z * 0.72);
          ctx.lineWidth = Math.max(1.2, st.size * (1.2 - st.z * 0.55));
          ctx.lineCap = 'round';
          ctx.stroke();
        } else if (st.isFourPoint) {
          ctx.globalAlpha = Math.min(0.95, 1.05 - st.z * 0.5);
          drawComicStar(ctx, sx, sy, st.size * 2.4, st.color, null, 0, tSec);
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1, st.size * (1.1 - st.z * 0.45)), 0, Math.PI * 2);
          ctx.fillStyle = st.color;
          ctx.globalAlpha = Math.min(0.9, 1.05 - st.z * 0.5);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 2 hành tinh cel-shaded mini quay trong lòng cổng (co dần cùng cổng khi EXIT)
      if (radius > 56) {
        const orbitSpin = direction === 'in' ? -tSec * 2.2 : tSec * 0.78;
        const p1Ang = -0.65 + orbitSpin;
        const p1x = cx + Math.cos(p1Ang) * radius * 0.6;
        const p1y = cy + Math.sin(p1Ang) * radius * 0.48;
        drawMiniRingedPlanet(
          ctx,
          p1x,
          p1y,
          Math.min(18, radius * 0.092),
          '#FB7185',
          '#BE123C',
          '#FDE68A',
          -0.32
        );

        const p2Ang = 2.45 + orbitSpin * 0.78;
        const p2x = cx + Math.cos(p2Ang) * radius * 0.64;
        const p2y = cy + Math.sin(p2Ang) * radius * 0.52;
        const p2r = Math.min(13, radius * 0.068);
        ctx.beginPath();
        ctx.arc(p2x, p2y, p2r, 0, Math.PI * 2);
        ctx.fillStyle = '#14B8A6';
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Lõi sáng tâm cổng
      const coreGrad = ctx.createRadialGradient(cx, cy, 3, cx, cy, Math.max(8, radius * 0.44));
      coreGrad.addColorStop(0, direction === 'in' ? 'rgba(255, 253, 249, 0.6)' : 'rgba(254, 249, 195, 0.35)');
      coreGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.16)');
      coreGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawStargateRim = (tSec, radius, intensity = 1, reverseSpin = false) => {
      if (radius < 5) return;
      const dir = reverseSpin ? -1 : 1;

      // 1. Vành plasma gợn sóng 2D màu đỏ Crimson có viền mực #261512
      ctx.save();
      tracePortalWavyCircle(
        ctx,
        cx,
        cy,
        radius + Math.min(12, radius * 0.14 + 3) * intensity,
        Math.min(6.5, radius * 0.055 + 1.5) * intensity,
        10,
        tSec * 3.1 * dir
      );
      ctx.fillStyle = '#E31E24';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.min(3.2, Math.max(1.5, radius * 0.03));
      ctx.stroke();

      // 2. Vành năng lượng vàng rực bên trong
      tracePortalWavyCircle(
        ctx,
        cx,
        cy,
        radius + Math.min(5, radius * 0.06 + 1.5) * intensity,
        Math.min(3.6, radius * 0.03 + 1) * intensity,
        12,
        -tSec * 3.9 * dir
      );
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.min(2.4, Math.max(1.2, radius * 0.02));
      ctx.stroke();

      // 3. Viền cắt sát miệng cổng màu Sky sáng + viền mực sắc nét
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.min(4.2, Math.max(1.8, radius * 0.04));
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.min(2.4, Math.max(1.2, radius * 0.025));
      ctx.stroke();
      ctx.restore();

      if (radius < 22) return;

      // 4. Vòng thiên văn Astrolabe quay bên ngoài cổng
      const astroR = radius + Math.min(28, radius * 0.22) * intensity;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tSec * (reverseSpin ? -1.45 : 0.58));

      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, astroR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.88)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);

      for (let q = 0; q < 4; q += 1) {
        const baseA = (q * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(0, 0, astroR + 7, baseA - 0.32, baseA + 0.32);
        ctx.strokeStyle = q % 2 === 0 ? '#E31E24' : '#14B8A6';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, astroR + 7, baseA - 0.32, baseA + 0.32);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      for (let q = 0; q < 4; q += 1) {
        const ang = (q * Math.PI) / 2 + Math.PI / 4;
        const nx = Math.cos(ang) * astroR;
        const ny = Math.sin(ang) * astroR;
        drawComicStar(ctx, nx, ny, 9.5, q % 2 === 0 ? '#FACC15' : '#FFFDF9', INK, 1.8, -tSec * 1.15 * dir);
      }
      ctx.restore();

      // 5. Vòng khắc độ la bàn nhỏ quay ngược chiều
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tSec * (reverseSpin ? 1.85 : -0.8));
      const tickR = radius + Math.min(19, radius * 0.15) * intensity;
      for (let i = 0; i < 24; i += 1) {
        const ang = (i / 24) * Math.PI * 2;
        const len = i % 3 === 0 ? 7 : 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * tickR, Math.sin(ang) * tickR);
        ctx.lineTo(Math.cos(ang) * (tickR + len), Math.sin(ang) * (tickR + len));
        ctx.strokeStyle = i % 3 === 0 ? '#FDE68A' : 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = i % 3 === 0 ? 2 : 1.2;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();

      // 6. Tia sét năng lượng 2D cel-shaded bẻ góc chạy quanh mép cổng
      if (radius > 55) {
        const boltBucket = Math.floor(tSec * 9);
        for (let b = 0; b < 4; b += 1) {
          const baseAng = (b * Math.PI) / 2 + boltBucket * 0.57 + tSec * 0.78 * dir;
          const rStart = radius + 6 * intensity;
          const rMid1 = radius + 24 * intensity + ((b + boltBucket) % 3) * 6;
          const rMid2 = radius + 14 * intensity;
          const rEnd = radius + 34 * intensity;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(baseAng) * rStart, cy + Math.sin(baseAng) * rStart);
          ctx.lineTo(cx + Math.cos(baseAng + 0.14) * rMid1, cy + Math.sin(baseAng + 0.14) * rMid1);
          ctx.lineTo(cx + Math.cos(baseAng + 0.24) * rMid2, cy + Math.sin(baseAng + 0.24) * rMid2);
          ctx.lineTo(cx + Math.cos(baseAng + 0.36) * rEnd, cy + Math.sin(baseAng + 0.36) * rEnd);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4.6;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.strokeStyle = b % 2 === 0 ? '#38BDF8' : '#FEF08A';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const drawShockwaves = () => {
      for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = shockwaves[i];
        sw.r += (sw.maxR - sw.r) * sw.speed + 4.5;
        sw.alpha *= 0.91;
        if (sw.alpha < 0.03) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = sw.width;
        ctx.stroke();
        ctx.restore();
      }
    };

    // =========================================================================
    // VÒNG LẶP ENTER: MỞ CỔNG LAN VŨ TRỤ ĐEN PHỦ KÍN TOÀN BỘ HEADER + NAV + MAIN
    // =========================================================================
    const tickEnter = (elapsed, tSec) => {
      if (elapsed >= ENTER_SWITCH_MS && !switchedRef.current) {
        triggerSwitch();
      }

      if (ctx) {
        ctx.clearRect(0, 0, W, H);

        if (elapsed < ENTER_SWALLOW_END_MS) {
          let veilAlpha;
          if (elapsed < ENTER_RIFT_END_MS) {
            veilAlpha = easeOutQuart(elapsed / ENTER_RIFT_END_MS) * 0.44;
          } else if (elapsed < ENTER_PORTAL_OPEN_MS) {
            const p = (elapsed - ENTER_RIFT_END_MS) / (ENTER_PORTAL_OPEN_MS - ENTER_RIFT_END_MS);
            veilAlpha = 0.44 + easeOutExpo(p) * 0.24;
          } else if (elapsed < ENTER_CHARGE_END_MS) {
            veilAlpha = 0.68;
          } else {
            const p = (elapsed - ENTER_CHARGE_END_MS) / (ENTER_SWALLOW_END_MS - ENTER_CHARGE_END_MS);
            veilAlpha = 0.68 + easeInCubic(p) * 0.32;
          }

          ctx.fillStyle = `rgba(9, 16, 34, ${veilAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);

          // Tia năng lượng 2D bắn từ nút Quiz vào tâm màn hình
          if (elapsed < ENTER_RIFT_END_MS && originDist > 36) {
            const beamP = easeOutQuart(clamp01(elapsed / 320));
            const headX = originX + (cx - originX) * beamP;
            const headY = originY + (cy - originY) * beamP;
            const tailP = Math.max(0, beamP - 0.45);
            const tailX = originX + (cx - originX) * tailP;
            const tailY = originY + (cy - originY) * tailP;
            const ctrlX = (originX + cx) * 0.5;
            const ctrlY = Math.min(originY, cy) - 55;

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, headX, headY);
            ctx.strokeStyle = INK;
            ctx.lineWidth = 10;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.strokeStyle = '#E31E24';
            ctx.lineWidth = 6.5;
            ctx.stroke();

            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 2.8;
            ctx.stroke();

            drawComicStar(ctx, headX, headY, 15, '#FEF08A', INK, 2, tSec * 8);
            ctx.restore();
          }

          let currentR;
          let warpSpeed = 0.011;
          let rimIntensity = 1;

          if (elapsed < ENTER_RIFT_END_MS) {
            const p = clamp01(elapsed / ENTER_RIFT_END_MS);
            currentR = easeOutExpo(p) * 44;

            const slashW = easeOutExpo(p) * portalBaseR * 1.45;
            const slashH = Math.max(3, (1 - p * 0.45) * 18);
            ctx.save();
            ctx.translate(cx, cy);
            ctx.beginPath();
            ctx.moveTo(-slashW, 0);
            ctx.quadraticCurveTo(0, -slashH, slashW, 0);
            ctx.quadraticCurveTo(0, slashH, -slashW, 0);
            ctx.closePath();
            ctx.fillStyle = '#FFFDF9';
            ctx.fill();
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2.2;
            ctx.stroke();
            ctx.restore();
          } else if (elapsed < ENTER_PORTAL_OPEN_MS) {
            if (!openShockFired) {
              openShockFired = true;
              shockwaves.push(
                { r: 34, maxR: portalBaseR * 2.25, alpha: 0.92, color: '#FACC15', width: 5, speed: 0.085 },
                { r: 22, maxR: portalBaseR * 1.75, alpha: 0.85, color: '#E31E24', width: 3.5, speed: 0.072 }
              );
            }
            const p = clamp01((elapsed - ENTER_RIFT_END_MS) / (ENTER_PORTAL_OPEN_MS - ENTER_RIFT_END_MS));
            currentR = 44 + easeOutExpo(p) * (portalBaseR - 44);
            warpSpeed = 0.015 + p * 0.012;
          } else if (elapsed < ENTER_CHARGE_END_MS) {
            if (!chargeShockFired) {
              chargeShockFired = true;
              shockwaves.push({
                r: portalBaseR * 1.1,
                maxR: portalBaseR * 2.4,
                alpha: 0.78,
                color: '#38BDF8',
                width: 4,
                speed: 0.08,
              });
            }
            const p = clamp01((elapsed - ENTER_PORTAL_OPEN_MS) / (ENTER_CHARGE_END_MS - ENTER_PORTAL_OPEN_MS));
            const squeeze = Math.sin(p * Math.PI) * 14;
            currentR = portalBaseR - squeeze;
            warpSpeed = 0.028 + p * 0.025;
            rimIntensity = 1 + p * 0.35;
          } else {
            if (!swallowShockFired) {
              swallowShockFired = true;
              shockwaves.push({
                r: portalBaseR,
                maxR: maxRadius * 1.08,
                alpha: 0.95,
                color: '#FACC15',
                width: 7,
                speed: 0.14,
              });
            }
            const p = clamp01((elapsed - ENTER_CHARGE_END_MS) / (ENTER_SWALLOW_END_MS - ENTER_CHARGE_END_MS));
            currentR = portalBaseR + easeInCubic(p) * (maxRadius - portalBaseR);
            warpSpeed = 0.055 + p * 0.08;
            rimIntensity = 1.35 + p * 0.5;
          }

          if (elapsed >= ENTER_RIFT_END_MS && elapsed < ENTER_CHARGE_END_MS + 90) {
            const pullP = clamp01((elapsed - ENTER_RIFT_END_MS) / (ENTER_CHARGE_END_MS - ENTER_RIFT_END_MS));
            for (let i = 0; i < vortexParticles.length; i += 1) {
              const vp = vortexParticles[i];
              vp.angle += vp.speed * (1 + pullP * 1.4);
              const curDist = Math.max(currentR * 0.92, vp.dist * (1 - pullP * 0.62));
              const px = cx + Math.cos(vp.angle) * curDist;
              const py = cy + Math.sin(vp.angle) * curDist;

              ctx.beginPath();
              ctx.arc(px, py, vp.size, 0, Math.PI * 2);
              ctx.fillStyle = vp.color;
              ctx.fill();
              ctx.strokeStyle = INK;
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }
          }

          if (currentR > 6) {
            drawStargateRim(tSec, currentR, rimIntensity, false);
            drawPortalInterior(tSec, currentR, warpSpeed, 'out', false);
          }

          // Tên lửa 2D cel-shaded bay lướt chéo qua cổng
          if (elapsed >= 720 && elapsed <= 1700) {
            const rp = clamp01((elapsed - 720) / 960);
            const easedR = easeInOutCubic(rp);
            const rStartX = cx - portalBaseR * 1.48;
            const rStartY = cy + portalBaseR * 0.85;
            const rEndX = cx + portalBaseR * 1.58;
            const rEndY = cy - portalBaseR * 0.95;
            const rCtrlX = cx - portalBaseR * 0.12;
            const rCtrlY = cy - portalBaseR * 0.58;

            const inv = 1 - easedR;
            const rx = inv * inv * rStartX + 2 * inv * easedR * rCtrlX + easedR * easedR * rEndX;
            const ry = inv * inv * rStartY + 2 * inv * easedR * rCtrlY + easedR * easedR * rEndY;

            const dx = 2 * inv * (rCtrlX - rStartX) + 2 * easedR * (rEndX - rCtrlX);
            const dy = 2 * inv * (rCtrlY - rStartY) + 2 * easedR * (rEndY - rCtrlY);
            const rAngle = Math.atan2(dy, dx);

            const trailStart = Math.max(0, easedR - 0.34);
            ctx.save();
            ctx.beginPath();
            for (let step = 0; step <= 14; step += 1) {
              const tt = trailStart + ((easedR - trailStart) * step) / 14;
              const ti = 1 - tt;
              const tx = ti * ti * rStartX + 2 * ti * tt * rCtrlX + tt * tt * rEndX;
              const ty = ti * ti * rStartY + 2 * ti * tt * rCtrlY + tt * tt * rEndY;
              if (step === 0) ctx.moveTo(tx, ty);
              else ctx.lineTo(tx, ty);
            }
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.82)';
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 253, 249, 0.92)';
            ctx.lineWidth = 2.4;
            ctx.stroke();
            ctx.restore();

            drawCanvasRocket(ctx, rx, ry, rAngle, 1.08);
          }

          drawShockwaves();
        } else {
          // ACT 4 ENTER: Iris mở toang để lộ toàn bộ app đã hóa thành vũ trụ đen (Header + Sidebar + QuizStage)
          const irisP = clamp01((elapsed - ENTER_SWALLOW_END_MS) / (ENTER_TOTAL_MS - ENTER_SWALLOW_END_MS));
          const easedIris = easeOutExpo(irisP);
          const irisR = easedIris * maxRadius;

          const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
          bgGrad.addColorStop(0, '#091022');
          bgGrad.addColorStop(0.55, '#101B36');
          bgGrad.addColorStop(1, '#162447');
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, W, H);

          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (irisP < 0.94) {
            const rimAlpha = 1 - irisP * 0.92;
            ctx.save();
            ctx.globalAlpha = rimAlpha;

            ctx.beginPath();
            ctx.arc(cx, cy, irisR + 8, 0, Math.PI * 2);
            ctx.strokeStyle = '#E31E24';
            ctx.lineWidth = Math.max(4, 15 * (1 - irisP));
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, irisR + 2, 0, Math.PI * 2);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = Math.max(2, 7 * (1 - irisP));
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2.6;
            ctx.stroke();
            ctx.restore();

            for (let i = 0; i < burstStars.length; i += 1) {
              const bs = burstStars[i];
              const dist = irisR + 18 + easedIris * 120 * bs.speed;
              const bx = cx + Math.cos(bs.ang) * dist;
              const by = cy + Math.sin(bs.ang) * dist;
              const sz = bs.size * (1 - irisP * 0.65);
              if (sz > 1.5 && bx > -40 && bx < W + 40 && by > -40 && by < H + 40) {
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - irisP * 1.05);
                drawComicStar(ctx, bx, by, sz, bs.color, INK, 1.5, bs.ang + tSec * bs.spin);
                ctx.restore();
              }
            }
          }
        }
      }

      if (mascotRef.current) {
        let mOpacity;
        let mScale = 0.25;
        let mY = 26;
        let mRot = -6;

        if (elapsed >= ENTER_RIFT_END_MS && elapsed < ENTER_PORTAL_OPEN_MS) {
          const p = clamp01((elapsed - ENTER_RIFT_END_MS) / (ENTER_PORTAL_OPEN_MS - ENTER_RIFT_END_MS));
          const ep = easeOutExpo(p);
          mOpacity = Math.min(1, p * 2.2);
          mScale = 0.28 + ep * 0.76;
          mY = (1 - ep) * 26 + Math.sin(tSec * 6.5) * 3;
          mRot = (1 - ep) * -8 + Math.sin(tSec * 4.5) * 2;
        } else if (elapsed >= ENTER_PORTAL_OPEN_MS && elapsed < ENTER_CHARGE_END_MS) {
          const p = clamp01((elapsed - ENTER_PORTAL_OPEN_MS) / (ENTER_CHARGE_END_MS - ENTER_PORTAL_OPEN_MS));
          mOpacity = 1;
          mScale = 1.04 - Math.sin(p * Math.PI) * 0.08;
          mY = Math.sin(p * Math.PI) * 8;
          mRot = Math.sin(elapsed * 0.035) * 2.5;
        } else if (elapsed >= ENTER_CHARGE_END_MS && elapsed < ENTER_SWALLOW_END_MS) {
          const p = clamp01((elapsed - ENTER_CHARGE_END_MS) / (ENTER_SWALLOW_END_MS - ENTER_CHARGE_END_MS));
          const ep = easeInCubic(p);
          mOpacity = Math.max(0, 1 - p * 1.45);
          mScale = 1.04 + ep * 0.65;
          mY = -ep * 70;
          mRot = ep * 6;
        } else {
          mOpacity = 0;
        }

        mascotRef.current.style.opacity = String(mOpacity);
        mascotRef.current.style.transform = `translate3d(-50%, calc(-50% + ${mY.toFixed(1)}px), 0) scale(${mScale.toFixed(3)}) rotate(${mRot.toFixed(1)}deg)`;
      }

      return elapsed >= ENTER_TOTAL_MS;
    };

    // =========================================================================
    // VÒNG LẶP EXIT: HỐ HÚT KHÔNG GIAN 2D BÓC & HÚT TOÀN BỘ BÓNG TỐI VỀ TRẮNG
    // =========================================================================
    const tickExit = (elapsed, tSec) => {
      if (elapsed >= EXIT_SWITCH_MS && !switchedRef.current) {
        triggerSwitch();
      }

      if (ctx) {
        ctx.clearRect(0, 0, W, H);

        if (elapsed < EXIT_VORTEX_MS) {
          // ACT 1 EXIT (0 -> 370ms): Xoáy hút 2D mở ra giữa không gian tối,
          // lớp màn midnight đặc dần đạt 100% đúng lúc chuẩn bị bóc màu đen của Header & Sidebar
          const p = clamp01(elapsed / EXIT_VORTEX_MS);
          const veilAlpha = easeInCubic(p);

          ctx.fillStyle = `rgba(9, 16, 34, ${veilAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);

          // Các dải bóng tối & sao từ 4 cạnh (Header, Sidebar, viền phải/dưới) bắt đầu bị kéo vào tâm
          for (let i = 0; i < suctionRibbons.length; i += 1) {
            const rb = suctionRibbons[i];
            const headDist = maxRadius * (1.05 - p * 0.58);
            const tailDist = headDist + rb.tailLen * (0.6 + p * 0.8);
            const ang = rb.ang - tSec * 1.25;
            const hx = cx + Math.cos(ang) * headDist;
            const hy = cy + Math.sin(ang) * headDist;
            const tx = cx + Math.cos(ang + rb.curve * 0.35) * tailDist;
            const ty = cy + Math.sin(ang + rb.curve * 0.35) * tailDist;
            const mx = (hx + tx) * 0.5 + Math.cos(ang + Math.PI / 2) * 28 * rb.curve;
            const my = (hy + ty) * 0.5 + Math.sin(ang + Math.PI / 2) * 28 * rb.curve;

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.quadraticCurveTo(mx, my, hx, hy);
            ctx.strokeStyle = rb.color;
            ctx.globalAlpha = 0.25 + p * 0.65;
            ctx.lineWidth = rb.width;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
          }

          // Vòng xoáy hút trung tâm bừng mở
          const vortexR = easeOutExpo(p) * (portalBaseR * 0.78);
          if (vortexR > 6) {
            drawStargateRim(tSec, vortexR, 1.05, true);
            drawPortalInterior(tSec, vortexR, 0.042, 'in', false);
          }
        } else if (elapsed < EXIT_SUCTION_END_MS) {
          // ACT 2 EXIT (370 -> 1220ms): MÀN VŨ TRỤ ĐEN CO RÚT TỪ 4 GÓC VÀO TÂM!
          // Ngoài vòng darkR hoàn toàn trong suốt -> Header TRẮNG, Sidebar TRẮNG và Trang TRẮNG lộ dần từ mép vào trong!
          const p = clamp01((elapsed - EXIT_VORTEX_MS) / (EXIT_SUCTION_END_MS - EXIT_VORTEX_MS));
          const easedCollapse = easeInOutCubic(p);
          const darkR = Math.max(0, maxRadius * (1 - easedCollapse));

          // 1. Dải bóng tối & tia năng lượng đang bị bóc khỏi phần Header/Sidebar TRẮNG lao ngược vào mép cổng đang co
          if (darkR > 10) {
            for (let i = 0; i < suctionRibbons.length; i += 1) {
              const rb = suctionRibbons[i];
              const ang = rb.ang - tSec * (1.8 + p * 2.6);
              const startR = darkR + rb.tailLen * (1.15 - p * 0.45);
              const endR = Math.max(0, darkR - 14);
              const sx = cx + Math.cos(ang + rb.curve * 0.5) * startR;
              const sy = cy + Math.sin(ang + rb.curve * 0.5) * startR;
              const ex = cx + Math.cos(ang) * endR;
              const ey = cy + Math.sin(ang) * endR;
              const mx =
                cx +
                Math.cos(ang + rb.curve * 0.28) * ((startR + endR) * 0.5);
              const my =
                cy +
                Math.sin(ang + rb.curve * 0.28) * ((startR + endR) * 0.5);

              ctx.save();
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(mx, my, ex, ey);
              ctx.strokeStyle = rb.color;
              ctx.globalAlpha = Math.max(0.18, 0.9 - p * 0.4);
              ctx.lineWidth = rb.width * (1.1 - p * 0.35);
              ctx.lineCap = 'round';
              ctx.stroke();
              ctx.restore();
            }

            // 2. Viền cổng 2D cel-shaded bóc bóng tối ngay sát biên giới giữa vùng ĐEN (trong) và vùng TRẮNG (ngoài)
            if (darkR < maxRadius * 0.98) {
              drawStargateRim(tSec, darkR, 0.95 + (1 - p) * 0.25, true);
            }

            // 3. Lòng vũ trụ đen đang bị hút xoáy vào trong
            drawPortalInterior(tSec, darkR, 0.055 + p * 0.075, 'in', true);

            // 4. Tên lửa 2D quay đầu lao hút vào lõi cổng trong nửa đầu pha co rút
            if (p < 0.72 && darkR > 48) {
              const rp = p / 0.72;
              const spiralAng = -0.5 - rp * 3.8;
              const spiralR = darkR * 0.76 * (1 - rp * 0.78);
              const rx = cx + Math.cos(spiralAng) * spiralR;
              const ry = cy + Math.sin(spiralAng) * spiralR;
              drawCanvasRocket(ctx, rx, ry, spiralAng - Math.PI * 0.68, Math.max(0.32, 1 - rp * 0.68));
            }
          }
        } else {
          // ACT 3 EXIT (1220 -> 1620ms): CỔNG KHÉP HẲN -> BÙNG NGÔI SAO 4 CÁNH TRÊN NỀN TRẮNG TINH!
          if (!exitSnapFired) {
            exitSnapFired = true;
            shockwaves.push(
              { r: 8, maxR: portalBaseR * 1.45, alpha: 0.9, color: '#E31E24', width: 4.5, speed: 0.14 },
              { r: 4, maxR: portalBaseR * 1.05, alpha: 0.85, color: '#FACC15', width: 3.5, speed: 0.17 }
            );
          }

          const snapP = clamp01((elapsed - EXIT_SUCTION_END_MS) / (EXIT_TOTAL_MS - EXIT_SUCTION_END_MS));
          const easedSnap = easeOutExpo(snapP);

          drawShockwaves();

          // Ngôi sao 4 cánh tâm cổng lóe lên rồi thu gọn biến mất sạch sẽ
          const starScale = snapP < 0.25 ? snapP / 0.25 : 1 - (snapP - 0.25) / 0.75;
          if (starScale > 0.02) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, starScale);
            drawComicStar(ctx, cx, cy, 42 * starScale, '#FACC15', INK, 2.2, tSec * 3.5);
            drawComicStar(ctx, cx, cy, 20 * starScale, '#FFFDF9', null, 0, -tSec * 4.5);
            ctx.restore();
          }

          // 24 ngôi sao nhỏ lấp lánh bật nhẹ khi cổng khép
          for (let i = 0; i < 24; i += 1) {
            const bs = burstStars[i];
            const dist = 16 + easedSnap * 145 * bs.speed;
            const bx = cx + Math.cos(bs.ang) * dist;
            const by = cy + Math.sin(bs.ang) * dist;
            const sz = bs.size * 0.85 * (1 - snapP);
            if (sz > 1.2) {
              ctx.save();
              ctx.globalAlpha = Math.max(0, 1 - snapP * 1.1);
              drawComicStar(ctx, bx, by, sz, bs.color, INK, 1.4, bs.ang + tSec * bs.spin);
              ctx.restore();
            }
          }
        }
      }

      // Phi hành gia Chibi vẫy tay thu nhỏ hút vào tâm cổng rồi biến mất trước khi cổng khép
      if (mascotRef.current) {
        let mOpacity = 0;
        let mScale = 0.85;
        let mRot = 0;
        if (elapsed < EXIT_VORTEX_MS) {
          const p = clamp01(elapsed / EXIT_VORTEX_MS);
          mOpacity = easeOutQuart(p);
          mScale = 0.45 + easeOutExpo(p) * 0.45;
          mRot = (1 - p) * 10;
        } else if (elapsed < EXIT_SUCTION_END_MS - 120) {
          const p = clamp01((elapsed - EXIT_VORTEX_MS) / (EXIT_SUCTION_END_MS - 120 - EXIT_VORTEX_MS));
          const ep = easeInCubic(p);
          mOpacity = Math.max(0, 1 - p * 1.15);
          mScale = Math.max(0.05, 0.9 * (1 - ep));
          mRot = ep * -240;
        }
        mascotRef.current.style.opacity = String(mOpacity);
        mascotRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${mScale.toFixed(3)}) rotate(${mRot.toFixed(1)}deg)`;
      }

      return elapsed >= EXIT_TOTAL_MS;
    };

    const tick = (now) => {
      const elapsed = now - startTime;
      const tSec = elapsed / 1000;
      const done = mode === 'exit' ? tickExit(elapsed, tSec) : tickEnter(elapsed, tSec);

      if (done) {
        triggerComplete();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mode, originPoint, onSwitchView, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={
        mode === 'exit'
          ? 'Đang đóng cổng không gian và trở về giao diện chính'
          : `Đang mở cổng không gian bài kiểm tra ${title}`
      }
      className="fixed inset-0 z-[70] overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="w-full h-full block pointer-events-none" />

      {/* Phi hành gia Chibi xuất hiện giữa lòng Cổng Không Gian 2D */}
      <div
        ref={mascotRef}
        style={{
          left: '50%',
          top: '50%',
          opacity: 0,
          willChange: 'transform, opacity',
        }}
        className="pointer-events-none absolute w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center"
      >
        <img
          src={astronautImg}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-contain drop-shadow-[0_14px_24px_rgba(4,9,24,0.65)]"
        />
      </div>

      {/* Nút bỏ qua nhanh (hiển thị khi mở cổng vào Quiz; khi thoát bấm ESC để bỏ qua ngay) */}
      {mode === 'enter' && (
        <button
          type="button"
          onClick={() => {
            if (onSwitchView) onSwitchView();
            if (onComplete) onComplete();
          }}
          className="absolute bottom-5 right-5 h-9 px-3.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700/80 text-xs font-bold inline-flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
        >
          <span>Bỏ qua</span>
          <span className="material-symbols-outlined text-[16px]">fast_forward</span>
        </button>
      )}
    </div>
  );
}
