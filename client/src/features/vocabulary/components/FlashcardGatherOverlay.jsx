import React, { useEffect, useRef, useState, useMemo } from 'react';

const MAX_VISUAL_CARDS = 12;
const GATHER_END_MS = 920;
const CHARGE_END_MS = 1030;
const TOTAL_DURATION_MS = 1480;

const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);

const getPosShort = (vocab) => {
  const pos = (vocab?.pos || vocab?.forms?.[0]?.pos || '').toLowerCase();
  switch (pos) {
    case 'n':
    case 'noun':
      return { label: 'Noun', cls: 'bg-blue-100 text-blue-700 border-blue-200' };
    case 'v':
    case 'verb':
      return { label: 'Verb', cls: 'bg-red-100 text-red-700 border-red-200' };
    case 'adj':
    case 'adjective':
      return { label: 'Adj', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
    case 'adv':
    case 'adverb':
      return { label: 'Adv', cls: 'bg-purple-100 text-purple-700 border-purple-200' };
    case 'phrasal_verb':
    case 'phrasal verb':
      return { label: 'Phrasal', cls: 'bg-teal-100 text-teal-800 border-teal-200' };
    case 'idiom':
    case 'idioms':
      return { label: 'Idiom', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'collocation':
    case 'collocations':
      return { label: 'Collocation', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
    default:
      return null;
  }
};

/**
 * FlashcardGatherOverlay (Overdrive: Cơn lốc bài 3D + Sóng hạt Crimson)
 *
 * Choreography (~1.48s):
 *  0–920ms   : Toàn bộ thẻ từ (cả đang hiển thị & ngoài màn hình) nhấc bổng 3D,
 *              bay xoáy theo đường cong Bézier kèm vệt sáng vào bộ thẻ trung tâm;
 *              xấp bài dày dần và bộ đếm nhảy 1 → N từ.
 *  920–1030ms: Nhịp nén năng lượng (anticipation) trên bộ thẻ.
 * 1030–1480ms: Sóng xung kích + 64 hạt ánh sáng Crimson bùng nổ trên Canvas 2D,
 *              đồng thời bộ thẻ lật 3D 180° và mở rộng mượt thành cửa sổ Flashcard.
 */
export default function FlashcardGatherOverlay({
  snapshots = [],
  words = [],
  title = 'Luyện Flashcard',
  targetRect = null,
  onComplete,
  onCancel,
}) {
  const canvasRef = useRef(null);
  const cardRefs = useRef([]);
  const deckGroupRef = useRef(null);
  const deckFlipRef = useRef(null);
  const sheenRef = useRef(null);
  const auraRef = useRef(null);
  const completedRef = useRef(false);

  const totalCount = Math.max(words.length, snapshots.length, 1);
  const [landedCount, setLandedCount] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState('Đang thu gom bộ thẻ...');

  // ESC để hủy ngay lập tức ngay cả khi đang chạy hiệu ứng
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onCancel) onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCancel]);

  // Xây dựng danh sách thẻ tham gia cơn lốc 3D (kết hợp DOM thực + thẻ sinh thêm từ danh sách)
  const flightCards = useMemo(() => {
    if (!targetRect) return [];
    const W = targetRect.width;
    const H = targetRect.height;
    const cx = W / 2;
    const cy = H / 2;
    const deckW = Math.min(340, Math.max(260, W * 0.3));
    const deckH = 205;

    const items = [];
    const usedWords = new Set();

    // 1. Thẻ đang hiển thị trên màn hình: bắt đầu đúng tọa độ DOM thực
    snapshots.slice(0, MAX_VISUAL_CARDS).forEach((snap, idx) => {
      const clean = (snap.word || '').trim().toLowerCase();
      if (clean) usedWords.add(clean);
      const matchedVocab = words.find(
        (w) => (w.word || '').trim().toLowerCase() === clean
      );
      const startW = Math.min(snap.rect.width, W - 40);
      const startH = Math.min(snap.rect.height, 175);
      items.push({
        id: snap.id || `dom-${idx}`,
        word: snap.word || matchedVocab?.word || '',
        phonetic: snap.phonetic || matchedVocab?.phonetic || '',
        meaning: snap.meaning || matchedVocab?.meaning || '',
        posMeta: getPosShort(matchedVocab),
        startX: snap.rect.left - targetRect.left + startW / 2,
        startY: snap.rect.top - targetRect.top + startH / 2,
        startW,
        startH,
        fromDom: true,
      });
    });

    // 2. Các thẻ còn lại trong danh sách (nằm dưới vùng cuộn): bay vút từ dưới lên nhập xoáy
    const remaining = words.filter(
      (w) => !usedWords.has((w.word || '').trim().toLowerCase())
    );
    const slotsLeft = Math.max(0, MAX_VISUAL_CARDS - items.length);
    const extras = remaining.slice(0, slotsLeft);

    extras.forEach((vocab, idx) => {
      const spreadRatio =
        extras.length === 1 ? 0.5 : idx / Math.max(1, extras.length - 1);
      const laneX = W * (0.14 + spreadRatio * 0.72);
      const jitterX = (idx % 2 === 0 ? -1 : 1) * (24 + (idx % 3) * 18);
      const spawnY = H + 75 + (idx % 3) * 44;
      items.push({
        id: vocab.id || `extra-${idx}`,
        word: vocab.word || '',
        phonetic: vocab.phonetic || '',
        meaning: vocab.meaning || vocab.forms?.[0]?.meaning || '',
        posMeta: getPosShort(vocab),
        startX: Math.max(120, Math.min(W - 120, laneX + jitterX)),
        startY: spawnY,
        startW: Math.min(460, W * 0.52),
        startH: 140,
        fromDom: false,
      });
    });

    // Tính quỹ đạo cong Bézier 3D & lịch phóng cho từng thẻ
    const count = items.length;
    return items.map((item, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const delay = count <= 1 ? 30 : 35 + (idx / (count - 1)) * 355;
      const duration = Math.min(520, GATHER_END_MS - delay);

      const midX = (item.startX + cx) * 0.5;
      const midY = (item.startY + cy) * 0.5;
      const swirlRadius = Math.min(240, Math.max(115, W * 0.17)) + (idx % 3) * 34;

      const ctrlX = midX + side * swirlRadius;
      const ctrlY = midY - (item.fromDom ? 80 : 120) - (idx % 2) * 35;

      return {
        ...item,
        index: idx,
        side,
        delay,
        duration: Math.max(360, duration),
        ctrlX,
        ctrlY,
        endX: cx,
        endY: cy - Math.min(idx, 5) * 2.2,
        endScaleX: deckW / Math.max(item.startW, 1),
        endScaleY: deckH / Math.max(item.startH, 1),
        endRotZ: (idx - (count - 1) / 2) * 1.15,
        deckW,
        deckH,
      };
    });
  }, [snapshots, words, targetRect]);

  const firstVocab = words[0] || null;
  const firstPosMeta = useMemo(() => getPosShort(firstVocab), [firstVocab]);

  useEffect(() => {
    completedRef.current = false;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (onComplete) onComplete();
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !targetRect || flightCards.length === 0) {
      const t = setTimeout(finish, prefersReduced ? 150 : 260);
      return () => clearTimeout(t);
    }

    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = targetRect.width;
    const H = targetRect.height;
    const cx = W / 2;
    const cy = H / 2;
    const deckW = flightCards[0]?.deckW || 320;
    const deckH = flightCards[0]?.deckH || 205;

    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const particles = [];
    const rings = [];
    const landedFlags = new Array(flightCards.length).fill(false);
    let currentLanded = 0;
    let impactPulse = 0;
    let burstTriggered = false;
    let lastShownCount = 0;
    let rafId = null;
    const startTime = performance.now();

    const spawnTrailSpark = (x, y, vx, vy) => {
      if (particles.length > 180) return;
      const palette = ['#E31E24', '#FB7185', '#FDA4AF', '#F59E0B'];
      particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: vx * -0.06 + (Math.random() - 0.5) * 1.4,
        vy: vy * -0.06 + (Math.random() - 0.5) * 1.4,
        size: 1.8 + Math.random() * 2.4,
        alpha: 0.72,
        decay: 0.032 + Math.random() * 0.02,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: 'dot',
        rot: 0,
        vRot: 0,
        drag: 0.94,
        gravity: 0.02,
      });
    };

    const spawnLandingRipple = (strength = 1) => {
      rings.push({
        r: Math.min(deckW, deckH) * 0.44,
        maxR: Math.min(W, H) * (0.28 + strength * 0.06),
        alpha: 0.34 * strength,
        lineWidth: 2,
        color: '#E31E24',
        speed: 0.085,
      });
    };

    const spawnClimaxBurst = () => {
      // 3 vòng sóng xung kích đồng tâm
      rings.push(
        {
          r: 72,
          maxR: Math.max(W, H) * 0.58,
          alpha: 0.82,
          lineWidth: 4.5,
          color: '#E31E24',
          speed: 0.068,
        },
        {
          r: 56,
          maxR: Math.max(W, H) * 0.46,
          alpha: 0.65,
          lineWidth: 2.5,
          color: '#FB7185',
          speed: 0.082,
        },
        {
          r: 40,
          maxR: Math.max(W, H) * 0.35,
          alpha: 0.55,
          lineWidth: 1.8,
          color: '#F59E0B',
          speed: 0.095,
        }
      );

      // 64 hạt ánh sáng & mảnh kim cương Crimson bung ra từ 4 cạnh bộ thẻ
      const colors = ['#E31E24', '#DC2626', '#FB7185', '#FDA4AF', '#F59E0B', '#FFFFFF'];
      for (let i = 0; i < 64; i += 1) {
        const angle = (Math.PI * 2 * i) / 64 + (Math.random() - 0.5) * 0.25;
        const speed = 4.2 + Math.random() * 10.5;
        const edgeX = cx + Math.cos(angle) * (deckW * 0.42);
        const edgeY = cy + Math.sin(angle) * (deckH * 0.42);
        const shapeRoll = Math.random();
        particles.push({
          x: edgeX,
          y: edgeY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.9,
          size: shapeRoll > 0.65 ? 4.5 + Math.random() * 4.5 : 2.2 + Math.random() * 3.4,
          alpha: 0.96,
          decay: 0.017 + Math.random() * 0.014,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: shapeRoll > 0.52 ? 'diamond' : shapeRoll > 0.22 ? 'streak' : 'dot',
          rot: angle,
          vRot: (Math.random() - 0.5) * 0.18,
          drag: 0.935,
          gravity: 0.08,
        });
      }
    };

    const tick = (now) => {
      const elapsed = now - startTime;

      // 1. Cập nhật ánh sáng nền tỏa trung tâm (spotlight aura)
      if (auraRef.current) {
        let auraOpacity = Math.min(1, elapsed / 320);
        let auraScale = 0.82 + Math.min(1, elapsed / 700) * 0.22;
        if (elapsed > CHARGE_END_MS) {
          const burstP = Math.min(1, (elapsed - CHARGE_END_MS) / 380);
          auraScale = 1.04 + easeOutExpo(burstP) * 0.42;
          auraOpacity = Math.max(0.15, 1 - burstP * 0.72);
        }
        auraRef.current.style.opacity = String(auraOpacity);
        auraRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${auraScale})`;
      }

      // 2. Cập nhật từng lá bài bay theo quỹ đạo 3D Bézier
      flightCards.forEach((card, idx) => {
        const el = cardRefs.current[idx];
        if (!el) return;

        if (elapsed < card.delay) {
          if (card.fromDom) {
            el.style.opacity = '1';
            el.style.transform = `translate3d(${card.startX - card.startW / 2}px, ${
              card.startY - card.startH / 2
            }px, 0) scale(1)`;
          } else {
            el.style.opacity = '0';
          }
          return;
        }

        const rawT = Math.min(1, (elapsed - card.delay) / card.duration);

        // Ẩn lá bài bay khi bộ thẻ đã bắt đầu lật 3D
        if (elapsed >= CHARGE_END_MS + 30) {
          el.style.opacity = '0';
          return;
        }

        if (rawT < 1) {
          const p = easeInOutCubic(rawT);
          const inv = 1 - p;

          // Vị trí trên đường cong Bézier bậc 2
          const x =
            inv * inv * card.startX +
            2 * inv * p * card.ctrlX +
            p * p * card.endX;
          const y =
            inv * inv * card.startY +
            2 * inv * p * card.ctrlY +
            p * p * card.endY;

          // Đạo hàm (vận tốc) để nghiêng bài 3D theo hướng gió
          const vx =
            2 * inv * (card.ctrlX - card.startX) + 2 * p * (card.endX - card.ctrlX);
          const vy =
            2 * inv * (card.ctrlY - card.startY) + 2 * p * (card.endY - card.ctrlY);

          const arcPeak = Math.sin(p * Math.PI);
          const scaleX = 1 + (card.endScaleX - 1) * easeOutExpo(rawT);
          const scaleY = 1 + (card.endScaleY - 1) * easeOutExpo(rawT);
          const rotZ = card.side * arcPeak * 18 + p * card.endRotZ;
          const rotY = card.side * arcPeak * 34;
          const rotX = arcPeak * 24 + (1 - arcPeak) * (p * 8);
          const liftZ = arcPeak * 120;
          const opacity = card.fromDom ? 1 : Math.min(1, rawT * 4.5);

          el.style.opacity = String(opacity);
          el.style.transform = `translate3d(${x - card.startW / 2}px, ${
            y - card.startH / 2
          }px, ${liftZ}px) rotateX(${rotX}deg) rotateY(${rotY}deg) rotateZ(${rotZ}deg) scale(${scaleX}, ${scaleY})`;

          // Sinh vệt hạt sáng trong lúc bay
          if (rawT > 0.08 && rawT < 0.88 && Math.random() < 0.55) {
            spawnTrailSpark(x, y, vx * 0.03, vy * 0.03);
          }
        } else {
          // Vừa chạm vào bộ thẻ trung tâm!
          if (!landedFlags[idx]) {
            landedFlags[idx] = true;
            currentLanded += 1;
            impactPulse = 1;
            spawnLandingRipple(0.85);

            const mappedCount = Math.min(
              totalCount,
              Math.max(
                1,
                Math.round((currentLanded / flightCards.length) * totalCount)
              )
            );
            if (mappedCount !== lastShownCount) {
              lastShownCount = mappedCount;
              setLandedCount(mappedCount);
            }
          }

          // Nằm gọn dưới mặt bộ thẻ chính như lớp giấy xếp chồng
          const stackIdx = Math.min(idx, 5);
          const stackOffsetY = (5 - stackIdx) * 2.2;
          const fadeIntoDeck =
            elapsed > GATHER_END_MS
              ? Math.max(0, 1 - (elapsed - GATHER_END_MS) / 110)
              : 0.72;
          el.style.opacity = String(fadeIntoDeck);
          el.style.transform = `translate3d(${card.endX - card.startW / 2}px, ${
            card.endY - card.startH / 2 + stackOffsetY
          }px, 0) rotateZ(${card.endRotZ}deg) scale(${card.endScaleX}, ${card.endScaleY})`;
        }
      });

      // 3. Cập nhật Bộ thẻ 3D trung tâm (xấp bài -> nhịp nén -> BÙNG NỔ & LẬT 180°)
      impactPulse *= 0.86;
      if (deckGroupRef.current && deckFlipRef.current) {
        if (elapsed < GATHER_END_MS) {
          const introP = easeOutExpo(Math.min(1, elapsed / 260));
          const bump = 1 + impactPulse * 0.055;
          const scale = (0.76 + introP * 0.24) * bump;
          const tiltX = 12 - impactPulse * 6;
          deckGroupRef.current.style.opacity = String(introP);
          deckGroupRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${scale})`;
          deckFlipRef.current.style.transform = `rotateX(${tiltX}deg) rotateY(0deg)`;
        } else if (elapsed < CHARGE_END_MS) {
          // Nhịp nén năng lượng (Anticipation)
          if (lastShownCount < totalCount) {
            lastShownCount = totalCount;
            setLandedCount(totalCount);
            setPhaseLabel('Sẵn sàng mở bộ thẻ!');
          }
          const chargeP = (elapsed - GATHER_END_MS) / (CHARGE_END_MS - GATHER_END_MS);
          const squeeze = 1 - Math.sin(chargeP * Math.PI) * 0.065;
          deckGroupRef.current.style.opacity = '1';
          deckGroupRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${squeeze})`;
          deckFlipRef.current.style.transform = `rotateX(${10 - chargeP * 10}deg) rotateY(0deg)`;
        } else {
          // CLIMAX: Bùng nổ sóng hạt + Lật 3D 180° + Nở rộng thành cửa sổ Flashcard
          if (!burstTriggered) {
            burstTriggered = true;
            setLandedCount(totalCount);
            spawnClimaxBurst();
          }

          const climaxP = Math.min(
            1,
            (elapsed - CHARGE_END_MS) / (TOTAL_DURATION_MS - CHARGE_END_MS)
          );
          const flipAngle = easeOutQuint(Math.min(1, climaxP * 1.14)) * 180;

          // Phóng to đồng tỷ lệ (giữ nét chữ sắc nét, không bị kéo méo) khi lật 3D 180°
          const expandP = easeOutExpo(climaxP);
          const curScale = 1 + expandP * 0.28;

          // Mờ nhẹ ở 16% cuối để bàn giao mượt mà sang FlashcardStage
          const handoffFade = climaxP > 0.84 ? 1 - (climaxP - 0.84) / 0.16 : 1;

          deckGroupRef.current.style.opacity = String(Math.max(0, handoffFade));
          deckGroupRef.current.style.transform = `translate3d(-50%, -50%, 0) scale(${curScale})`;
          deckFlipRef.current.style.transform = `rotateX(0deg) rotateY(${flipAngle}deg)`;

          // Vệt ánh sáng quét chéo qua mặt thẻ sau khi lật qua 90°
          if (sheenRef.current && flipAngle > 85) {
            const sheenP = Math.min(1, (flipAngle - 85) / 95);
            sheenRef.current.style.opacity = String(Math.sin(sheenP * Math.PI) * 0.85);
            sheenRef.current.style.transform = `translateX(${-120 + sheenP * 260}%) skewX(-22deg)`;
          }
        }
      }

      // 4. Vẽ Canvas 2D: sóng xung kích đồng tâm + vệt hạt + vụ nổ kim cương Crimson
      if (ctx) {
        ctx.clearRect(0, 0, W, H);

        // Vòng sóng xung kích
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const rg = rings[i];
          rg.r += (rg.maxR - rg.r) * rg.speed + 2.4;
          rg.alpha *= 0.915;
          if (rg.alpha < 0.015 || rg.r >= rg.maxR) {
            rings.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, rg.r, 0, Math.PI * 2);
          ctx.strokeStyle = rg.color;
          ctx.globalAlpha = rg.alpha;
          ctx.lineWidth = rg.lineWidth * (0.4 + rg.alpha * 0.8);
          ctx.stroke();
          ctx.restore();
        }

        // Hạt ánh sáng & kim cương
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const pt = particles[i];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vx *= pt.drag;
          pt.vy = pt.vy * pt.drag + pt.gravity;
          pt.rot += pt.vRot;
          pt.alpha -= pt.decay;

          if (pt.alpha <= 0.01) {
            particles.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.max(0, pt.alpha);
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;

          if (pt.shape === 'diamond') {
            const s = pt.size;
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(s * 0.65, 0);
            ctx.lineTo(0, s);
            ctx.lineTo(-s * 0.65, 0);
            ctx.closePath();
            ctx.fill();
          } else if (pt.shape === 'streak') {
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(-pt.size * 1.4, -pt.size * 0.32, pt.size * 2.8, pt.size * 0.64, 2);
            } else {
              ctx.rect(-pt.size * 1.4, -pt.size * 0.32, pt.size * 2.8, pt.size * 0.64);
            }
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (elapsed < TOTAL_DURATION_MS) {
        rafId = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [flightCards, targetRect, totalCount, onComplete]);

  if (!targetRect) return null;

  const deckW = flightCards[0]?.deckW || 320;
  const deckH = flightCards[0]?.deckH || 205;
  const stackThickness = Math.min(5, Math.max(1, landedCount));

  return (
    <div
      className="fixed z-30 pointer-events-none overflow-hidden select-none"
      style={{
        left: `${targetRect.left}px`,
        top: `${targetRect.top}px`,
        width: `${targetRect.width}px`,
        height: `${targetRect.height}px`,
        perspective: '1350px',
        perspectiveOrigin: '50% 50%',
      }}
      aria-hidden="true"
    >
      {/* Nền khí quyển làm nổi khối 3D mà vẫn giữ tông sáng sạch của DOL Academic */}
      <div
        ref={auraRef}
        className="absolute left-1/2 top-1/2 rounded-full pointer-events-none"
        style={{
          width: `${Math.min(760, targetRect.width * 0.85)}px`,
          height: `${Math.min(520, targetRect.height * 0.85)}px`,
          background:
            'radial-gradient(circle, rgba(227,30,36,0.14) 0%, rgba(251,113,133,0.06) 42%, rgba(248,250,252,0) 72%)',
          transform: 'translate3d(-50%, -50%, 0) scale(0.82)',
          opacity: 0,
          willChange: 'transform, opacity',
        }}
      />

      {/* Lớp Canvas 2D cho vệt sáng, vòng sóng xung kích & vụ nổ 64 hạt Crimson */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
      />

      {/* Các lá bài từ vựng bay xoáy 3D vào trung tâm */}
      <div
        className="absolute inset-0 pointer-events-none z-10"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {flightCards.map((card, idx) => (
          <div
            key={card.id}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: `${card.startW}px`,
              height: `${card.startH}px`,
              zIndex: flightCards.length - idx + 1,
              opacity: card.fromDom ? 1 : 0,
              willChange: 'transform, opacity',
              backfaceVisibility: 'hidden',
              boxShadow:
                '0 18px 36px -12px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(227, 30, 36, 0.14)',
            }}
            className="rounded-3xl bg-white overflow-hidden px-6 py-5 flex items-center justify-between gap-4"
          >
            {/* Dải nhấn mỏng Crimson ở mép trên lá bài */}
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#c41b26] via-[#E31E24] to-[#fb7185]" />

            <div className="flex flex-col gap-1.5 min-w-0">
              {card.posMeta && (
                <span
                  className={`self-start px-2 py-0.5 rounded-full text-[10px] font-bold border ${card.posMeta.cls}`}
                >
                  {card.posMeta.label}
                </span>
              )}
              <span className="font-headline text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                {card.word}
              </span>
              {card.phonetic && (
                <span className="text-xs font-mono text-slate-400 truncate">
                  {card.phonetic}
                </span>
              )}
            </div>

            {card.meaning && (
              <div className="hidden sm:flex items-center gap-2 max-w-[44%] min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold font-mono shrink-0">
                  VI
                </span>
                <span className="text-sm font-semibold text-slate-700 truncate">
                  {card.meaning}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bộ thẻ 3D trung tâm (hội tụ -> nén -> lật 180° mở cửa sổ Flashcard) */}
      <div
        ref={deckGroupRef}
        className="absolute left-1/2 top-1/2 z-30"
        style={{
          width: `${deckW}px`,
          height: `${deckH}px`,
          transform: 'translate3d(-50%, -50%, 0) scale(0.76)',
          opacity: 0,
          perspective: '1200px',
          willChange: 'transform, opacity',
        }}
      >
        {/* Các lớp mép giấy tạo độ dày 3D của xấp thẻ */}
        {Array.from({ length: stackThickness }).map((_, layerIdx) => (
          <div
            key={layerIdx}
            className="absolute inset-0 rounded-3xl bg-white border border-slate-200/90"
            style={{
              transform: `translate3d(0, ${(layerIdx + 1) * 3.5}px, ${-(layerIdx + 1) * 4}px) scale(${
                1 - (layerIdx + 1) * 0.016
              })`,
              opacity: Math.max(0.25, 0.85 - layerIdx * 0.14),
              boxShadow: '0 8px 20px -6px rgba(15,23,42,0.1)',
            }}
          />
        ))}

        {/* Thẻ lật 3D 2 mặt (Mặt lưng Crimson -> lật 180° ra Mặt trước Flashcard) */}
        <div
          ref={deckFlipRef}
          className="relative w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          {/* MẶT LƯNG BỘ THẺ (Crimson Academic Deck + Bộ đếm 1 → N từ) */}
          <div
            className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#b91c1c] via-[#d91d28] to-[#e31e24] text-white border border-red-400/50 p-6 flex flex-col justify-between overflow-hidden"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              boxShadow:
                '0 24px 50px -14px rgba(185, 28, 28, 0.42), inset 0 1px 0 rgba(255,255,255,0.28)',
            }}
          >
            {/* Vòng tròn đồng tâm thương hiệu Lexicon */}
            <svg
              className="absolute -right-10 -bottom-10 w-56 h-56 opacity-20 pointer-events-none"
              viewBox="0 0 200 200"
            >
              <circle cx="100" cy="100" r="30" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="100" cy="100" r="56" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">style</span>
                </span>
                <span className="text-xs font-bold tracking-wide uppercase text-white/90">
                  Flashcard Deck
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/20 border border-white/30 text-xs font-extrabold tabular-nums">
                {landedCount} / {totalCount} từ
              </span>
            </div>

            <div className="relative z-10 flex flex-col gap-1">
              <p className="font-headline text-lg font-extrabold leading-tight truncate">
                {title}
              </p>
              <p className="text-xs text-red-100/90 font-medium">{phaseLabel}</p>
            </div>
          </div>

          {/* MẶT TRƯỚC KHI LẬT 180° (Chuyển mượt sang thẻ từ #1) */}
          <div
            className="absolute inset-0 rounded-3xl bg-white border border-slate-200/90 p-6 flex flex-col justify-center items-center text-center gap-2 overflow-hidden"
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              boxShadow: '0 24px 54px -14px rgba(15, 23, 42, 0.16)',
            }}
          >
            {/* Vệt sáng quét chéo mặt thẻ khi vừa mở */}
            <div
              ref={sheenRef}
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-red-100/70 to-transparent opacity-0"
              style={{ willChange: 'transform, opacity' }}
            />

            {firstPosMeta && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${firstPosMeta.cls}`}
              >
                {firstPosMeta.label}
              </span>
            )}
            <span className="font-headline text-2xl font-extrabold text-slate-900 tracking-tight truncate max-w-full">
              {firstVocab?.word || title}
            </span>
            {firstVocab?.phonetic && (
              <span className="text-xs font-mono text-slate-400">
                {firstVocab.phonetic}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
