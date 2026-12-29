import { WBElement, WBView, WBOp } from '../types';

export const WORLD_W = 1000;
export const WORLD_H = 625;
export const BASE_VIEW: WBView = { zoom: 1, panX: 0, panY: 0 };
export const WB_COLORS = ['#ff4d5a', '#f4f7ff', '#4d8dff', '#f2c14e', '#42d392', '#a78bfa', '#46d9e8', '#fb923c'];

export const FONT_FAMILY: Record<string, string> = {
  display: '"Oswald", "Arial Narrow", sans-serif', body: '"Inter", "Segoe UI", sans-serif', mono: '"Cascadia Code", "Consolas", monospace', serif: 'Georgia, serif',
};

export interface WbTransform { scale: number; baseScale: number; offsetX: number; offsetY: number }
export function getTransform(width: number, height: number, view: WBView): WbTransform {
  const baseScale = Math.min(width / WORLD_W, height / WORLD_H);
  const scale = baseScale * (view.zoom || 1);
  const offsetX = (width - WORLD_W * scale) / 2 + (view.panX || 0);
  const offsetY = (height - WORLD_H * scale) / 2 + (view.panY || 0);
  return { scale, baseScale, offsetX, offsetY };
}
export function screenToWorld(sx: number, sy: number, width: number, height: number, view: WBView) {
  const t = getTransform(width, height, view);
  return { x: (sx - t.offsetX) / t.scale, y: (sy - t.offsetY) / t.scale };
}
export function worldToScreen(wx: number, wy: number, width: number, height: number, view: WBView) {
  const t = getTransform(width, height, view);
  return { x: wx * t.scale + t.offsetX, y: wy * t.scale + t.offsetY };
}

export function applyOps(base: WBElement[], ops: WBOp[] = []): WBElement[] {
  let list = base.map((e) => ({ ...e, anim: 1 }));
  for (const op of ops) {
    if (op.type === 'add' && op.el) list = [...list, { ...op.el, anim: 1 }];
    else if (op.type === 'remove') list = list.filter((e) => e.id !== op.id);
    else if (op.type === 'clear') list = [];
  }
  return list;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of String(text || '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawArrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string, size = 15) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-size, -size * 0.55); ctx.lineTo(-size * 0.72, 0); ctx.lineTo(-size, size * 0.55); ctx.closePath(); ctx.fill(); ctx.restore();
}

export function drawElement(ctx: CanvasRenderingContext2D, el: WBElement) {
  const anim = el.anim === undefined ? 1 : Math.max(0, Math.min(1, el.anim));
  if (anim <= 0) return;
  const color = el.color || '#f4f7ff';
  ctx.save();
  ctx.globalAlpha = (el.opacity ?? 1);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ease = 1 - Math.pow(1 - anim, 3);
  if (el.type === 'text') {
    const full = String(el.text || '');
    const family = FONT_FAMILY[el.font || 'body'] || FONT_FAMILY.body;
    let size = el.size || 28;
    const boxW = el.width || 480;
    // Auto-shrink text that would spill out of a card, so authored boards stay readable at any zoom.
    if (el.maxH) {
      for (let s = size; s > 9; s--) {
        ctx.font = `${el.weight || 600} ${s}px ${family}`;
        const lines = wrapText(ctx, full, boxW);
        size = s;
        if (lines.length * s * (el.lineHeight || 1.28) <= el.maxH) break;
      }
    }
    ctx.font = `${el.weight || 600} ${size}px ${family}`;
    ctx.textBaseline = 'top'; ctx.textAlign = (el.align as CanvasTextAlign) || 'left';
    const visible = anim >= 1 ? full : full.slice(0, Math.max(0, Math.floor(full.length * ease)));
    const lines = wrapText(ctx, visible, boxW);
    const lh = size * (el.lineHeight || 1.28);
    lines.forEach((line, i) => {
      const tx = el.align === 'center' ? (el.x || 0) + boxW / 2 : (el.x || 0);
      ctx.fillText(line, tx, (el.y || 0) + i * lh);
    });
  } else if (el.type === 'rect') {
    const w = (el.w || 0) * ease, h = (el.h || 0) * ease;
    roundRect(ctx, el.x || 0, el.y || 0, w, h, (el.radius ?? 12) * Math.min(1, ease * 1.4));
    if (el.fill) { ctx.fillStyle = el.fill; ctx.fill(); }
    if (el.stroke !== false && (el.width ?? 2.5) > 0) {
      ctx.globalAlpha *= Math.min(1, ease * 2);
      ctx.lineWidth = el.width || 2.5; ctx.stroke();
    }
  } else if (el.type === 'ellipse') {
    const w = (el.w || 0) * ease, h = (el.h || 0) * ease;
    ctx.beginPath(); ctx.ellipse((el.x || 0) + (el.w || 0) / 2, (el.y || 0) + (el.h || 0) / 2, Math.max(0.1, w / 2), Math.max(0.1, h / 2), 0, 0, Math.PI * 2);
    if (el.fill) { ctx.fillStyle = el.fill; ctx.fill(); }
    if (el.stroke !== false && (el.width ?? 2.5) > 0) {
      ctx.globalAlpha *= Math.min(1, ease * 2);
      ctx.lineWidth = el.width || 2.5; ctx.stroke();
    }
  } else if (el.type === 'line' || el.type === 'arrow') {
    const x1 = el.x || 0, y1 = el.y || 0;
    const x2 = x1 + ((el.x2 || 0) - x1) * ease, y2 = y1 + ((el.y2 || 0) - y1) * ease;
    ctx.lineWidth = el.width || 3;
    if (el.dash) ctx.setLineDash(el.dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (el.dash) ctx.setLineDash([]);
    if (el.type === 'arrow' && anim > 0.15) drawArrowHead(ctx, x2, y2, Math.atan2(y2 - y1, x2 - x1), color, 11 + (el.width || 4) * 1.2);
  } else if (el.type === 'path' || el.type === 'highlight') {
    const pts = el.points || [];
    if (pts.length > 1) {
      ctx.lineWidth = el.type === 'highlight' ? 22 : (el.width || 4);
      if (el.type === 'highlight') { ctx.globalAlpha = (el.opacity ?? 0.34); ctx.lineCap = 'round'; }
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      const count = Math.max(1, Math.floor(pts.length * ease));
      for (let i = 1; i < count; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (anim < 1 && count < pts.length) {
        const prev = pts[count - 1], next = pts[count]; const frac = (pts.length * ease) - count;
        ctx.lineTo(prev.x + (next.x - prev.x) * frac, prev.y + (next.y - prev.y) * frac);
      }
      ctx.stroke();
      if (el.type === 'path' && count === 1 && pts.length >= 2) { ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, (el.width || 4) / 2, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  ctx.restore();
}

export function drawBoard(ctx: CanvasRenderingContext2D, elements: WBElement[], width: number, height: number, view: WBView, opts: { grid?: boolean; background?: boolean } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (opts.background !== false) {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#081427'); bg.addColorStop(0.55, '#07111f'); bg.addColorStop(1, '#0a1930');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);
  }
  if (opts.grid !== false) {
    const t = getTransform(width, height, view);
    ctx.save();
    // soft red/blue command-center corner glows
    const glow = ctx.createRadialGradient(width * 0.08, height * 0.08, 0, width * 0.08, height * 0.08, width * 0.45);
    glow.addColorStop(0, 'rgba(77,141,255,0.10)'); glow.addColorStop(1, 'rgba(77,141,255,0)'); ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
    const glow2 = ctx.createRadialGradient(width * 0.94, height * 0.92, 0, width * 0.94, height * 0.92, width * 0.4);
    glow2.addColorStop(0, 'rgba(255,77,90,0.08)'); glow2.addColorStop(1, 'rgba(255,77,90,0)'); ctx.fillStyle = glow2; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(130,160,220,0.075)'; ctx.lineWidth = 1;
    const step = 50 * t.scale;
    if (step > 9) {
      const startX = ((t.offsetX % step) + step) % step, startY = ((t.offsetY % step) + step) % step;
      ctx.beginPath();
      for (let x = startX; x < width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
      for (let y = startY; y < height; y += step) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
      ctx.stroke();
      // Fine dot matrix at grid crossings adds depth without noise.
      ctx.fillStyle = 'rgba(150,185,245,0.10)';
      for (let x = startX; x < width; x += step) for (let y = startY; y < height; y += step) { ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill(); }
    }
    // Soft vignette keeps the center cards brighter than the edges.
    const vig = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,4,12,0.42)'); ctx.fillStyle = vig; ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  ctx.translate((width - WORLD_W * getTransform(width, height, view).scale) / 2 + (view.panX || 0), (height - WORLD_H * getTransform(width, height, view).scale) / 2 + (view.panY || 0));
  ctx.scale(getTransform(width, height, view).scale, getTransform(width, height, view).scale);
  for (const el of elements) drawElement(ctx, el);
  ctx.restore();
}

export function hitTest(elements: WBElement[], x: number, y: number, tolerance = 14): WBElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el.type === 'rect' || el.type === 'ellipse') {
      const pad = tolerance;
      if (x >= (el.x || 0) - pad && x <= (el.x || 0) + (el.w || 0) + pad && y >= (el.y || 0) - pad && y <= (el.y || 0) + (el.h || 0) + pad) return el;
    } else if (el.type === 'text') {
      const size = el.size || 28; const lines = Math.max(1, String(el.text || '').split('\n').length); const roughWidth = Math.min(el.width || 480, String(el.text || '').length * size * 0.52);
      if (x >= (el.x || 0) - 8 && x <= (el.x || 0) + roughWidth + 8 && y >= (el.y || 0) - 8 && y <= (el.y || 0) + lines * size * 1.3 + 8) return el;
    } else if (el.type === 'line' || el.type === 'arrow') {
      if (distToSegment(x, y, el.x || 0, el.y || 0, el.x2 || 0, el.y2 || 0) < tolerance + (el.width || 3)) return el;
    } else if (el.points?.length) {
      const tol = el.type === 'highlight' ? 20 : tolerance + (el.width || 4);
      for (let j = 1; j < el.points.length; j++) if (distToSegment(x, y, el.points[j - 1].x, el.points[j - 1].y, el.points[j].x, el.points[j].y) < tol) return el;
      if (el.points.length === 1) { const p = el.points[0]; if (Math.hypot(x - p.x, y - p.y) < tol) return el; }
    }
  }
  return null;
}
function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1; const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function exportPNG(elements: WBElement[], filename = 'president-louie-diagram.png') {
  const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1000;
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  drawBoard(ctx, elements, 1600, 1000, { zoom: 1, panX: 0, panY: 0 }, { grid: true, background: true });
  canvas.toBlob((blob) => {
    if (!blob) return; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1200);
  }, 'image/png');
}

function esc(s: string) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
export function exportSVG(elements: WBElement[]) {
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORLD_W} ${WORLD_H}" width="${WORLD_W}" height="${WORLD_H}">`, `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#081427"/><stop offset="1" stop-color="#0a1930"/></linearGradient><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(130,160,220,0.09)" stroke-width="1"/></pattern></defs>`, `<rect width="1000" height="625" fill="url(#bg)"/><rect width="1000" height="625" fill="url(#grid)"/>`];
  for (const el of elements) {
    const color = el.color || '#f4f7ff'; const op = el.opacity ?? 1;
    const strokeAttr = el.stroke === false || (el.width ?? 2.5) === 0 ? 'stroke="none"' : `stroke="${color}" stroke-width="${el.width || 2.5}"`;
    if (el.type === 'rect') parts.push(`<rect x="${el.x || 0}" y="${el.y || 0}" width="${Math.max(0, el.w || 0)}" height="${Math.max(0, el.h || 0)}" rx="${el.radius ?? 12}" fill="${el.fill || 'none'}" ${strokeAttr} opacity="${op}"/>`);
    else if (el.type === 'ellipse') parts.push(`<ellipse cx="${(el.x || 0) + (el.w || 0) / 2}" cy="${(el.y || 0) + (el.h || 0) / 2}" rx="${Math.max(0, (el.w || 0) / 2)}" ry="${Math.max(0, (el.h || 0) / 2)}" fill="${el.fill || 'none'}" ${strokeAttr} opacity="${op}"/>`);
    else if (el.type === 'line' || el.type === 'arrow') parts.push(`<line x1="${el.x || 0}" y1="${el.y || 0}" x2="${el.x2 || 0}" y2="${el.y2 || 0}" stroke="${color}" stroke-width="${el.width || 3}" stroke-linecap="round" marker-end="${el.type === 'arrow' ? 'url(#arrow)' : ''}" opacity="${op}"/>`);
    else if (el.type === 'path' || el.type === 'highlight') parts.push(`<polyline points="${(el.points || []).map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${el.type === 'highlight' ? 22 : (el.width || 4)}" stroke-linecap="round" stroke-linejoin="round" opacity="${el.type === 'highlight' ? (el.opacity ?? 0.34) : op}"/>`);
    else if (el.type === 'text') {
      const size = el.size || 28; const lines = String(el.text || '').split('\n'); const lh = size * 1.28;
      const tspans = lines.map((l, i) => `<tspan x="${el.x || 0}" dy="${i === 0 ? 0 : lh}">${esc(l)}</tspan>`).join('');
      parts.push(`<text x="${el.x || 0}" y="${(el.y || 0) + size * 0.82}" fill="${color}" font-size="${size}" font-weight="${el.weight || 600}" font-family="${FONT_FAMILY[el.font || 'body']}" opacity="${op}">${tspans}</text>`);
    }
  }
  parts.splice(1, 0, `<defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>`);
  parts.push('</svg>'); return parts.join('');
}

export function makeId(prefix = 'el') { return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`; }
export function normalizeOps(ops: WBOp[] = []): WBOp[] { return ops.flat(5) as WBOp[]; }
