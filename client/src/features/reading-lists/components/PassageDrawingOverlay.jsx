import React, { useState, useEffect, useRef } from 'react';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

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
      if (current.length >= 2) segments.push(current);
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) segments.push(current);
  return { changed, segments };
}

/**
 * Lớp phủ vẽ ghi chú (Khung / Bút / Gôm + màu & độ dày nét) đặt trên bài đọc văn bản.
 * Khi drawActive = false: pointer-events-none để chọn chữ, click từ vựng, highlight hoạt động bình thường.
 */
export default function PassageDrawingOverlay({
  drawActive = false,
  hidden = false,
  drawTool = 'freehand',
  drawColor = '#dc2626',
  drawStrokeWidth = 3,
  annotations = [],
  onAddAnnotation,
  onRemoveAnnotation,
  onReplaceAnnotations,
  onPushHistory,
}) {
  const [draft, setDraft] = useState(null);
  const [eraserCursor, setEraserCursor] = useState(null);
  const drawingRef = useRef(null);
  const annotationsRef = useRef(annotations);

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  useEffect(() => {
    if (!drawActive || hidden) {
      drawingRef.current = null;
      setDraft(null);
      setEraserCursor(null);
    }
  }, [drawActive, hidden]);

  useEffect(() => {
    if (drawTool !== 'eraser') setEraserCursor(null);
  }, [drawTool]);

  if (hidden) return null;

  const getNormalizedPoint = (e, el) => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
      rect,
    };
  };

  const applyEraseAt = (pt) => {
    if (!onReplaceAnnotations) return;
    const radiusPx = 14;
    const rx = radiusPx / Math.max(1, pt.rect.width);
    const ry = radiusPx / Math.max(1, pt.rect.height);

    const list = annotationsRef.current || [];
    let anyChanged = false;
    const nextList = [];

    for (const item of list) {
      if (item.type === 'image-stroke' && Array.isArray(item.points)) {
        const { changed, segments } = eraseStrokePart(item.points, pt.x, pt.y, rx, ry);
        if (!changed) {
          nextList.push(item);
        } else {
          anyChanged = true;
          segments.forEach((seg, segIdx) => {
            nextList.push({
              ...item,
              id:
                segIdx === 0
                  ? item.id
                  : `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              points: seg,
            });
          });
        }
      } else if (item.type === 'image-rect') {
        const hit =
          pt.x >= item.x - rx * 0.5 &&
          pt.x <= item.x + item.w + rx * 0.5 &&
          pt.y >= item.y - ry * 0.5 &&
          pt.y <= item.y + item.h + ry * 0.5;
        if (hit) anyChanged = true;
        else nextList.push(item);
      } else {
        nextList.push(item);
      }
    }

    if (anyChanged) {
      if (drawingRef.current?.type === 'eraser') drawingRef.current.didErase = true;
      annotationsRef.current = nextList;
      onReplaceAnnotations(nextList, { skipHistory: true });
    }
  };

  const handlePointerDown = (e) => {
    if (!drawActive) return;
    if (drawTool !== 'eraser' && e.detail >= 2 && e.target?.closest?.('[data-note-id]')) return;
    if (e.button !== undefined && e.button !== 0) return;

    const pt = getNormalizedPoint(e, e.currentTarget);
    if (!pt) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (drawTool === 'eraser') {
      drawingRef.current = {
        type: 'eraser',
        before: JSON.parse(JSON.stringify(annotationsRef.current || [])),
        didErase: false,
      };
      setEraserCursor({ x: pt.x, y: pt.y });
      applyEraseAt(pt);
      return;
    }

    if (drawTool === 'rect') {
      const next = {
        type: 'image-rect',
        imageIndex: 0,
        color: drawColor,
        strokeWidth: drawStrokeWidth,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      };
      drawingRef.current = next;
      setDraft(next);
    } else {
      const startPt = [Number(pt.x.toFixed(4)), Number(pt.y.toFixed(4))];
      const next = {
        type: 'image-stroke',
        imageIndex: 0,
        color: drawColor,
        strokeWidth: drawStrokeWidth,
        startPoint: startPt,
        points: [startPt],
      };
      drawingRef.current = next;
      setDraft(next);
    }
  };

  const handlePointerMove = (e) => {
    if (!drawActive) return;
    if (drawTool === 'eraser') {
      const pt = getNormalizedPoint(e, e.currentTarget);
      if (pt) {
        setEraserCursor({ x: pt.x, y: pt.y });
        if (drawingRef.current?.type === 'eraser') applyEraseAt(pt);
      }
      return;
    }

    const current = drawingRef.current;
    if (!current) return;
    const pt = getNormalizedPoint(e, e.currentTarget);
    if (!pt) return;

    if (current.type === 'image-rect') {
      const x = Math.min(current.startX, pt.x);
      const y = Math.min(current.startY, pt.y);
      const w = Math.abs(pt.x - current.startX);
      const h = Math.abs(pt.y - current.startY);
      const next = { ...current, x, y, w, h };
      drawingRef.current = next;
      setDraft(next);
    } else if (current.type === 'image-stroke') {
      if (e.shiftKey && current.startPoint) {
        const [sx, sy] = current.startPoint;
        let ex = pt.x;
        let ey = pt.y;
        const dxPx = (ex - sx) * pt.rect.width;
        const dyPx = (ey - sy) * pt.rect.height;
        const angleDeg = Math.abs((Math.atan2(dyPx, dxPx) * 180) / Math.PI);
        if (angleDeg <= 8 || angleDeg >= 172) ey = sy;
        else if (Math.abs(angleDeg - 90) <= 8) ex = sx;
        const endPt = [Number(ex.toFixed(4)), Number(ey.toFixed(4))];
        const next = { ...current, points: [current.startPoint, endPt] };
        drawingRef.current = next;
        setDraft(next);
        return;
      }

      const last = current.points[current.points.length - 1];
      const dx = pt.x - last[0];
      const dy = pt.y - last[1];
      if (dx * dx + dy * dy < 0.000015) return;
      const next = {
        ...current,
        points: [...current.points, [Number(pt.x.toFixed(4)), Number(pt.y.toFixed(4))]],
      };
      drawingRef.current = next;
      setDraft(next);
    }
  };

  const finishDrawing = () => {
    const current = drawingRef.current;
    drawingRef.current = null;
    setDraft(null);
    if (!current || !drawActive) return;

    if (current.type === 'eraser') {
      if (current.didErase && onPushHistory) onPushHistory(current.before || []);
      return;
    }

    if (current.type === 'image-rect') {
      if (current.w < 0.012 || current.h < 0.008) return;
      onAddAnnotation?.({
        type: 'image-rect',
        imageIndex: 0,
        color: current.color,
        strokeWidth: current.strokeWidth,
        x: Number(current.x.toFixed(4)),
        y: Number(current.y.toFixed(4)),
        w: Number(current.w.toFixed(4)),
        h: Number(current.h.toFixed(4)),
      });
    } else if (current.type === 'image-stroke') {
      if (current.points.length < 2) return;
      const first = current.points[0];
      const last = current.points[current.points.length - 1];
      const spanDist = Math.hypot(last[0] - first[0], last[1] - first[1]);
      if (current.points.length === 2 && spanDist < 0.008) return;
      onAddAnnotation?.({
        type: 'image-stroke',
        imageIndex: 0,
        color: current.color,
        strokeWidth: current.strokeWidth,
        points: densifyPoints(current.points, 0.012),
      });
    }
  };

  const rects = (annotations || []).filter((a) => a.type === 'image-rect');
  const strokes = (annotations || []).filter((a) => a.type === 'image-stroke' && Array.isArray(a.points));
  const pointsToSvgAttr = (pts = []) =>
    pts.map(([px, py]) => `${(px * 100).toFixed(2)},${(py * 100).toFixed(2)}`).join(' ');

  if (!drawActive && rects.length === 0 && strokes.length === 0) return null;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrawing}
      onPointerCancel={finishDrawing}
      onPointerLeave={() => setEraserCursor(null)}
      className={`absolute inset-0 z-10 ${
        drawActive
          ? drawTool === 'eraser'
            ? 'pointer-events-auto cursor-none touch-none select-none'
            : 'pointer-events-auto cursor-crosshair touch-none select-none'
          : 'pointer-events-none'
      }`}
    >
      {(strokes.length > 0 || (draft && draft.type === 'image-stroke')) && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {strokes.map((s) => {
            const strokeColor = s.color || '#dc2626';
            const strokeW = Number(s.strokeWidth) || 3;
            const strokeOpacity = strokeW >= 9 ? 0.45 : 1;
            const canClick = drawActive && drawTool !== 'eraser';
            return (
              <polyline
                key={s.id}
                data-note-id={String(s.id)}
                points={pointsToSvgAttr(s.points)}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeOpacity={strokeOpacity}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className={canClick ? 'pointer-events-auto cursor-pointer hover:opacity-80' : 'pointer-events-none'}
                onDoubleClick={(e) => {
                  if (!canClick) return;
                  e.stopPropagation();
                  onRemoveAnnotation?.(s.id);
                }}
              >
                <title>Ghi chú (nhấn đúp khi đang bật Vẽ để xóa)</title>
              </polyline>
            );
          })}
          {draft && draft.type === 'image-stroke' && (
            <polyline
              points={pointsToSvgAttr(draft.points)}
              fill="none"
              stroke={draft.color || '#dc2626'}
              strokeWidth={Number(draft.strokeWidth) || 3}
              strokeOpacity={Number(draft.strokeWidth) >= 9 ? 0.45 : 1}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}

      {rects.map((r) => {
        const rectColor = r.color || '#dc2626';
        const rectBorderW = Math.max(1.5, Math.min(4, Number(r.strokeWidth) || 2));
        const canClick = drawActive && drawTool !== 'eraser';
        return (
          <div
            key={r.id}
            data-note-id={String(r.id)}
            onDoubleClick={(e) => {
              if (!canClick) return;
              e.stopPropagation();
              onRemoveAnnotation?.(r.id);
            }}
            title="Khung ghi chú (nhấn đúp khi đang bật Vẽ để xóa)"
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
              canClick ? 'pointer-events-auto hover:opacity-85 cursor-pointer' : 'pointer-events-none'
            }`}
          />
        );
      })}

      {draft && draft.type === 'image-rect' && (
        <div
          style={{
            left: `${draft.x * 100}%`,
            top: `${draft.y * 100}%`,
            width: `${draft.w * 100}%`,
            height: `${draft.h * 100}%`,
            borderColor: draft.color || '#dc2626',
            borderWidth: `${Math.max(1.5, Math.min(4, Number(draft.strokeWidth) || 2))}px`,
            backgroundColor: `${draft.color || '#dc2626'}24`,
          }}
          className="absolute rounded-md border-dashed pointer-events-none"
        />
      )}

      {drawActive && drawTool === 'eraser' && eraserCursor && (
        <div
          style={{
            left: `${eraserCursor.x * 100}%`,
            top: `${eraserCursor.y * 100}%`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-rose-500 bg-rose-500/15 shadow-xs z-20"
        />
      )}
    </div>
  );
}
