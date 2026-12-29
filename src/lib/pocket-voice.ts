// Client-side Pocket TTS ONNX WebAssembly voice-cloning engine.
// It drives the engine files served from the public root:
// /inference-worker.js, /PCMPlayerWorklet.js, /main-thread-worker-shim.js,
// /sentencepiece.js and the voice sample /my-voice.m4a.

export const AI_VOICE_ID = '__president_louie_ai__';
export const AUTO_VOICE_ID = 'auto';
export const AI_VOICE_LABEL = 'President Louie (AI Cloned Voice)';

const VOICE_KEY = 'louie_voice_name';
const SAMPLE_RATE = 24000;
const WORKER_URL = '/inference-worker.js?v=2.0.6';
const SHIM_URL = '/main-thread-worker-shim.js';
const WORKLET_URL = '/PCMPlayerWorklet.js';
const VOICE_SAMPLE_URL = '/my-voice.m4a';

// Tiny silent clip used to lift the iOS Safari audio session to "playback".
const SILENT_AUDIO_URL = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRwLRAAAAAAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRwLRAAAAAAAAAAAAAAAAAAAA';

export type PocketPhase = 'idle' | 'loading' | 'ready' | 'error';

export interface PocketStatus {
  phase: PocketPhase;
  detail: string;
}

export interface PocketSpeakCallbacks {
  onWord?: (charIndex: number) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
  onInterrupted?: () => void;
}

interface PocketPlayer {
  initPromise: Promise<void>;
  reset: () => void;
  playAudio: (data: Float32Array) => void;
  notifyStreamEnded: () => void;
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
}

interface ActiveRequest {
  id: number;
  text: string;
  callbacks: PocketSpeakCallbacks;
  sent: boolean;
  receivedAudio: boolean;
  totalSamples: number;
  streamEnded: boolean;
  finished: boolean;
  playbackStart: number;
  totalAudioMs: number;
  wordTimer: number | null;
  safetyTimer: number | null;
}

interface Waiter {
  type: string;
  resolve: (msg: any) => void;
  reject: (err: Error) => void;
  timer: number | null;
}

let worker: any = null;
let workerLoaded = false;
let refVoiceReady = false;
let loadPromise: Promise<void> | null = null;

let status: PocketStatus = { phase: 'idle', detail: '' };
const statusListeners = new Set<(next: PocketStatus) => void>();

let audioContext: AudioContext | null = null;
let player: PocketPlayer | null = null;
let playerPromise: Promise<PocketPlayer> | null = null;
let audioSessionUnlocked = false;

let requestSeq = 0;
let current: ActiveRequest | null = null;
let queued: { text: string; callbacks: PocketSpeakCallbacks } | null = null;
let generationInFlight = false;
let awaitingStop = false;
let stopSafetyTimer: number | null = null;

const waiters: Waiter[] = [];

// ── Voice choice helpers (shared with the narration hook and audio unlock) ──

export function getStoredVoiceChoice(): string {
  try {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(VOICE_KEY) || '';
  } catch {
    return '';
  }
}

export function defaultVoiceChoice(): string {
  return getStoredVoiceChoice() || AI_VOICE_ID;
}

export function isAiVoiceSelected(): boolean {
  return defaultVoiceChoice() === AI_VOICE_ID;
}

// ── Status subscription ──

export function getPocketStatus(): PocketStatus {
  return status;
}

export function subscribePocketStatus(listener: (next: PocketStatus) => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

function setStatus(phase: PocketPhase, detail: string): void {
  if (status.phase === phase && status.detail === detail) return;
  status = { phase, detail };
  for (const listener of Array.from(statusListeners)) {
    try {
      listener(status);
    } catch {
      /* ignore listener errors */
    }
  }
}

// ── Waiters for worker replies ──

function waitFor(type: string, timeoutMs?: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const waiter: Waiter = { type, resolve, reject, timer: null };
    if (timeoutMs) {
      waiter.timer = window.setTimeout(() => {
        const index = waiters.indexOf(waiter);
        if (index >= 0) waiters.splice(index, 1);
        reject(new Error('The AI voice engine did not respond in time.'));
      }, timeoutMs);
    }
    waiters.push(waiter);
  });
}

function resolveWaiters(type: string, msg: any): void {
  for (const waiter of waiters.slice()) {
    if (waiter.type !== type) continue;
    const index = waiters.indexOf(waiter);
    if (index >= 0) waiters.splice(index, 1);
    if (waiter.timer) window.clearTimeout(waiter.timer);
    waiter.resolve(msg);
  }
}

function rejectAllWaiters(error: Error): void {
  for (const waiter of waiters.splice(0)) {
    if (waiter.timer) window.clearTimeout(waiter.timer);
    waiter.reject(error);
  }
}

// ── Audio context, worklet player and iOS audio unlock ──

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function createAudioContext(): AudioContext {
  const Ctor: any = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) throw new Error('Web Audio is not supported in this browser.');
  try {
    return new Ctor({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' }) as AudioContext;
  } catch {
    return new Ctor() as AudioContext;
  }
}

function getAudioContext(): AudioContext {
  if (!audioContext) audioContext = createAudioContext();
  return audioContext;
}

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!input.length || fromRate === toRate) return input;
  const ratio = toRate / fromRate;
  const out = new Float32Array(Math.max(1, Math.round(input.length * ratio)));
  for (let i = 0; i < out.length; i++) {
    const src = i / ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = src - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

function toContextRate(data: Float32Array): Float32Array {
  const rate = audioContext?.sampleRate || SAMPLE_RATE;
  if (rate === SAMPLE_RATE) return data;
  return resampleLinear(data, SAMPLE_RATE, rate);
}

function handlePlaybackEnded(): void {
  const req = current;
  if (!req || !req.sent || req.finished) return;
  if (req.streamEnded) finishRequest(req);
}

async function ensureAudio(): Promise<PocketPlayer> {
  // Create the context synchronously so a click or key press can unlock it.
  const ctx = getAudioContext();

  if (!audioSessionUnlocked && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    audioSessionUnlocked = true;
    try {
      const silence = new Audio(SILENT_AUDIO_URL);
      silence.volume = 0.01;
      await silence.play().catch(() => { /* ignore */ });
      silence.pause();
      silence.remove?.();
    } catch {
      /* ignore */
    }
  }

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      /* ignore */
    }
  }

  if (!playerPromise) {
    playerPromise = (async () => {
      const moduleUrl = WORKLET_URL;
      const mod: any = await import(/* @vite-ignore */ moduleUrl);
      const instance = new mod.PCMPlayerWorklet(ctx) as PocketPlayer;
      instance.addEventListener('audioEnded', handlePlaybackEnded);
      await instance.initPromise;
      player = instance;
      return instance;
    })().catch((error) => {
      playerPromise = null;
      throw error;
    });
  }

  return playerPromise;
}

// Called on the first touch or key press so later speech can start without a gesture.
export async function unlockPocketAudio(): Promise<void> {
  try {
    await ensureAudio();
  } catch {
    /* voice is optional */
  }
}

// ── Worker setup (Web Worker, or main-thread shim on iOS Safari) ──

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pocket-voice="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if ((window as any).MainThreadWorkerShim) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('The Safari speech fallback did not load.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.pocketVoice = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('The Safari speech fallback did not load.'));
    document.head.appendChild(script);
  });
}

function handleWorkerCrash(): void {
  const message = 'The AI voice engine stopped unexpectedly.';
  rejectAllWaiters(new Error(message));
  try {
    worker?.terminate?.();
  } catch {
    /* ignore */
  }
  worker = null;
  workerLoaded = false;
  refVoiceReady = false;
  loadPromise = null;
  generationInFlight = false;
  awaitingStop = false;
  if (stopSafetyTimer) {
    window.clearTimeout(stopSafetyTimer);
    stopSafetyTimer = null;
  }
  setStatus('error', message);
  const req = current;
  if (req && !req.finished) {
    current = null;
    req.finished = true;
    stopWordTimer(req);
    if (req.safetyTimer) {
      window.clearTimeout(req.safetyTimer);
      req.safetyTimer = null;
    }
    try {
      req.callbacks.onError?.(message);
    } catch {
      /* ignore */
    }
  }
  maybeStartNext();
}

async function ensureWorker(): Promise<void> {
  if (worker) return;

  if (isIOSDevice()) {
    // iOS Safari limits worker memory. Run inference on the main thread instead.
    await loadScript(SHIM_URL);
    const Shim = (window as any).MainThreadWorkerShim;
    if (!Shim) throw new Error('The Safari speech fallback did not load.');
    const instance = new Shim('/inference-worker.js');
    attachWorker(instance);
    worker = instance;
  } else {
    if (typeof Worker === 'undefined') {
      throw new Error('This browser does not support background workers.');
    }
    const instance = new Worker(WORKER_URL);
    attachWorker(instance);
    worker = instance;
  }
}

function attachWorker(instance: any): void {
  instance.onmessage = (event: any) => handleWorkerMessage(event?.data);
  instance.onerror = () => handleWorkerCrash();
  // The main-thread shim can queue messages that arrive before onmessage is set.
  if (typeof instance._flushPendingOutbound === 'function') instance._flushPendingOutbound();
}

// ── Worker messages ──

function handleWorkerMessage(msg: any): void {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'status': {
      if (msg.state === 'loading' && status.phase === 'loading' && msg.status) {
        setStatus('loading', String(msg.status));
      }
      break;
    }

    case 'loaded': {
      workerLoaded = true;
      resolveWaiters('loaded', msg);
      break;
    }

    case 'voice_encoded': {
      resolveWaiters('voice_encoded', msg);
      break;
    }

    case 'audio_chunk': {
      const req = current;
      if (!req || !req.sent || req.finished) break;
      const pcm = msg.data instanceof Float32Array ? msg.data : new Float32Array(msg.data);
      if (!pcm.length) break;

      if (!req.receivedAudio) {
        req.receivedAudio = true;
        req.playbackStart = performance.now();
        startWordTimer(req);
      }
      req.totalSamples += pcm.length;
      req.totalAudioMs = Math.max(req.totalAudioMs, (req.totalSamples / SAMPLE_RATE) * 1000);

      if (player) {
        try {
          player.playAudio(toContextRate(pcm));
        } catch {
          /* ignore playback error; the safety timer will end the request */
        }
      }
      break;
    }

    case 'stream_ended': {
      generationInFlight = false;
      if (stopSafetyTimer) {
        window.clearTimeout(stopSafetyTimer);
        stopSafetyTimer = null;
      }
      if (awaitingStop) {
        awaitingStop = false;
        maybeStartNext();
        break;
      }
      const req = current;
      if (req && req.sent && !req.finished) {
        req.streamEnded = true;
        if (req.totalSamples > 0) req.totalAudioMs = (req.totalSamples / SAMPLE_RATE) * 1000;
        try {
          player?.notifyStreamEnded();
        } catch {
          /* ignore */
        }
        if (!req.receivedAudio) {
          finishRequest(req);
        } else if (!req.safetyTimer) {
          // Never let one stream hang the lesson if the worklet goes quiet.
          req.safetyTimer = window.setTimeout(() => {
            if (current === req && !req.finished) finishRequest(req);
          }, req.totalAudioMs + 5000);
        }
      }
      maybeStartNext();
      break;
    }

    case 'error': {
      const text = String(msg.error || 'Unknown voice model error');
      rejectAllWaiters(new Error(text));
      setStatus('error', text);
      const req = current;
      if (req && req.sent && !req.finished) {
        current = null;
        req.finished = true;
        stopWordTimer(req);
        if (req.safetyTimer) {
          window.clearTimeout(req.safetyTimer);
          req.safetyTimer = null;
        }
        try {
          req.callbacks.onError?.(text);
        } catch {
          /* ignore */
        }
      }
      break;
    }

    default:
      break;
  }
}

// ── Loading the models and cloning /my-voice.m4a ──

function decodeAudio(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    try {
      const maybe: any = ctx.decodeAudioData(data, done, fail);
      if (maybe && typeof maybe.then === 'function') {
        maybe.then(done, fail);
      }
    } catch (error) {
      fail(error);
    }
  });
}

async function resampleTo24k(ctx: AudioContext, buffer: AudioBuffer): Promise<Float32Array> {
  const source = buffer.getChannelData(0);
  if (buffer.sampleRate === SAMPLE_RATE) return new Float32Array(source);
  const Offline: any = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Offline) return resampleLinear(new Float32Array(source), buffer.sampleRate, SAMPLE_RATE);
  try {
    const frames = Math.max(1, Math.ceil(buffer.duration * SAMPLE_RATE));
    const offline = new Offline(1, frames, SAMPLE_RATE);
    const node = offline.createBufferSource();
    node.buffer = buffer;
    node.connect(offline.destination);
    node.start(0);
    const rendered = await offline.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  } catch {
    return resampleLinear(new Float32Array(source), buffer.sampleRate, SAMPLE_RATE);
  }
}

export function preloadPocketVoice(): Promise<void> {
  if (workerLoaded && refVoiceReady) {
    if (status.phase !== 'ready') setStatus('ready', 'AI cloned voice ready');
    return Promise.resolve();
  }
  if (!loadPromise) {
    loadPromise = doPreload().catch((error) => {
      loadPromise = null;
      const message = error instanceof Error ? error.message : String(error);
      setStatus('error', message);
      throw error;
    });
  }
  return loadPromise;
}

async function doPreload(): Promise<void> {
  setStatus('loading', 'Starting the AI voice model…');
  await ensureWorker();

  if (!workerLoaded) {
    const loaded = waitFor('loaded', 300000);
    worker!.postMessage({ type: 'load' });
    await loaded;
    workerLoaded = true;
  }

  if (!refVoiceReady) {
    setStatus('loading', "Loading President Louie's cloned voice…");
    const ctx = getAudioContext();
    const response = await fetch(VOICE_SAMPLE_URL, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`Could not load the voice sample (${response.status}).`);
    const arrayBuffer = await response.arrayBuffer();
    let decoded: AudioBuffer;
    try {
      decoded = await decodeAudio(ctx, arrayBuffer);
    } catch {
      throw new Error('Could not decode the voice sample.');
    }
    const pcm = await resampleTo24k(ctx, decoded);
    const maxSamples = SAMPLE_RATE * 10;
    const clipped = pcm.length > maxSamples ? pcm.slice(0, maxSamples) : new Float32Array(pcm);

    const encoded = waitFor('voice_encoded', 180000);
    worker!.postMessage({ type: 'encode_voice', data: { audio: clipped } }, [clipped.buffer]);
    await encoded;
    refVoiceReady = true;
  }

  setStatus('ready', 'AI cloned voice ready');
}

// ── Speech playback ──

function stopWordTimer(req: ActiveRequest): void {
  if (req.wordTimer !== null) {
    window.clearInterval(req.wordTimer);
    req.wordTimer = null;
  }
}

function startWordTimer(req: ActiveRequest): void {
  if (!req.callbacks.onWord || req.wordTimer !== null) return;
  req.wordTimer = window.setInterval(() => {
    if (current !== req || req.finished || !req.callbacks.onWord) return;
    const elapsed = performance.now() - req.playbackStart;
    const total = Math.max(500, req.totalAudioMs);
    const fraction = Math.min(0.995, elapsed / total);
    try {
      req.callbacks.onWord(Math.floor(fraction * req.text.length));
    } catch {
      /* ignore */
    }
  }, 100);
}

function clearStopTimer(): void {
  if (stopSafetyTimer) {
    window.clearTimeout(stopSafetyTimer);
    stopSafetyTimer = null;
  }
}

function requestWorkerStop(): void {
  if (!worker) {
    generationInFlight = false;
    awaitingStop = false;
    clearStopTimer();
    return;
  }
  if (awaitingStop) return;
  awaitingStop = true;
  try {
    worker.postMessage({ type: 'stop' });
  } catch {
    /* ignore */
  }
  clearStopTimer();
  stopSafetyTimer = window.setTimeout(() => {
    stopSafetyTimer = null;
    if (awaitingStop) {
      awaitingStop = false;
      generationInFlight = false;
      maybeStartNext();
    }
  }, 2500);
}

function finishRequest(req: ActiveRequest): void {
  if (req.finished) return;
  req.finished = true;
  stopWordTimer(req);
  if (req.safetyTimer) {
    window.clearTimeout(req.safetyTimer);
    req.safetyTimer = null;
  }
  if (current === req) current = null;
  try {
    req.callbacks.onEnd?.();
  } catch {
    /* ignore */
  }
  maybeStartNext();
}

function interruptCurrent(notify: boolean): void {
  queued = null;
  const req = current;
  if (req) {
    current = null;
    req.finished = true;
    stopWordTimer(req);
    if (req.safetyTimer) {
      window.clearTimeout(req.safetyTimer);
      req.safetyTimer = null;
    }
    if (notify) {
      try {
        req.callbacks.onInterrupted?.();
      } catch {
        /* ignore */
      }
    }
  }
  if (player) {
    try {
      player.reset();
    } catch {
      /* ignore */
    }
  }
  if (generationInFlight) requestWorkerStop();
}

function maybeStartNext(): void {
  if (!queued || current || generationInFlight || awaitingStop) return;
  const next = queued;
  queued = null;
  const req: ActiveRequest = {
    id: ++requestSeq,
    text: next.text,
    callbacks: next.callbacks,
    sent: false,
    receivedAudio: false,
    totalSamples: 0,
    streamEnded: false,
    finished: false,
    playbackStart: 0,
    totalAudioMs: Math.max(800, (next.text.length / 13.5) * 1000),
    wordTimer: null,
    safetyTimer: null,
  };
  current = req;
  void runRequest(req);
}

async function runRequest(req: ActiveRequest): Promise<void> {
  try {
    await preloadPocketVoice();
    if (current !== req) return;

    const activePlayer = await ensureAudio();
    if (current !== req) return;

    if (audioContext && audioContext.state === 'suspended') {
      try {
        await audioContext.resume();
      } catch {
        /* ignore */
      }
    }
    await activePlayer.initPromise;
    if (current !== req) return;

    activePlayer.reset();
    req.sent = true;
    generationInFlight = true;
    worker!.postMessage({ type: 'generate', data: { text: req.text, voice: 'custom' } });
  } catch (error) {
    if (current !== req) return;
    current = null;
    req.finished = true;
    stopWordTimer(req);
    const message = error instanceof Error ? error.message : String(error);
    try {
      req.callbacks.onError?.(message);
    } catch {
      /* ignore */
    }
    maybeStartNext();
  }
}

// Speak text with the cloned voice. A new call replaces the current speech.
export function speakPocket(text: string, callbacks: PocketSpeakCallbacks = {}): void {
  const clean = String(text || '').trim();
  if (!clean) return;

  interruptCurrent(true);
  queued = { text: clean, callbacks };

  // Create or unlock the audio session while the caller still has a user gesture.
  void ensureAudio().catch(() => { /* handled by runRequest */ });

  maybeStartNext();
}

// Stop speaking and drop any queued speech.
export function stopPocket(): void {
  interruptCurrent(true);
  maybeStartNext();
}
