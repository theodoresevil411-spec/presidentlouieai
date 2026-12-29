// Small synthesized sound effects for lessons and the interface. No audio files are needed.
// Lesson sounds use the Voice switch. Interface sounds have their own device preference.

let ctx: AudioContext | null = null;

export interface UiSoundPrefs { enabled: boolean; volume: number; }
const UI_SOUND_KEY = 'louie_ui_sounds';
const UI_DEFAULT: UiSoundPrefs = { enabled: true, volume: 0.65 };

function loadUiPrefs(): UiSoundPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(UI_SOUND_KEY) || '{}');
    return {
      enabled: raw.enabled !== false,
      volume: typeof raw.volume === 'number' ? Math.max(0, Math.min(1, raw.volume)) : UI_DEFAULT.volume,
    };
  } catch { return { ...UI_DEFAULT }; }
}

let uiPrefs: UiSoundPrefs = typeof window === 'undefined' ? { ...UI_DEFAULT } : loadUiPrefs();
const uiSubs = new Set<() => void>();

export function getUiSoundPrefs(): UiSoundPrefs { return uiPrefs; }
export function subscribeUiSoundPrefs(fn: () => void): () => void {
  uiSubs.add(fn);
  return () => { uiSubs.delete(fn); };
}
export function setUiSoundPrefs(patch: Partial<UiSoundPrefs>) {
  uiPrefs = {
    enabled: patch.enabled === undefined ? uiPrefs.enabled : Boolean(patch.enabled),
    volume: Math.max(0, Math.min(1, patch.volume === undefined ? uiPrefs.volume : Number(patch.volume) || 0)),
  };
  try { window.localStorage.setItem(UI_SOUND_KEY, JSON.stringify(uiPrefs)); } catch { /* ignore */ }
  uiSubs.forEach((fn) => fn());
}

function getCtx(): AudioContext | null {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { /* needs a user gesture */ });
    return ctx;
  } catch { return null; }
}

/** Create or wake the audio context inside a user gesture so later sounds can play. */
export function unlockSfx() {
  getCtx();
}

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, endFreq?: number) {
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + Math.min(0.02, dur / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(start); osc.stop(start + dur + 0.03);
  } catch { /* sound effects are optional */ }
}

/* ---------- Interface sounds (hover, click, select, toggle, open, close) ---------- */

function uiTone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.03, endFreq?: number, delay = 0) {
  if (!uiPrefs.enabled || uiPrefs.volume <= 0.001) return;
  const c = getCtx(); if (!c) return;
  tone(c, freq, c.currentTime + delay, dur, type, vol * uiPrefs.volume, endFreq);
}

/** Very soft blip when the pointer enters a button, chip, card, or option. */
export function sfxHover() {
  uiTone(1480, 0.045, 'sine', 0.022, 1900);
}

/** Short two-part click for pressing a button or option. */
export function sfxClick() {
  uiTone(700, 0.055, 'triangle', 0.032, 480);
  uiTone(1240, 0.03, 'sine', 0.012, 0, 0.012);
}

/** Rising two-note chime for choosing a tab, chip, quiz option, or menu item. */
export function sfxSelect() {
  uiTone(740, 0.07, 'sine', 0.03);
  uiTone(988, 0.09, 'sine', 0.026, 0, 0.05);
}

/** Switch sound for toggles and checkboxes. */
export function sfxToggle(on: boolean) {
  if (on) { uiTone(560, 0.07, 'triangle', 0.032, 840); uiTone(1120, 0.06, 'sine', 0.014, 0, 0.05); }
  else { uiTone(840, 0.07, 'triangle', 0.03, 540); }
}

/** Quick rising arpeggio when a modal, menu, or palette opens. */
export function sfxOpen() {
  uiTone(523, 0.08, 'sine', 0.03);
  uiTone(659, 0.08, 'sine', 0.03, 0, 0.045);
  uiTone(784, 0.11, 'sine', 0.028, 0, 0.09);
}

/** Soft falling pair when a modal, menu, or palette closes. */
export function sfxClose() {
  uiTone(660, 0.06, 'sine', 0.024);
  uiTone(440, 0.09, 'sine', 0.02, 0, 0.045);
}

/** Bright success chime for completed actions. */
export function sfxSuccess() {
  uiTone(784, 0.12, 'triangle', 0.045);
  uiTone(1046, 0.12, 'triangle', 0.042, 0, 0.08);
  uiTone(1318, 0.2, 'sine', 0.036, 0, 0.16);
}

/** Soft low blip for errors. */
export function sfxError() {
  uiTone(250, 0.16, 'sawtooth', 0.03, 150);
}

/* ---------- Lesson sounds (controlled by the Voice switch) ---------- */

/** Soft click for choosing a step or pressing Play. */
export function sfxTick(enabled: boolean) {
  if (!enabled) return;
  const c = getCtx(); if (!c) return;
  tone(c, 1250, c.currentTime, 0.05, 'triangle', 0.035);
}

/** Air swoosh when Louie wipes the board, or a bright whoosh when a drawing lands. */
export function sfxWhoosh(enabled: boolean, kind: 'erase' | 'done' = 'erase') {
  if (!enabled) return;
  const c = getCtx(); if (!c) return;
  try {
    const dur = kind === 'erase' ? 0.42 : 0.28;
    const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * t) * (1 - t * 0.3);
    }
    const src = c.createBufferSource(); src.buffer = buf;
    const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 1.1;
    const gain = c.createGain();
    const t0 = c.currentTime;
    if (kind === 'erase') {
      filter.frequency.setValueAtTime(2800, t0); filter.frequency.exponentialRampToValueAtTime(420, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(0.15, t0 + 0.04); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    } else {
      filter.frequency.setValueAtTime(500, t0); filter.frequency.exponentialRampToValueAtTime(3600, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0); gain.gain.exponentialRampToValueAtTime(0.09, t0 + 0.04); gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }
    src.connect(filter); filter.connect(gain); gain.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  } catch { /* sound effects are optional */ }
}

/** Happy rising chime for a correct answer or a passed check; a soft low blip for a miss. */
export function sfxDing(enabled: boolean, ok: boolean) {
  if (!enabled) return;
  const c = getCtx(); if (!c) return;
  const t = c.currentTime;
  if (ok) {
    tone(c, 784, t, 0.14, 'triangle', 0.08);
    tone(c, 1046, t + 0.1, 0.16, 'triangle', 0.08);
    tone(c, 1318, t + 0.2, 0.24, 'sine', 0.07);
  } else {
    tone(c, 220, t, 0.18, 'sawtooth', 0.035, 150);
  }
}

/** Short fanfare for mastering a lesson. */
export function sfxFanfare(enabled: boolean) {
  if (!enabled) return;
  const c = getCtx(); if (!c) return;
  const t = c.currentTime;
  [523, 659, 784, 1046, 1318].forEach((f, i) => tone(c, f, t + i * 0.09, 0.28, 'triangle', 0.08));
}
