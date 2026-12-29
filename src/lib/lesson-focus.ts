import { WBElement, WBOp } from '../types';
import { FONT_FAMILY, wrapText } from './whiteboard';

export type FocusHint = [string, string]; // [phrase that starts the sentence, text of the thing Louie points at]

export interface FocusTarget {
  start: number;   // first character index in the spoken text
  end: number;     // index after the last character
  x: number; y: number; w: number; h: number; // world-space box on the 1000x625 board
  label: string;   // short name of the pointed element (for checks)
}

export interface SentenceSpan { start: number; end: number; text: string }

interface Box { x: number; y: number; w: number; h: number }
interface FocusItem { box: Box; label: string; tokens: Set<string> }

/** Split text into sentences and keep exact character offsets, so pointer targets match onWord indexes. */
export function splitSentences(text: string): SentenceSpan[] {
  const out: SentenceSpan[] = [];
  const re = /[^.!?]+(?:[.!?]+[”"’']*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (trimmed.replace(/[^A-Za-z0-9]/g, '').length < 2) continue;
    const start = m.index + raw.indexOf(trimmed.charAt(0));
    out.push({ start, end: start + trimmed.length, text: trimmed });
  }
  return out;
}

const STOP = new Set(('a an the and or but of to in on at by for with from as is are was were be been being am it its this that these those them they their there here ' +
  'he she his her him we our you your i my me not no so if then than when what which who whom how why where can could should would will shall may might do does did done ' +
  'have has had having also just more most very only all any each both some other another into about after before over under up down out off again once too own such now ' +
  'like say says said tell tells called calls call use uses used using make makes made way thing things let lets look looks around through between because while during ' +
  'without within upon same next first second third one two three').split(' '));

function stem(w: string): string {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';
  if (s.length > 4 && s.endsWith('ies')) return s.slice(0, -3) + 'y';
  if (s.length > 4 && /(sh|ch|ss|x|z)es$/.test(s)) return s.slice(0, -2);
  if (s.length > 4 && s.endsWith('es') && !s.endsWith('ses')) return s.slice(0, -1);
  if (s.length > 4 && s.endsWith('es') && s.endsWith('ses')) return s.slice(0, -1);
  if (s.length > 4 && s.endsWith('ing')) return s.slice(0, -3);
  if (s.length > 4 && s.endsWith('ed')) return s.slice(0, -2);
  if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
}

function tokens(text: string): Set<string> {
  const out = new Set<string>();
  String(text || '').toLowerCase().split(/[^a-z0-9']+/).forEach((w) => {
    if (!w) return;
    const s = stem(w);
    if (s && s.length > 1 && !STOP.has(s) && !STOP.has(w)) out.add(s);
  });
  return out;
}

function normLabel(text: string): string {
  return String(text || '').toLowerCase().replace(/[“”"'‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

function normStripped(text: string): string {
  // Drop an opening quote and short codes like "C", "P1", "IC" so hints match the readable words.
  return normLabel(text).replace(/^[^a-z0-9]+/, '').replace(/^[a-z0-9]{1,3}\s+/, '').trim();
}

let measureCtx: CanvasRenderingContext2D | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  try {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    return measureCtx;
  } catch { return null; }
}

function textBounds(el: WBElement): Box {
  const size = el.size || 28;
  const full = String(el.text || '');
  const maxW = el.width || 480;
  let w = Math.min(maxW, Math.max(10, full.length * size * 0.56));
  let lines = 1;
  const ctx = getMeasureCtx();
  if (ctx) {
    try {
      ctx.font = `${el.weight || 600} ${size}px ${FONT_FAMILY[el.font || 'body'] || FONT_FAMILY.body}`;
      const wrapped = wrapText(ctx, full, maxW);
      lines = Math.max(1, wrapped.length);
      w = Math.max(10, ...wrapped.map((l) => ctx.measureText(l).width));
    } catch { /* fall back to estimate */ }
  }
  return { x: el.x || 0, y: el.y || 0, w: Math.min(w, maxW), h: lines * size * 1.28 };
}

function inside(tb: Box, r: WBElement): boolean {
  const rx = r.x || 0, ry = r.y || 0, rw = r.w || 0, rh = r.h || 0;
  return tb.x >= rx - 2 && tb.x <= rx + rw && tb.y >= ry - 2 && tb.y <= ry + rh && rw >= 24 && rh >= 14;
}

function buildItems(ops: WBOp[]): FocusItem[] {
  const els = ops.filter((op) => op.type === 'add' && op.el).map((op) => op.el as WBElement);
  const rects = els.filter((e) => e.type === 'rect');
  const texts = els.filter((e) => e.type === 'text');
  const items: FocusItem[] = [];
  const seen = new Set<string>();
  const add = (box: Box, label: string) => {
    const key = `${Math.round(box.x / 10)}:${Math.round(box.y / 10)}:${Math.round(box.w / 10)}:${Math.round(box.h / 10)}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ box, label, tokens: tokens(label) });
  };
  for (const el of els) {
    if (el.type === 'rect') {
      const box = { x: el.x || 0, y: el.y || 0, w: el.w || 0, h: el.h || 0 };
      if (box.w < 24 || box.h < 14) continue;
      const inner = texts.filter((t) => inside(textBounds(t), el)).map((t) => String(t.text || '')).join(' · ');
      add(box, inner || 'box');
    } else if (el.type === 'ellipse') {
      const box = { x: el.x || 0, y: el.y || 0, w: el.w || 0, h: el.h || 0 };
      if (box.w >= 24 && box.h >= 14) add(box, String(el.text || 'circle'));
    } else if (el.type === 'text') {
      const size = el.size || 28;
      if (size < 17) continue;          // tiny footnotes are not pointer targets
      if (size >= 32) continue;         // big lesson title is not a pointer target
      const tb = textBounds(el);
      if (rects.some((r) => inside(tb, r))) continue; // cards are already in the list
      if (tb.w < 24 || tb.h < 12) continue;
      add({ x: tb.x, y: tb.y, w: tb.w, h: tb.h }, String(el.text || ''));
    }
  }
  return items;
}

function matchHint(hint: string, items: FocusItem[]): number {
  const h = normStripped(hint);
  if (!h) return -1;
  let best = -1, bestScore = 0, bestArea = Infinity;
  items.forEach((it, i) => {
    const label = normStripped(it.label);
    const area = it.box.w * it.box.h;
    let sc = 0;
    if (label === h) sc = 4;
    else if (label.startsWith(h)) sc = 3;
    else if (label.includes(h)) sc = 2;
    else {
      const hT = tokens(hint);
      if (hT.size > 0 && [...hT].every((t) => it.tokens.has(t))) sc = 1;
    }
    if (sc > bestScore || (sc === bestScore && sc > 0 && area < bestArea)) { best = i; bestScore = sc; bestArea = area; }
  });
  return best;
}

function padded(b: Box): Box {
  return { x: Math.max(2, b.x - 6), y: Math.max(2, b.y - 6), w: Math.min(b.w + 12, 996), h: Math.min(b.h + 12, 621) };
}

/**
 * Build one pointer target per spoken sentence.
 * 1. Teacher hints ("focus" pairs in the lesson step) win when present.
 * 2. Otherwise shared words pick the card or line Louie is describing.
 * 3. If nothing matches, the pointer stays where it was (or follows the drawing order).
 */
export function buildFocusPlan(spoken: string, ops: WBOp[] = [], hints: FocusHint[] = []): FocusTarget[] {
  const items = buildItems(ops);
  if (!items.length) return [];
  const sentences = splitSentences(spoken);
  if (!sentences.length) {
    const b = padded(items[0].box);
    return [{ start: 0, end: spoken.length, ...b, label: items[0].label }];
  }
  const S = sentences.length, N = items.length;
  let prev = -1;
  return sentences.map((s, i) => {
    let chosen = -1;
    // Teacher hints first.
    for (const [startPhrase, target] of hints) {
      if (startPhrase && s.text.toLowerCase().includes(startPhrase.toLowerCase())) {
        const hit = matchHint(target, items);
        if (hit >= 0) { chosen = hit; break; }
      }
    }
    if (chosen < 0) {
      const sT = tokens(s.text);
      let best = -1, bestScore = 0;
      items.forEach((it, k) => {
        let sc = 0;
        for (const w of sT) if (it.tokens.has(w)) sc += 1 + Math.min(1.2, Math.max(0, w.length - 3) * 0.18);
        if (sc > bestScore + 0.001) { bestScore = sc; best = k; }
        else if (Math.abs(sc - bestScore) <= 0.001 && k === prev) { best = k; }
      });
      if (bestScore >= 0.9) chosen = best;
      else if (prev >= 0) chosen = prev;
      else chosen = N <= 1 ? 0 : Math.min(N - 1, Math.round((i * (N - 1)) / Math.max(1, S - 1)));
    }
    prev = chosen;
    const b = padded(items[chosen].box);
    return { start: s.start, end: s.end, ...b, label: items[chosen].label };
  });
}
