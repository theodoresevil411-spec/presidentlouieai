import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { WBElement, WBView } from '../types';
import { BASE_VIEW, WORLD_H, WORLD_W, drawBoard, getTransform, hitTest, makeId, screenToWorld, worldToScreen } from '../lib/whiteboard';

export type WBTool = 'pen' | 'highlighter' | 'eraser' | 'text' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'hand';
export interface WBAction { type: 'add' | 'remove' | 'clear'; el?: WBElement; id?: string }

interface Props {
  elements: WBElement[];
  view?: WBView;
  setView?: (v: WBView) => void;
  tool?: WBTool;
  color?: string;
  strokeWidth?: number;
  readOnly?: boolean;
  grid?: boolean;
  snap?: boolean;
  onChange?: (next: WBElement[], action?: WBAction) => void;
  className?: string;
  emptyHint?: string;
}

interface TextEdit { sx: number; sy: number; wx: number; wy: number; value: string }

export function Whiteboard({ elements, view = BASE_VIEW, setView, tool = 'pen', color = '#f4f7ff', strokeWidth = 5, readOnly = false, grid = true, snap = false, onChange, className = '', emptyHint }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [draft, setDraft] = useState<WBElement | null>(null);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const textCancelRef = useRef(false);
  const dragRef = useRef<any>(null);
  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; zoom: number; world: { x: number; y: number } } | null>(null);
  const stateRef = useRef<any>({ elements, view, tool, color, strokeWidth, readOnly, snap, onChange, size, setView });
  stateRef.current = { elements, view, tool, color, strokeWidth, readOnly, snap, onChange, size, setView };
  const snapPt = (p: { x: number; y: number }, on: boolean) => on ? { x: Math.round(p.x / 25) * 25, y: Math.round(p.y / 25) * 25 } : p;

  useLayoutEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const resize = () => { const r = el.getBoundingClientRect(); setSize({ w: Math.max(160, Math.round(r.width)), h: Math.max(120, Math.round(r.height)) }); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw loop on every state change.
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w, h } = size;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBoard(ctx, [...elements, ...(draft ? [draft] : [])], w, h, view, { grid, background: true });
  }, [elements, draft, view, size, grid]);

  const setViewSafe = useCallback((v: WBView) => { stateRef.current.setView?.(v); }, []);

  // Wheel zoom around the pointer.
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      const setter = stateRef.current.setView; if (!setter) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const st = stateRef.current; const { w, h } = st.size;
      const cur = st.view;
      const baseScale = Math.min(w / WORLD_W, h / WORLD_H);
      const before = screenToWorld(sx, sy, w, h, cur);
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const zoom = Math.max(0.45, Math.min(4, (cur.zoom || 1) * factor));
      const scale = baseScale * zoom;
      const panX = sx - before.x * scale - (w - WORLD_W * scale) / 2;
      const panY = sy - before.y * scale - (h - WORLD_H * scale) / 2;
      setter({ zoom, panX, panY });
      setTextEdit(null);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const localPoint = (e: React.PointerEvent) => { const rect = canvasRef.current!.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; };

  const commitText = () => {
    setTextEdit((cur) => {
      if (cur && !textCancelRef.current && cur.value.trim()) {
        const el: WBElement = { id: makeId(), type: 'text', x: cur.wx, y: cur.wy, text: cur.value.trim(), color: stateRef.current.color, size: 26, width: Math.min(520, Math.max(180, cur.value.trim().length * 15)), font: 'body', weight: 600, align: 'left', anim: 1 };
        const st = stateRef.current; st.onChange?.([...st.elements, el], { type: 'add', el });
      }
      textCancelRef.current = false; return null;
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (textEdit) { (e.target as HTMLElement).focus?.(); commitText(); }
    const canvas = canvasRef.current; if (!canvas) return;
    const st = stateRef.current;
    const lp = localPoint(e); const rawWp = screenToWorld(lp.x, lp.y, st.size.w, st.size.h, st.view); const wp = snapPt(rawWp, st.snap);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    // Two fingers on a touch screen pinch-zoom the board around the point between them.
    if (e.pointerType === 'touch') {
      touchesRef.current.set(e.pointerId, lp);
      if (touchesRef.current.size === 2 && st.setView) {
        const pts = [...touchesRef.current.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (dist > 12) {
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
          pinchRef.current = { startDist: dist, zoom: st.view.zoom || 1, world: screenToWorld(mid.x, mid.y, st.size.w, st.size.h, st.view) };
          dragRef.current = null;
          setDraft(null);
          return;
        }
      }
      if (pinchRef.current) return;
    }
    if (e.button === 1 || st.readOnly || st.tool === 'hand') {
      dragRef.current = { mode: 'pan', startX: lp.x, startY: lp.y, panX: st.view.panX || 0, panY: st.view.panY || 0 };
      return;
    }
    if (st.tool === 'text') {
      textCancelRef.current = false;
      setTextEdit({ sx: lp.x, sy: lp.y, wx: wp.x, wy: wp.y, value: '' });
      dragRef.current = null; return;
    }
    if (st.tool === 'eraser') {
      dragRef.current = { mode: 'erase' };
      eraseAt(wp.x, wp.y); return;
    }
    if (st.tool === 'pen' || st.tool === 'highlighter') {
      dragRef.current = { mode: 'draw' };
      const startPt: any = { x: wp.x, y: wp.y };
      if (e.pointerType === 'pen') startPt.p = Math.max(0.05, Math.min(1, e.pressure || 0.5));
      setDraft({ id: 'draft', type: st.tool === 'highlighter' ? 'highlight' : 'path', points: [startPt], color: st.color, width: st.tool === 'highlighter' ? 22 : st.strokeWidth, opacity: st.tool === 'highlighter' ? 0.34 : 1, anim: 1 });
      return;
    }
    // shapes
    dragRef.current = { mode: 'shape', start: wp };
    const base: WBElement = { id: 'draft', type: st.tool === 'line' ? 'line' : st.tool, x: wp.x, y: wp.y, x2: wp.x, y2: wp.y, w: 0, h: 0, color: st.color, width: st.strokeWidth, fill: st.tool === 'rect' || st.tool === 'ellipse' ? hexA(st.color, 0.09) : undefined, radius: 12, anim: 1 };
    setDraft(base);
  };

  const eraseAt = (wx: number, wy: number) => {
    const st = stateRef.current; if (!st.onChange) return;
    const hit = hitTest(st.elements, wx, wy, 12 / Math.max(0.2, (st.view.zoom || 1)));
    if (hit) st.onChange(st.elements.filter((el: WBElement) => el.id !== hit.id), { type: 'remove', id: hit.id });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current; const lp = localPoint(e); const wp = screenToWorld(lp.x, lp.y, st.size.w, st.size.h, st.view);
    if (e.pointerType === 'touch') {
      if (touchesRef.current.has(e.pointerId)) touchesRef.current.set(e.pointerId, lp);
      const pinch = pinchRef.current;
      if (pinch && touchesRef.current.size >= 2 && st.setView) {
        const pts = [...touchesRef.current.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const baseScale = Math.min(st.size.w / WORLD_W, st.size.h / WORLD_H);
        const zoom = Math.max(0.45, Math.min(4, pinch.zoom * (dist / pinch.startDist)));
        const scale = baseScale * zoom;
        setViewSafe({ zoom, panX: mid.x - pinch.world.x * scale - (st.size.w - WORLD_W * scale) / 2, panY: mid.y - pinch.world.y * scale - (st.size.h - WORLD_H * scale) / 2 });
        return;
      }
      if (pinch || !dragRef.current) return;
    } else {
      setHoverWorld(wp);
    }
    const drag = dragRef.current; if (!drag) return;
    if (drag.mode === 'pan') {
      setViewSafe({ ...st.view, panX: drag.panX + (lp.x - drag.startX), panY: drag.panY + (lp.y - drag.startY) });
    } else if (drag.mode === 'erase') {
      eraseAt(wp.x, wp.y);
    } else if (drag.mode === 'draw') {
      setDraft((cur) => {
        if (!cur) return cur; const pts = cur.points || []; const last = pts[pts.length - 1];
        const minDist = 1.6 / Math.max(0.3, (st.view.zoom || 1) * 0.8);
        if (last && Math.hypot(wp.x - last.x, wp.y - last.y) < minDist) return cur;
        const nextPt: any = { x: Math.round(wp.x * 10) / 10, y: Math.round(wp.y * 10) / 10 };
        if (e.pointerType === 'pen') nextPt.p = Math.round(Math.max(0.05, Math.min(1, e.pressure || 0.5)) * 100) / 100;
        return { ...cur, points: [...pts, nextPt] };
      });
    } else if (drag.mode === 'shape') {
      const s = drag.start; const p = snapPt(wp, st.snap);
      setDraft((cur) => {
        if (!cur) return cur;
        if (cur.type === 'line' || cur.type === 'arrow') return { ...cur, x2: p.x, y2: p.y };
        return { ...cur, x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try { canvasRef.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (e.pointerType === 'touch') touchesRef.current.delete(e.pointerId);
    if (pinchRef.current) {
      if (touchesRef.current.size < 2) pinchRef.current = null;
      dragRef.current = null;
      return;
    }
    const drag = dragRef.current; dragRef.current = null;
    if (!drag) return;
    const st = stateRef.current;
    if (drag.mode === 'draw' || drag.mode === 'shape') {
      setDraft((cur) => {
        if (!cur || !st.onChange) return null;
        let valid = false;
        if (cur.type === 'path' || cur.type === 'highlight') {
          const pts = cur.points || []; valid = pts.length >= 2;
          if (valid && pts.length === 2) { const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y); if (d < 2) valid = false; }
        } else if (cur.type === 'line' || cur.type === 'arrow') valid = Math.hypot((cur.x2 || 0) - (cur.x || 0), (cur.y2 || 0) - (cur.y || 0)) > 5;
        else valid = Math.abs(cur.w || 0) > 5 && Math.abs(cur.h || 0) > 5;
        if (valid) {
          const el = { ...cur, id: makeId(), anim: 1 };
          st.onChange([...st.elements, el], { type: 'add', el });
        }
        return null;
      });
    }
  };

  const cursor = readOnly ? 'grab' : tool === 'hand' ? 'grab' : tool === 'text' ? 'text' : tool === 'eraser' ? 'cell' : tool === 'pen' || tool === 'highlighter' ? 'crosshair' : 'crosshair';
  const transform = getTransform(size.w, size.h, view);
  const textScreen = textEdit ? worldToScreen(textEdit.wx, textEdit.wy, size.w, size.h, view) : null;

  return (
    <div ref={wrapRef} className={`wb-wrap ${className} ${readOnly ? 'readonly' : ''}`} data-tool={tool}>
      <canvas ref={canvasRef} className="wb-canvas" style={{ width: size.w, height: size.h, cursor }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => setHoverWorld(null)} />
      {!elements.length && !draft && !textEdit && (
        <div className="wb-empty">
          {emptyHint || (readOnly ? '' : 'Draw here. Pick a tool, then drag on the board. Use the mouse wheel or pinch to zoom.')}
        </div>
      )}
      {textEdit && textScreen && (
        <textarea
          className="wb-text-input" autoFocus value={textEdit.value}
          style={{ left: textScreen.x, top: textScreen.y, fontSize: Math.max(16, 26 * transform.scale), color, minWidth: Math.max(150, 220 * transform.scale) }}
          placeholder="Type text…"
          onChange={(e) => setTextEdit((cur) => cur ? { ...cur, value: e.target.value } : cur)}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.preventDefault(); textCancelRef.current = true; setTextEdit(null); }
            else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(); }
            e.stopPropagation();
          }}
        />
      )}
      {!readOnly && hoverWorld && (tool === 'pen' || tool === 'highlighter') && (
        <span className="wb-cursor-dot" style={{ left: hoverWorld.x * transform.scale + transform.offsetX, top: hoverWorld.y * transform.scale + transform.offsetY, width: tool === 'highlighter' ? 22 * transform.scale : strokeWidth * transform.scale, height: tool === 'highlighter' ? 22 * transform.scale : strokeWidth * transform.scale, background: tool === 'highlighter' ? hexA(color, 0.3) : color }} />
      )}
      {!readOnly && hoverWorld && tool === 'eraser' && (
        <span className="wb-eraser-cursor" style={{ left: hoverWorld.x * transform.scale + transform.offsetX, top: hoverWorld.y * transform.scale + transform.offsetY, width: Math.max(18, 26 * transform.scale), height: Math.max(18, 26 * transform.scale) }} />
      )}
    </div>
  );
}

export function hexA(hex: string, alpha: number) {
  const h = (hex || '').replace('#', ''); if (h.length !== 6) return `rgba(77,141,255,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
