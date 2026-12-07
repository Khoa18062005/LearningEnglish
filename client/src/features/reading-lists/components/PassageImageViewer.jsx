import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Chia nhỏ các đoạn thẳng dài thành các điểm đều nhau để cục gôm có thể tẩy mượt một phần của đường thẳng (vẽ bằng Shift).
 */
function densifyPoints(points = [], maxStep = 0.008) {
  if (!Array.isArray(points) || points.length < 2) return points || [];
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(dist / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([
        Number((x1 + (x2 - x1) * t).toFixed(4)),
        Number((y1 + (y2 - y1) * t).toFixed(4)),
      ]);
    }
  }
  return out;
}

/**
 * Tẩy một phần nét vẽ tự do quanh điểm (cx, cy) với bán kính chuẩn hóa (rx, ry).
 * Trả về mảng các đoạn nét còn lại (có thể tách 1 nét thành 2 đoạn nếu tẩy ở giữa).
 */
function eraseStrokePart(points, cx, cy, rx, ry) {
  const dense = densifyPoints(points, 0.006);
  const segments = [];
  let current = [];
  let changed = false;

  for (const pt of dense) {
    const nx = (pt[0] - cx) / rx;
    const ny = (pt[1] - cy) / ry;
    if (nx * nx + ny * ny <= 1) {
      changed = true;
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }
  return { changed, segments };
}

/**
 * PassageImageViewer: Hiển thị bài đọc dạng hình ảnh (TOEIC vé, hóa đơn, chụp màn hình)
 * - Nhận điều khiển Zoom & Công cụ vẽ (Khung / Bút / Gôm) từ thanh tiêu đề bài đọc (không che nội dung ảnh).
 * - Giữ Shift khi dùng Bút để vẽ đường thẳng (tự căn ngang/dọc khi gần 0° hoặc 90°).
 * - Dùng Cục gôm để tẩy một phần đường vẽ hoặc xóa khung.
 */
export default function PassageImageViewer({
  images = [],
  inlineZoom = 1,
  drawTool = 'rect',
  normalDrawActive = false,
  drawColor = '#dc2626',
  drawStrokeWidth = 3,
  freeAnnotations = [],
  onAddFreeAnnotation,
  onRemoveFreeAnnotation,
  onReplaceFreeAnnotations,
  onPushFreeHistory,
  lightboxRequest = null,
  evidenceByQuestion = {},
  armedEvidence = null,
  focusedEvidence = null,
  questionLabels = {},
  onAddEvidenceHighlight,
  onRemoveEvidenceHighlight,
  onReplaceEvidenceHighlights,
  onPushEvidenceHistory,
}) {
  const [draftAnnotation, setDraftAnnotation] = useState(null);
  const [eraserCursor, setEraserCursor] = useState(null); // { imageIndex, x, y }
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [zoom, setZoom] = useState(1);

  const containerRef = useRef(null);
  const drawingRef = useRef(null);
  const activeSpansRef = useRef([]);

  const activeEvidenceQid = armedEvidence?.questionId || focusedEvidence?.questionId || null;
  const activeSpans = activeEvidenceQid ? evidenceByQuestion?.[activeEvidenceQid] || [] : [];
  const activeLabel = activeEvidenceQid ? questionLabels?.[activeEvidenceQid] : null;
  const isEvidenceMode = Boolean(activeEvidenceQid);
  const isDrawingEnabled = isEvidenceMode || normalDrawActive;
  const visibleSpans = isEvidenceMode ? activeSpans : freeAnnotations;

  useEffect(() => {
    activeSpansRef.current = visibleSpans;
  }, [visibleSpans]);

  // Mở Lightbox khi người dùng bấm nút Toàn màn hình trên thanh tiêu đề
  useEffect(() => {
    if (!lightboxRequest?.key) return;
    setLightboxIdx(Math.min(lightboxRequest.index || 0, Math.max(0, images.length - 1)));
    setZoom(1);
  }, [lightboxRequest?.key, lightboxRequest?.index, images.length]);

  // Hủy nét đang vẽ dở nếu tắt chế độ vẽ / thoát chế độ dẫn chứng
  useEffect(() => {
    if (!isDrawingEnabled) {
      drawingRef.current = null;
      setDraftAnnotation(null);
      setEraserCursor(null);
    }
  }, [isDrawingEnabled]);

  useEffect(() => {
    if (drawTool !== 'eraser') {
      setEraserCursor(null);
    }
  }, [drawTool]);

  // Cuộn mượt tới dẫn chứng đầu tiên trên ảnh khi bấm "Xem dẫn chứng"
  useEffect(() => {
    if (!focusedEvidence?.questionId || !focusedEvidence?.pulseKey) return undefined;
    const timer = setTimeout(() => {
      const el = containerRef.current?.querySelector(
        `[data-evidence-qid="${focusedEvidence.questionId}"]`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [focusedEvidence?.questionId, focusedEvidence?.pulseKey]);

  useEffect(() => {
    if (lightboxIdx === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setLightboxIdx(null);
        setZoom(1);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setLightboxIdx((i) => (i + 1) % images.length);
        setZoom(1);
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIdx((i) => (i - 1 + images.length) % images.length);
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, images.length]);

  const getNormalizedPoint = (e, targetEl) => {
    const rect = targetEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
      rect,
    };
  };

  const applyEraseAt = (imageIndex, pt) => {
    if (isEvidenceMode) {
      if (!activeEvidenceQid || !onReplaceEvidenceHighlights) return;
    } else {
      if (!normalDrawActive || !onReplaceFreeAnnotations) return;
    }
    const radiusPx = 14;
    const rx = radiusPx / Math.max(1, pt.rect.width);
    const ry = radiusPx / Math.max(1, pt.rect.height);

    const spans = activeSpansRef.current || [];
    let anyChanged = false;
    const nextSpans = [];

    for (const span of spans) {
      if (Number(span.imageIndex) !== imageIndex) {
        nextSpans.push(span);
        continue;
      }

      if (span.type === 'image-stroke' && Array.isArray(span.points)) {
        const { changed, segments } = eraseStrokePart(span.points, pt.x, pt.y, rx, ry);
        if (!changed) {
          nextSpans.push(span);
        } else {
          anyChanged = true;
          segments.forEach((seg, segIdx) => {
            nextSpans.push({
              ...span,
              id: segIdx === 0 ? span.id : `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              points: seg,
            });
          });
        }
      } else if (span.type === 'image-rect') {
        const hitRect =
          pt.x >= span.x - rx * 0.5 &&
          pt.x <= span.x + span.w + rx * 0.5 &&
          pt.y >= span.y - ry * 0.5 &&
          pt.y <= span.y + span.h + ry * 0.5;
        if (hitRect) {
          anyChanged = true;
        } else {
          nextSpans.push(span);
        }
      } else {
        nextSpans.push(span);
      }
    }

    if (anyChanged) {
      if (drawingRef.current?.type === 'eraser') {
        drawingRef.current.didErase = true;
      }
      activeSpansRef.current = nextSpans;
      if (isEvidenceMode) {
        onReplaceEvidenceHighlights(activeEvidenceQid, nextSpans, { skipHistory: true });
      } else {
        onReplaceFreeAnnotations(nextSpans, { skipHistory: true });
      }
    }
  };

  const handlePointerDown = (e, imageIndex) => {
    if (!isDrawingEnabled) return;
    if (drawTool !== 'eraser' && e.detail >= 2 && e.target?.closest?.('[data-evidence-id]')) return;
    if (e.button !== undefined && e.button !== 0) return;

    const pt = getNormalizedPoint(e, e.currentTarget);
    if (!pt) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (drawTool === 'eraser') {
      drawingRef.current = {
        type: 'eraser',
        imageIndex,
        beforeSpans: JSON.parse(JSON.stringify(activeSpansRef.current || [])),
        didErase: false,
      };
      setEraserCursor({ imageIndex, x: pt.x, y: pt.y });
      applyEraseAt(imageIndex, pt);
      return;
    }

    if (isEvidenceMode && !onAddEvidenceHighlight) return;
    if (!isEvidenceMode && !onAddFreeAnnotation) return;

    const activeColor = isEvidenceMode ? '#047857' : drawColor;
    const activeWidth = isEvidenceMode ? 4 : drawStrokeWidth;

    if (drawTool === 'rect') {
      const draft = {
        type: 'image-rect',
        imageIndex,
        color: activeColor,
        strokeWidth: activeWidth,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      };
      drawingRef.current = draft;
      setDraftAnnotation(draft);
    } else {
      const startPt = [Number(pt.x.toFixed(4)), Number(pt.y.toFixed(4))];
      const draft = {
        type: 'image-stroke',
        imageIndex,
        color: activeColor,
        strokeWidth: activeWidth,
        startPoint: startPt,
        points: [startPt],
      };
      drawingRef.current = draft;
      setDraftAnnotation(draft);
    }
  };

  const handlePointerMove = (e, imageIndex) => {
    if (isDrawingEnabled && drawTool === 'eraser') {
      const pt = getNormalizedPoint(e, e.currentTarget);
      if (pt) {
        setEraserCursor({ imageIndex, x: pt.x, y: pt.y });
        if (drawingRef.current?.type === 'eraser' && drawingRef.current.imageIndex === imageIndex) {
          applyEraseAt(imageIndex, pt);
        }
      }
      return;
    }

    const current = drawingRef.current;
    if (!current || current.imageIndex !== imageIndex) return;

    const pt = getNormalizedPoint(e, e.currentTarget);
    if (!pt) return;

    if (current.type === 'image-rect') {
      const x = Math.min(current.startX, pt.x);
      const y = Math.min(current.startY, pt.y);
      const w = Math.abs(pt.x - current.startX);
      const h = Math.abs(pt.y - current.startY);
      const next = { ...current, x, y, w, h };
      drawingRef.current = next;
      setDraftAnnotation(next);
    } else if (current.type === 'image-stroke') {
      // Giữ Shift để vẽ đường thẳng hoàn hảo (tự căn ngang/dọc khi lệch < 8°)
      if (e.shiftKey && current.startPoint) {
        const [sx, sy] = current.startPoint;
        let ex = pt.x;
        let ey = pt.y;
        const dxPx = (ex - sx) * pt.rect.width;
        const dyPx = (ey - sy) * pt.rect.height;
        const angleDeg = Math.abs((Math.atan2(dyPx, dxPx) * 180) / Math.PI);
        if (angleDeg <= 8 || angleDeg >= 172) {
          ey = sy;
        } else if (Math.abs(angleDeg - 90) <= 8) {
          ex = sx;
        }
        const endPt = [Number(ex.toFixed(4)), Number(ey.toFixed(4))];
        const next = { ...current, points: [current.startPoint, endPt] };
        drawingRef.current = next;
        setDraftAnnotation(next);
        return;
      }

      const last = current.points[current.points.length - 1];
      const dx = pt.x - last[0];
      const dy = pt.y - last[1];
      if (dx * dx + dy * dy < 0.00002) return;
      const next = {
        ...current,
        points: [...current.points, [Number(pt.x.toFixed(4)), Number(pt.y.toFixed(4))]],
      };
      drawingRef.current = next;
      setDraftAnnotation(next);
    }
  };

  const finishDrawing = () => {
    const current = drawingRef.current;
    drawingRef.current = null;
    setDraftAnnotation(null);
    if (!current || !isDrawingEnabled) return;

    if (current.type === 'eraser') {
      if (current.didErase) {
        if (isEvidenceMode && activeEvidenceQid && onPushEvidenceHistory) {
          onPushEvidenceHistory(activeEvidenceQid, current.beforeSpans || []);
        } else if (!isEvidenceMode && onPushFreeHistory) {
          onPushFreeHistory(current.beforeSpans || []);
        }
      }
      return;
    }

    const commitShape = (shape) => {
      if (isEvidenceMode && activeEvidenceQid && onAddEvidenceHighlight) {
        onAddEvidenceHighlight(activeEvidenceQid, shape);
      } else if (!isEvidenceMode && onAddFreeAnnotation) {
        onAddFreeAnnotation(shape);
      }
    };

    if (current.type === 'image-rect') {
      if (current.w < 0.012 || current.h < 0.008) return;
      commitShape({
        type: 'image-rect',
        imageIndex: current.imageIndex,
        color: current.color,
        strokeWidth: current.strokeWidth,
        x: Number(current.x.toFixed(4)),
        y: Number(current.y.toFixed(4)),
        w: Number(current.w.toFixed(4)),
        h: Number(current.h.toFixed(4)),
      });
    } else if (current.type === 'image-stroke') {
      if (current.points.length < 2) return;
      // Kiểm tra độ dài nét vẽ để bỏ qua cú click nhầm
      const first = current.points[0];
      const last = current.points[current.points.length - 1];
      const spanDist = Math.hypot(last[0] - first[0], last[1] - first[1]);
      if (current.points.length === 2 && spanDist < 0.01) return;

      commitShape({
        type: 'image-stroke',
        imageIndex: current.imageIndex,
        color: current.color,
        strokeWidth: current.strokeWidth,
        points: densifyPoints(current.points, 0.012),
      });
    }
  };

  if (!Array.isArray(images) || images.length === 0) return null;

  const pointsToSvgAttr = (pts = []) =>
    pts.map(([px, py]) => `${(px * 100).toFixed(2)},${(py * 100).toFixed(2)}`).join(' ');

  const lightbox =
    lightboxIdx !== null ? (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[75] bg-slate-950/88 backdrop-blur-xs flex flex-col animate-in fade-in duration-150"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setLightboxIdx(null);
            setZoom(1);
          }
        }}
      >
        <div className="shrink-0 px-4 py-3 flex items-center justify-between gap-3 text-white">
          <span className="text-xs font-semibold text-slate-300">
            Ảnh {lightboxIdx + 1} / {images.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              title="Thu nhỏ"
            >
              <span className="material-symbols-outlined text-[18px]">zoom_out</span>
            </button>
            <span className="text-xs font-bold tabular-nums min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              title="Phóng to"
            >
              <span className="material-symbols-outlined text-[18px]">zoom_in</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLightboxIdx(null);
                setZoom(1);
              }}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors ml-1"
              title="Đóng (ESC)"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        </div>

        <div
          className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxIdx(null);
              setZoom(1);
            }
          }}
        >
          <img
            src={images[lightboxIdx]}
            alt={`Ảnh bài đọc ${lightboxIdx + 1}`}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="max-w-full max-h-[84vh] object-contain rounded-xl shadow-2xl transition-transform duration-150 bg-white"
          />
        </div>

        {images.length > 1 && (
          <div className="shrink-0 pb-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLightboxIdx((i) => (i - 1 + images.length) % images.length);
                setZoom(1);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              <span>Ảnh trước</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLightboxIdx((i) => (i + 1) % images.length);
                setZoom(1);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Ảnh sau</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>
        )}
      </div>
    ) : null;

  return (
    <div ref={containerRef} className="flex flex-col gap-3.5">
      {images.map((url, idx) => {
        const imageRects = visibleSpans.filter(
          (s) => s.type === 'image-rect' && Number(s.imageIndex) === idx
        );
        const imageStrokes = visibleSpans.filter(
          (s) => s.type === 'image-stroke' && Number(s.imageIndex) === idx && Array.isArray(s.points)
        );
        const showDraftHere = draftAnnotation && draftAnnotation.imageIndex === idx;
        const showEraserHere =
          isDrawingEnabled && drawTool === 'eraser' && eraserCursor && eraserCursor.imageIndex === idx;

        return (
          <div
            key={`${url}-${idx}`}
            className="relative rounded-2xl border border-slate-200/90 bg-slate-50/40 overflow-hidden shadow-2xs"
          >
            {/* Khung ảnh + lớp phủ vẽ/hiển thị dẫn chứng khớp đúng kích thước ảnh ở mọi mức zoom */}
            <div className="w-full overflow-auto bg-white">
              <div
                onPointerDown={(e) => handlePointerDown(e, idx)}
                onPointerMove={(e) => handlePointerMove(e, idx)}
                onPointerUp={finishDrawing}
                onPointerCancel={finishDrawing}
                onPointerLeave={() => {
                  if (eraserCursor?.imageIndex === idx) setEraserCursor(null);
                }}
                style={{
                  width: `${Math.round(inlineZoom * 100)}%`,
                  maxWidth: inlineZoom > 1 ? 'none' : '100%',
                }}
                className={`relative mx-auto transition-[width] duration-150 ${
                  isDrawingEnabled
                    ? drawTool === 'eraser'
                      ? 'cursor-none touch-none select-none'
                      : 'cursor-crosshair touch-none select-none'
                    : ''
                }`}
              >
                <img
                  src={url}
                  alt={`Ảnh bài đọc ${idx + 1}`}
                  className="w-full h-auto block object-contain select-none pointer-events-none"
                  draggable={false}
                  loading="lazy"
                />

                {/* Lớp hiển thị các nét vẽ tự do / đường thẳng (SVG viewBox 0..100, non-scaling-stroke) */}
                {(imageStrokes.length > 0 || (showDraftHere && draftAnnotation.type === 'image-stroke')) && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    {imageStrokes.map((s) => {
                      const strokeColor = isEvidenceMode ? '#047857' : s.color || '#dc2626';
                      const strokeW = isEvidenceMode ? 4 : Number(s.strokeWidth) || 3;
                      const strokeOpacity = !isEvidenceMode && strokeW >= 9 ? 0.45 : 1;
                      const canClickShape = isDrawingEnabled && drawTool !== 'eraser';
                      return (
                        <polyline
                          key={s.id}
                          data-evidence-qid={isEvidenceMode ? String(activeEvidenceQid) : undefined}
                          data-evidence-id={String(s.id)}
                          points={pointsToSvgAttr(s.points)}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={strokeW}
                          strokeOpacity={strokeOpacity}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                          className={canClickShape ? 'pointer-events-auto cursor-pointer hover:opacity-80' : 'pointer-events-none'}
                          onDoubleClick={(e) => {
                            if (!canClickShape) return;
                            e.stopPropagation();
                            if (isEvidenceMode) {
                              onRemoveEvidenceHighlight?.(activeEvidenceQid, s.id);
                            } else {
                              onRemoveFreeAnnotation?.(s.id);
                            }
                          }}
                        >
                          <title>
                            {isEvidenceMode
                              ? activeLabel
                                ? `Dẫn chứng Câu ${activeLabel} (nhấn đúp để xóa)`
                                : 'Dẫn chứng câu hỏi (nhấn đúp để xóa)'
                              : 'Ghi chú (nhấn đúp khi đang bật Vẽ để xóa)'}
                          </title>
                        </polyline>
                      );
                    })}
                    {showDraftHere && draftAnnotation.type === 'image-stroke' && (
                      <polyline
                        points={pointsToSvgAttr(draftAnnotation.points)}
                        fill="none"
                        stroke={draftAnnotation.color || '#047857'}
                        strokeWidth={Number(draftAnnotation.strokeWidth) || 4}
                        strokeOpacity={!isEvidenceMode && Number(draftAnnotation.strokeWidth) >= 9 ? 0.45 : 1}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>
                )}

                {/* Lớp hiển thị các khung chữ nhật */}
                {imageRects.map((r) => {
                  const rectColor = isEvidenceMode ? '#047857' : r.color || '#dc2626';
                  const rectBorderW = isEvidenceMode ? 2 : Math.max(1.5, Math.min(4, Number(r.strokeWidth) || 2));
                  const canClickShape = isDrawingEnabled && drawTool !== 'eraser';
                  return (
                    <div
                      key={r.id}
                      data-evidence-qid={isEvidenceMode ? String(activeEvidenceQid) : undefined}
                      data-evidence-id={String(r.id)}
                      onDoubleClick={(e) => {
                        if (!canClickShape) return;
                        e.stopPropagation();
                        if (isEvidenceMode) {
                          onRemoveEvidenceHighlight?.(activeEvidenceQid, r.id);
                        } else {
                          onRemoveFreeAnnotation?.(r.id);
                        }
                      }}
                      title={
                        isEvidenceMode
                          ? activeLabel
                            ? `Dẫn chứng Câu ${activeLabel} (nhấn đúp để xóa)`
                            : 'Dẫn chứng câu hỏi (nhấn đúp để xóa)'
                          : 'Khung ghi chú (nhấn đúp khi đang bật Vẽ để xóa)'
                      }
                      style={{
                        left: `${r.x * 100}%`,
                        top: `${r.y * 100}%`,
                        width: `${r.w * 100}%`,
                        height: `${r.h * 100}%`,
                        borderColor: rectColor,
                        borderWidth: `${rectBorderW}px`,
                        backgroundColor: `${rectColor}26`,
                      }}
                      className={`absolute rounded-md border-solid transition-opacity ${
                        canClickShape ? 'hover:opacity-85 cursor-pointer' : 'pointer-events-none'
                      }`}
                    >
                      {isEvidenceMode && activeLabel && (
                        <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold leading-none shadow-xs pointer-events-none whitespace-nowrap">
                          Câu {activeLabel}
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Khung chữ nhật đang kéo dở */}
                {showDraftHere && draftAnnotation.type === 'image-rect' && (
                  <div
                    style={{
                      left: `${draftAnnotation.x * 100}%`,
                      top: `${draftAnnotation.y * 100}%`,
                      width: `${draftAnnotation.w * 100}%`,
                      height: `${draftAnnotation.h * 100}%`,
                      borderColor: draftAnnotation.color || '#047857',
                      borderWidth: `${isEvidenceMode ? 2 : Math.max(1.5, Math.min(4, Number(draftAnnotation.strokeWidth) || 2))}px`,
                      backgroundColor: `${draftAnnotation.color || '#047857'}24`,
                    }}
                    className="absolute rounded-md border-dashed pointer-events-none"
                  />
                )}

                {/* Vòng tròn hiển thị đầu cục gôm theo con trỏ chuột */}
                {showEraserHere && (
                  <div
                    style={{
                      left: `${eraserCursor.x * 100}%`,
                      top: `${eraserCursor.y * 100}%`,
                    }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-rose-500 bg-rose-500/15 shadow-xs z-20"
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}

      {lightbox && (typeof document !== 'undefined' ? createPortal(lightbox, document.body) : lightbox)}
    </div>
  );
}
