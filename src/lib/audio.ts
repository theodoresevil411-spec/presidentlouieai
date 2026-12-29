// Browser audio helpers: PCM WAV encoding/recording and speech-to-text upload.
export function encodeWav(samples: Float32Array, inputRate: number, targetRate = 16000): Blob {
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio; const i0 = Math.floor(pos); const i1 = Math.min(samples.length - 1, i0 + 1); const f = pos - i0;
    const s = (samples[i0] || 0) * (1 - f) + (samples[i1] || 0) * f;
    const c = Math.max(-1, Math.min(1, s));
    out[i] = c < 0 ? c * 0x8000 : c * 0x7fff;
  }
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + out.length * 2, true); writeStr(8, 'WAVE'); writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, out.length * 2, true);
  return new Blob([header, out.buffer], { type: 'audio/wav' });
}

function concatFloat(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Float32Array(total); let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

export class WavStreamRecorder {
  private ctx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private proc: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private buffered = 0;
  private sampleRate = 48000;
  private closed = false;
  private chunkFrames: number;
  onChunk?: (blob: Blob) => void;
  onLevel?: (level: number) => void;

  constructor(private stream: MediaStream, opts: { chunkSeconds?: number; onChunk?: (blob: Blob) => void; onLevel?: (level: number) => void } = {}) {
    this.chunkFrames = Math.max(0, (opts.chunkSeconds || 0)) * 16000;
    this.onChunk = opts.onChunk; this.onLevel = opts.onLevel;
  }

  async start() {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AC();
    this.sampleRate = this.ctx.sampleRate;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.proc.onaudioprocess = (e: AudioProcessingEvent) => {
      if (this.closed) return;
      const input = e.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length); copy.set(input);
      this.chunks.push(copy); this.buffered += copy.length;
      if (this.onLevel) { let sum = 0; for (let i = 0; i < copy.length; i += 8) sum += copy[i] * copy[i]; this.onLevel(Math.min(1, Math.sqrt(sum / (copy.length / 8)) * 6)); }
      if (this.chunkFrames && this.buffered >= this.chunkFrames) this.flush(true);
    };
    this.source.connect(this.proc); this.proc.connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch { /* ignore */ } }
  }

  private flush(emit: boolean): Blob | null {
    if (!this.buffered) return null;
    const samples = concatFloat(this.chunks); this.chunks = []; this.buffered = 0;
    const blob = encodeWav(samples, this.sampleRate, 16000);
    if (emit) this.onChunk?.(blob);
    return blob;
  }

  async stop(): Promise<Blob | null> {
    if (this.closed) return null;
    this.closed = true;
    document.querySelectorAll('audio[data-louie-recorder]').forEach(() => undefined);
    try { this.source?.disconnect(); this.proc?.disconnect(); } catch { /* ignore */ }
    const final = this.flush(false);
    try { await this.ctx?.close(); } catch { /* ignore */ }
    return final;
  }

  async abort() {
    this.closed = true;
    try { this.source?.disconnect(); this.proc?.disconnect(); await this.ctx?.close(); } catch { /* ignore */ }
    this.chunks = []; this.buffered = 0;
  }
}

export async function unlockAudioContext() {
  try { const AC = window.AudioContext || (window as any).webkitAudioContext; const ctx = new AC(); if (ctx.state === 'suspended') await ctx.resume(); await ctx.close(); } catch { /* ignore */ }
}

export async function fileToWav(file: File): Promise<Blob> {
  const arrayBuffer = await file.arrayBuffer();
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  const ctx = new AC();
  try {
    const audio = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const ch0 = audio.getChannelData(0);
    let mono = ch0;
    if (audio.numberOfChannels > 1) {
      const ch1 = audio.getChannelData(1); mono = new Float32Array(ch0.length);
      for (let i = 0; i < ch0.length; i++) mono[i] = (ch0[i] + ch1[i]) / 2;
    }
    return encodeWav(mono, audio.sampleRate, 16000);
  } finally { try { await ctx.close(); } catch { /* ignore */ } }
}

export async function transcribeBlob(blob: Blob, filename = 'audio.wav'): Promise<{ text: string; engine: string; note?: string }> {
  const form = new FormData();
  form.append('audio', blob, filename);
  const res = await fetch('/api/transcribe', { method: 'POST', body: form, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Transcription failed (${res.status})`);
  return data;
}
