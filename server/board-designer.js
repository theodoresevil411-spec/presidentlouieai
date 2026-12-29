// Polished, adaptive whiteboard layouts for lesson steps.
// Every board shares one visual system: branch pill + title, step dots, numbered
// content cards, a gold KEY TAKEAWAY band, and a source footer. Steps can override
// the layout with `flow: [{ label, text }]` or `compare: { left, right }`.
import { C, txt, rect, ellipse, arrow, A } from './curriculum-kit.js';

const W = 1000;
const SOFT_BG = 'rgba(12, 27, 50, 0.94)';

export function hexAlpha(hex, alpha) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return `rgba(77,141,255,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// Pick the largest font size that keeps wrapped text inside a box.
export function fitSize(text, width, maxH, start = 17, min = 11) {
  const s = String(text || '');
  for (let size = start; size >= min; size--) {
    const charsPerLine = Math.max(8, Math.floor(width / (size * 0.54)));
    let lines = 0;
    for (const para of s.split('\n')) lines += Math.max(1, Math.ceil(para.length / charsPerLine));
    if (lines * size * 1.3 <= maxH) return size;
  }
  return min;
}

function shadow(x, y, w, h, radius = 16) {
  return rect(x + 3, y + 5, w, h, { color: 'rgba(0,0,0,0)', fill: 'rgba(0, 0, 0, 0.32)', stroke: false, radius });
}

function pill(x, y, label, color) {
  const text = String(label || '').toUpperCase();
  const w = Math.max(76, 26 + text.length * 8.2);
  return [
    rect(x, y, w, 27, { color, fill: hexAlpha(color, 0.15), width: 1.5, radius: 13.5 }),
    txt(x, y + 6, text, { font: 'display', size: 12.5, color, width: w, align: 'center', weight: 700 }),
  ];
}

function numberedCard(x, y, w, h, n, label, body, color, opts = {}) {
  const pad = 18;
  const bodyTop = 54;
  const bodyH = h - bodyTop - 12;
  const size = opts.bodySize || fitSize(body, w - pad * 2, bodyH, opts.start || 17, 11.5);
  return [
    shadow(x, y, w, h, 16),
    rect(x, y, w, h, { color, fill: SOFT_BG, width: 2, radius: 16 }),
    rect(x, y + 14, 5, h - 28, { color, fill: color, width: 0, stroke: false, radius: 3 }),
    ellipse(x + 16, y + 13, 30, 30, { color, fill: hexAlpha(color, 0.18), width: 1.5 }),
    txt(x + 16, y + 20, String(n), { font: 'display', size: 15.5, color, width: 30, align: 'center', weight: 700 }),
    txt(x + 54, y + 18, label, { font: 'display', size: 15, color, width: w - 68, weight: 700 }),
    txt(x + pad, y + bodyTop, body, { size, width: w - pad * 2, weight: 600, color: C.white, maxH: bodyH }),
  ];
}

function frame(part, index, lesson, accent) {
  const total = part.total || 4;
  const items = [];
  // Top brand strip.
  items.push(rect(0, 0, W, 6, { color: accent, fill: accent, width: 0, stroke: false, radius: 0 }));
  items.push(...pill(48, 28, lesson.branch || 'Lesson', accent));
  items.push(txt(48, 63, String(part.boardTitle || part.title || 'Lesson').toUpperCase(), { font: 'display', size: 35, color: C.white, weight: 700, width: 748, maxH: 48 }));
  items.push(txt(830, 53, `STEP ${index + 1} / ${total}`, { font: 'display', size: 14, color: C.muted, width: 122, align: 'right', weight: 600 }));
  for (let i = 0; i < total; i++) {
    const on = i === index;
    items.push(ellipse(948 - (total - 1 - i) * 18, 80, 10, 10, { color: on ? accent : C.muted, fill: on ? accent : 'rgba(157,177,209,0.28)', width: 0, stroke: false }));
  }
  items.push(rect(48, 120, 904, 2, { color: accent, fill: hexAlpha(accent, 0.55), width: 0, stroke: false, radius: 1 }));
  return items;
}

function cardsLayout(part, accent) {
  const cards = [
    { label: 'IN SHORT', body: part.simpler, color: C.blue },
    { label: 'ANALOGY', body: part.analogy, color: C.gold },
    { label: 'EXAMPLE', body: part.example, color: C.green },
    { label: 'IN A DEBATE', body: part.debate, color: C.violet },
  ];
  const spots = [[48, 138], [514, 138], [48, 316], [514, 316]];
  const items = [];
  cards.forEach((card, i) => {
    const [x, y] = spots[i];
    items.push(numberedCard(x, y, 438, 162, i + 1, card.label, card.body || '', card.color));
  });
  // Small link arrows show the reading order: 1 → 2 → 3 → 4.
  items.push(arrow(492, 219, 508, 219, { color: accent, width: 3 }));
  items.push(arrow(736, 306, 736, 310, { color: accent, width: 2.5, opacity: 0.65 }));
  items.push(arrow(508, 397, 492, 397, { color: accent, width: 3 }));
  return items;
}

function flowLayout(part, accent) {
  const steps = part.flow.slice(0, 4).map((s) => (typeof s === 'string' ? { label: '', text: s } : s));
  const palette = [C.blue, C.gold, C.green, C.violet];
  const n = steps.length;
  const gap = 34;
  const w = Math.floor((904 - gap * (n - 1)) / n);
  const y = 142, h = 226;
  const items = [];
  steps.forEach((st, i) => {
    const x = 48 + i * (w + gap);
    const color = st.color || palette[i % palette.length];
    items.push(numberedCard(x, y, w, h, i + 1, st.label || `STEP ${i + 1}`, st.text || '', color, { start: 16.5 }));
    if (i < n - 1) items.push(arrow(x + w + 5, y + h / 2, x + w + gap - 5, y + h / 2, { color: accent, width: 4 }));
  });
  const note = part.flowNote || part.example || '';
  if (note) {
    const ny = 388, nh = 94;
    items.push(shadow(48, ny, 904, nh, 14));
    items.push(rect(48, ny, 904, nh, { color: C.cyan, fill: SOFT_BG, width: 1.8, radius: 14 }));
    items.push(txt(66, ny + 11, 'PUT IT TO WORK', { font: 'display', size: 12.5, color: C.cyan, width: 400, weight: 700 }));
    items.push(txt(66, ny + 33, note, { size: fitSize(note, 862, 48, 16.5, 11.5), width: 862, weight: 600, color: C.white, maxH: 52 }));
  }
  return items;
}

function compareLayout(part, accent) {
  const { left, right } = part.compare;
  const items = [];
  const panels = [
    { side: left, x: 48, fallback: C.blue },
    { side: right, x: 522, fallback: C.gold },
  ];
  panels.forEach(({ side, x, fallback }) => {
    const color = side.color || fallback;
    const y = 138, w = 430, h = 344;
    items.push(shadow(x, y, w, h, 16));
    items.push(rect(x, y, w, h, { color, fill: SOFT_BG, width: 2, radius: 16 }));
    items.push(rect(x, y, w, 48, { color, fill: hexAlpha(color, 0.16), width: 0, stroke: false, radius: 14 }));
    items.push(txt(x + 18, y + 13, String(side.title || '').toUpperCase(), { font: 'display', size: 18, color, width: w - 36, weight: 700 }));
    const list = Array.isArray(side.items) ? side.items.slice(0, 4) : [];
    const step = list.length > 3 ? 66 : 82;
    const room = Math.min(step - 8, (h - 66) / Math.max(1, list.length) - 8);
    list.forEach((point, i) => {
      const py = y + 62 + i * step;
      items.push(ellipse(x + 20, py + 7, 9, 9, { color, fill: color, width: 0, stroke: false }));
      items.push(txt(x + 38, py, point, { size: fitSize(point, w - 58, room, 16.5, 11.5), width: w - 58, weight: 600, color: C.white, maxH: room }));
    });
  });
  items.push(ellipse(478, 285, 44, 44, { color: C.gold, fill: 'rgba(8, 18, 34, 0.98)', width: 2.5 }));
  items.push(txt(478, 297, 'VS', { font: 'display', size: 15, color: C.gold, width: 44, align: 'center', weight: 700 }));
  return items;
}

function takeaway(part, index, lesson, accent) {
  const total = part.total || 4;
  const take = String(part.takeaway || part.simpler || '');
  const source = String(part.source || `${lesson.title} · Step ${index + 1} of ${total}`);
  return [
    shadow(48, 498, 904, 66, 14),
    rect(48, 498, 904, 66, { color: C.gold, fill: 'rgba(9, 21, 40, 0.95)', width: 2, radius: 14 }),
    rect(48, 510, 5, 42, { color: C.gold, fill: C.gold, width: 0, stroke: false, radius: 3 }),
    txt(66, 507, 'KEY TAKEAWAY', { font: 'display', size: 12.5, color: C.gold, width: 400, weight: 700 }),
    txt(66, 527, take, { size: fitSize(take, 862, 30, 18, 12), color: C.white, weight: 700, width: 862, maxH: 32 }),
    txt(48, 586, source, { size: 12, color: C.muted, width: 720, weight: 500, maxH: 18 }),
    txt(742, 586, 'PRESIDENT LOUIE AI · WHITEBOARD', { font: 'display', size: 11, color: accent, width: 210, align: 'right', weight: 600, opacity: 0.8 }),
  ];
}

export function designBoard(part, index, lesson) {
  const accent = lesson.branchColor || C.blue;
  let body;
  if (Array.isArray(part.flow) && part.flow.length >= 3) body = flowLayout(part, accent);
  else if (part.compare && part.compare.left && part.compare.right) body = compareLayout(part, accent);
  else body = cardsLayout(part, accent);
  return A(frame(part, index, lesson, accent), body, takeaway(part, index, lesson, accent));
}
