import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AI_VOICE_ID,
  AUTO_VOICE_ID,
  getPocketStatus,
  getStoredVoiceChoice,
  preloadPocketVoice,
  speakPocket,
  stopPocket,
  subscribePocketStatus,
} from '../lib/pocket-voice';

interface SpeakOptions { onWord?: (charIndex: number) => void; onEnd?: () => void; rate?: number; pitch?: number }

const VOICE_KEY = 'louie_voice_name';

// Male, clear, and "natural / online" voices rank first for Louie's warm professor voice.
const MALE_HINTS = ['guy', 'andrew', 'brian', 'christopher', 'ryan', 'eric', 'roger', 'steffan', 'davis', 'tony', 'jason', 'mark', 'david', 'george', 'daniel', 'alex', 'fred', 'tom', 'oliver', 'aaron', 'arthur', 'gordon', 'lee', 'jamie', 'thomas', 'matthew', 'james', 'william', 'liam', 'male', 'man'];
const FEMALE_HINTS = ['aria', 'jenny', 'emma', 'ava', 'michelle', 'monica', 'clara', 'zira', 'hazel', 'susan', 'samantha', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'serena', 'kate', 'sonia', 'libby', 'natasha', 'allison', 'female', 'woman'];

export function voiceScore(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  const lang = (v.lang || '').toLowerCase();
  if (!lang.startsWith('en')) return 10000;
  let score = 0;
  if (!v.localService) score -= 15;                    // online / neural voices
  if (/natural|neural/.test(n)) score -= 40;
  if (/online/.test(n)) score -= 12;
  if (MALE_HINTS.some((m) => n.includes(m))) score -= 20;
  if (FEMALE_HINTS.some((f) => n.includes(f))) score += 18;
  if (n.includes('google uk english male')) score -= 30;
  if (/espeak|festival|pico|compact|robot/.test(n)) score += 30;
  if (lang.startsWith('en-gb')) score -= 4;            // British professor tone
  else if (lang.startsWith('en-us')) score -= 3;
  else if (lang.startsWith('en-au') || lang.startsWith('en-ca') || lang.startsWith('en-ie')) score -= 2;
  if (v.default) score -= 2;
  return score;
}

export function sortVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return [...voices].sort((a, b) => voiceScore(a) - voiceScore(b) || a.name.localeCompare(b.name));
}

export function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const english = voices.filter((v) => (v.lang || '').toLowerCase().startsWith('en'));
  const pool = english.length ? english : voices;
  return sortVoices(pool)[0] || null;
}

interface Chunk { text: string; start: number; end: number; pauseMs: number }

function makeChunk(text: string, start: number, end: number, pauseMs: number): Chunk {
  let s = Math.max(0, start), e = Math.min(text.length, end);
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return { text: text.slice(s, e), start: s, end: e, pauseMs };
}

// Split narration into sentence-sized utterances. Short sentences are joined, long ones break at commas.
// This gives natural pauses, avoids long-utterance stalls in Chromium, and keeps word highlighting aligned.
export function buildChunks(text: string): Chunk[] {
  const raw: Chunk[] = [];
  const re = /[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!m[0].trim()) continue;
    raw.push(makeChunk(text, m.index, m.index + m[0].length, 150));
  }
  if (!raw.length) raw.push(makeChunk(text, 0, text.length, 0));
  const merged: Chunk[] = [];
  for (const c of raw) {
    const prev = merged[merged.length - 1];
    const wordCount = c.text.split(/\s+/).filter(Boolean).length;
    const prevWords = prev ? prev.text.split(/\s+/).filter(Boolean).length : 0;
    if (prev && (wordCount < 4 || prevWords < 4) && (c.end - prev.start) <= 170) {
      merged[merged.length - 1] = makeChunk(text, prev.start, c.end, c.pauseMs);
    } else merged.push({ ...c });
  }
  const out: Chunk[] = [];
  for (const c of merged) {
    if (c.text.length <= 190) { out.push({ ...c }); continue; }
    let cursor = c.start;
    while (c.end - cursor > 190) {
      const windowText = text.slice(cursor, Math.min(c.end, cursor + 190));
      const seps = /[,;:—–]\s+/g; let mm: RegExpExecArray | null; let cut = -1;
      while ((mm = seps.exec(windowText))) { if (mm.index > 45) cut = mm.index + mm[0].length; }
      if (cut < 0) { const sp = windowText.lastIndexOf(' ', 172); cut = sp > 50 ? sp : 172; }
      out.push(makeChunk(text, cursor, cursor + cut, 70));
      cursor += cut;
    }
    if (cursor < c.end) out.push(makeChunk(text, cursor, c.end, c.pauseMs));
  }
  return out.filter((c) => c.text.length > 0).map((c, i, arr) => ({ ...c, pauseMs: i === arr.length - 1 ? 0 : (c.pauseMs || 100) }));
}

function estimateMs(text: string, rate: number) { return Math.max(900, (text.length * 64) / Math.max(0.6, rate)); }

// Safari needs a short gap after cancel() before the next utterance, or the voice stays silent.
const IS_APPLE_WEBKIT = typeof navigator !== 'undefined'
  && /AppleWebKit/.test(navigator.userAgent)
  && /Macintosh|iPhone|iPad|iPod/.test(navigator.userAgent)
  && !/Chrome|Chromium|Edg|Android/.test(navigator.userAgent);
const SPEECH_START_DELAY = IS_APPLE_WEBKIT ? 140 : 30;

export function useNarrator({ enabled, rate = 0.82, pitch = 0.84, preload = false }: { enabled: boolean; rate?: number; pitch?: number; preload?: boolean }) {
  const [speaking, setSpeaking] = useState(false);
  const [browserSupported, setBrowserSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceNameState] = useState<string>(() => getStoredVoiceChoice() || AI_VOICE_ID);
  const aiStatus = useSyncExternalStore(subscribePocketStatus, getPocketStatus, getPocketStatus);
  const aiVoice = voiceName === AI_VOICE_ID;
  const supported = (aiVoice && aiStatus.phase !== 'error') || browserSupported;
  const genRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const intervalsRef = useRef<number[]>([]);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakingRef = useRef(false);

  const setVoiceName = useCallback((name: string) => {
    const raw = String(name || '').trim();
    const n = raw || AUTO_VOICE_ID;
    setVoiceNameState(n);
    try { window.localStorage.setItem(VOICE_KEY, n); } catch { /* ignore */ }
    if (n === AI_VOICE_ID) void preloadPocketVoice().catch(() => { /* status shows the error */ });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    setBrowserSupported(true);
    const load = () => { try { setVoices(window.speechSynthesis.getVoices()); } catch { /* ignore */ } };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    const t1 = window.setTimeout(load, 250);
    const t2 = window.setTimeout(load, 1200);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); window.speechSynthesis.removeEventListener?.('voiceschanged', load); };
  }, []);

  // Warm the cloned voice model in the background on screens that narrate lessons.
  useEffect(() => {
    if (!enabled || !aiVoice || !preload) return;
    void preloadPocketVoice().catch(() => { /* status shows the error */ });
  }, [enabled, aiVoice, preload]);

  const sortedVoices = useMemo(() => sortVoices(voices), [voices]);
  const bestVoice = useMemo(() => pickBestVoice(voices), [voices]);
  const activeVoice = useMemo(() => {
    if (voiceName && voiceName !== AI_VOICE_ID && voiceName !== AUTO_VOICE_ID) {
      const exact = voices.find((v) => v.name === voiceName); if (exact) return exact;
    }
    return bestVoice;
  }, [voiceName, voices, bestVoice]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    for (const id of intervalsRef.current) window.clearInterval(id);
    timersRef.current = []; intervalsRef.current = [];
  }, []);

  const cancel = useCallback(() => {
    genRef.current += 1;
    clearTimers();
    try { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); } catch { /* ignore */ }
    stopPocket();
    utterRef.current = null;
    speakingRef.current = false;
    setSpeaking(false);
  }, [clearTimers]);

  useEffect(() => () => {
    genRef.current += 1; clearTimers();
    try { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); } catch { /* ignore */ }
    stopPocket();
  }, [clearTimers]);

  const speakBrowser = useCallback((clean: string, gen: number, opts: SpeakOptions, speakRate: number, speakPitch: number) => {
    const synth = (typeof window !== 'undefined' && 'speechSynthesis' in window) ? window.speechSynthesis : null;
    const useSpeech = Boolean(synth && browserSupported && enabled);

    if (useSpeech && synth) {
      const chunks = buildChunks(clean);
      let index = 0;
      let chunkTimers: number[] = [];
      let chunkIntervals: number[] = [];
      const clearChunk = () => {
        for (const id of chunkTimers) window.clearTimeout(id);
        for (const id of chunkIntervals) window.clearInterval(id);
        chunkTimers = []; chunkIntervals = [];
      };
      const finish = () => {
        if (gen !== genRef.current) return;
        clearChunk(); clearTimers(); speakingRef.current = false; setSpeaking(false); utterRef.current = null; opts.onEnd?.();
      };

      // Chromium can pause long speech when it thinks the page is idle. Nudge it.
      intervalsRef.current.push(window.setInterval(() => {
        if (gen === genRef.current && speakingRef.current && synth.paused) { try { synth.resume(); } catch { /* ignore */ } }
      }, 3000));

      const speakNext = () => {
        if (gen !== genRef.current) return;
        if (index >= chunks.length) { finish(); return; }
        const chunk = chunks[index];
        const isLast = index === chunks.length - 1;
        let advanced = false;
        const advance = () => {
          if (advanced || gen !== genRef.current) return;
          advanced = true; clearChunk();
          index += 1;
          if (isLast) { finish(); return; }
          timersRef.current.push(window.setTimeout(speakNext, chunk.pauseMs));
        };

        // If the browser exposes no voices, the default system voice still reads the chunk.
        const utter = new SpeechSynthesisUtterance(chunk.text);
        if (activeVoice) { utter.voice = activeVoice; utter.lang = activeVoice.lang || 'en-US'; } else utter.lang = 'en-US';
        utter.rate = speakRate; utter.pitch = speakPitch; utter.volume = 1;
        let sawBoundary = false;
        utter.onstart = () => { if (gen === genRef.current) setSpeaking(true); };
        utter.onboundary = (e: SpeechSynthesisEvent) => {
          if (gen !== genRef.current) return;
          if (e.name === 'word' || e.name === 'sentence' || e.name === 'clause') {
            sawBoundary = true;
            if (typeof e.charIndex === 'number') opts.onWord?.(Math.min(clean.length, chunk.start + e.charIndex));
          }
        };
        utter.onend = () => advance();
        utter.onerror = () => { if (gen === genRef.current) advance(); };
        utterRef.current = utter;
        try { synth.speak(utter); } catch { advance(); return; }

        const est = estimateMs(chunk.text, speakRate);
        // Word highlight fallback for voices that send no boundary events.
        chunkTimers.push(window.setTimeout(() => {
          if (gen !== genRef.current || sawBoundary) return;
          const startAt = Date.now();
          chunkIntervals.push(window.setInterval(() => {
            if (gen !== genRef.current || sawBoundary) return;
            const frac = Math.min(1, (Date.now() - startAt) / est);
            opts.onWord?.(Math.min(clean.length, chunk.start + Math.floor(frac * chunk.text.length)));
          }, 90));
        }, 650));
        // Never let one chunk hang the whole lesson.
        chunkTimers.push(window.setTimeout(() => { if (gen === genRef.current) advance(); }, est + 5000));
      };

      timersRef.current.push(window.setTimeout(speakNext, SPEECH_START_DELAY));
    } else {
      // Silent timeline keeps board playback synchronized when speech is unavailable or turned off.
      const total = Math.max(1500, Math.min(28000, (clean.length * 55) / Math.max(0.6, speakRate)));
      const startAt = Date.now();
      intervalsRef.current.push(window.setInterval(() => {
        if (gen !== genRef.current) return;
        const idx = Math.min(clean.length, Math.floor(((Date.now() - startAt) / total) * clean.length));
        opts.onWord?.(idx);
      }, 90));
      timersRef.current.push(window.setTimeout(() => {
        if (gen !== genRef.current) return;
        clearTimers(); speakingRef.current = false; setSpeaking(false); opts.onEnd?.();
      }, total));
    }
  }, [activeVoice, browserSupported, clearTimers, enabled]);

  const speak = useCallback((text: string, opts: SpeakOptions = {}) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    genRef.current += 1;
    const gen = genRef.current;
    clearTimers();
    try { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); } catch { /* ignore */ }
    const speakRate = Math.max(0.5, Math.min(1.6, opts.rate ?? rate));
    const speakPitch = Math.max(0.4, Math.min(1.6, opts.pitch ?? pitch));

    speakingRef.current = true;
    setSpeaking(true);

    if (enabled && aiVoice) {
      speakPocket(clean, {
        onWord: (i) => { if (gen === genRef.current) opts.onWord?.(Math.min(clean.length, i)); },
        onInterrupted: () => {
          if (gen !== genRef.current) return;
          clearTimers(); speakingRef.current = false; setSpeaking(false);
        },
        onEnd: () => {
          if (gen !== genRef.current) return;
          clearTimers(); speakingRef.current = false; setSpeaking(false); opts.onEnd?.();
        },
        onError: () => {
          if (gen !== genRef.current) return;
          // Browser voices stay as a fallback when the cloned voice cannot load.
          clearTimers();
          speakBrowser(clean, gen, opts, speakRate, speakPitch);
        },
      });
      return;
    }

    speakBrowser(clean, gen, opts, speakRate, speakPitch);
  }, [aiVoice, clearTimers, enabled, pitch, rate, speakBrowser]);

  return { speak, cancel, speaking, supported, voices: sortedVoices, voiceName, setVoiceName, activeVoice, bestVoice, aiVoice, aiStatus };
}
