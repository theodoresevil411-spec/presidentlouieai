import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { getSetting, setSetting, run, now, logError } from './db.js';
import { encryptSecret, decryptSecret } from './secrets.js';
import { defaultAIConfig, DEFAULT_PROMPTS, normalizeRecovery } from './seed.js';

const execFileAsync = promisify(execFile);
let HERE = process.cwd();
try { HERE = path.dirname(fileURLToPath(import.meta.url)); } catch { /* bundled without import.meta */ }
const STT_SCRIPT = path.join(HERE, 'stt.ps1');
const IS_WINDOWS = process.platform === 'win32';

export class AIUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AIUnavailableError';
  }
}

export function getAIConfig() {
  const defaults = defaultAIConfig();
  const saved = getSetting('ai_config', {}) || {};
  return {
    ...defaults,
    ...saved,
    prompts: { ...DEFAULT_PROMPTS, ...(saved.prompts || {}) },
  };
}

export function getPublicAIConfig() {
  const c = getAIConfig();
  return {
    provider: c.provider,
    baseUrl: c.baseUrl,
    model: c.model,
    hasKey: Boolean(c.apiKeyEnc),
    transcriptionModel: c.transcriptionModel,
    temperature: c.temperature,
    maxTokens: c.maxTokens,
    enabled: c.enabled !== false,
    systemPrompt: c.systemPrompt || '',
    prompts: c.prompts,
  };
}

export function saveAIConfig(patch = {}) {
  const current = getAIConfig();
  const next = { ...current };
  for (const key of ['provider', 'baseUrl', 'model', 'transcriptionModel', 'temperature', 'maxTokens', 'enabled', 'systemPrompt', 'prompts']) {
    if (patch[key] !== undefined) next[key] = patch[key];
  }
  if (patch.provider) next.provider = String(patch.provider).toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (patch.baseUrl) next.baseUrl = String(patch.baseUrl).replace(/\/+$/, '');
  if (patch.temperature !== undefined) next.temperature = Math.max(0, Math.min(1.5, Number(patch.temperature) || 0.5));
  if (patch.maxTokens !== undefined) next.maxTokens = Math.max(64, Math.min(4096, Number(patch.maxTokens) || 700));
  if (patch.prompts && typeof patch.prompts === 'object') next.prompts = { ...current.prompts, ...patch.prompts };
  if (patch.clearKey) next.apiKeyEnc = null;
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKeyEnc = encryptSecret(patch.apiKey.trim());
  setSetting('ai_config', next);
  return getPublicAIConfig();
}

let aiStatusCache = { key: '', at: 0, value: null };
function aiAvailabilityKey(c, flags) {
  return JSON.stringify([c.provider, c.baseUrl || '', c.model || '', c.apiKeyEnc ? 'key' : 'none', c.enabled !== false, flags.aiEnhancement !== false]);
}

// True when AI is turned on and the last quick probe did not prove it unreachable.
// Before the first probe this stays true so a fresh provider can be tried once.
export function aiEnabled() {
  const c = getAIConfig();
  const flags = getSetting('feature_flags', {}) || {};
  if (!(c.enabled !== false && flags.aiEnhancement !== false)) return false;
  const cached = aiStatusCache;
  if (cached.value && cached.key === aiAvailabilityKey(c, flags) && Date.now() - cached.at < 60_000 && !cached.value.available) return false;
  return true;
}

// Short, cached provider check so the UI can say truthfully whether replies come
// from a model or from the built-in local reasoning engine.
export async function getAIStatus({ force = false } = {}) {
  const c = getAIConfig();
  const flags = getSetting('feature_flags', {}) || {};
  const enabled = c.enabled !== false && flags.aiEnhancement !== false;
  const key = aiAvailabilityKey(c, flags);
  const cached = aiStatusCache;
  if (!force && cached.value && cached.key === key && Date.now() - cached.at < 60_000) return cached.value;
  let available = false, mode = 'local', detail = '';
  if (!enabled) {
    detail = 'AI enhancement is turned off. Using the local reasoning engine.';
  } else if (c.provider === 'ollama') {
    try {
      const res = await fetch(endpoint(c.baseUrl || 'http://127.0.0.1:11434', '/api/tags'), { signal: AbortSignal.timeout(800) });
      if (res.ok) {
        const data = await res.json();
        const models = (data.models || []).map((m) => m.name);
        available = models.some((m) => m === c.model || m.startsWith(`${c.model}:`) || c.model.startsWith(m));
        if (available) { mode = 'ollama'; detail = `Ollama · ${c.model}`; }
        else detail = `Ollama is running, but model ${c.model} is not installed. Using the local reasoning engine.`;
      } else {
        detail = `Ollama returned HTTP ${res.status}. Using the local reasoning engine.`;
      }
    } catch {
      detail = 'Ollama is not reachable. Using the local reasoning engine.';
    }
  } else {
    available = Boolean(c.apiKeyEnc);
    if (available) { mode = 'remote'; detail = `${c.provider} · ${c.model} (key stored)`; }
    else detail = 'No API key is stored. Using the local reasoning engine.';
  }
  const value = { available, mode, provider: c.provider, model: c.model, detail };
  aiStatusCache = { key, at: Date.now(), value };
  return value;
}

function logUsage(userId, task, cfg, latencyMs, promptChars, outputChars, success, error = '') {
  try {
    run(
      'INSERT INTO ai_usage(user_id, task, provider, model, latency_ms, prompt_chars, output_chars, success, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      userId || null, task, cfg.provider, cfg.model, Math.round(latencyMs), promptChars, outputChars, success ? 1 : 0, String(error).slice(0, 300), now()
    );
  } catch { /* usage logging must never break a request */ }
}

export function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  try { return JSON.parse(s); } catch { /* continue */ }
  const first = s.search(/[\[{]/);
  if (first >= 0) {
    const open = s[first];
    const close = open === '{' ? '}' : ']';
    let depth = 0, inStr = false, esc = false;
    for (let i = first; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === open) depth++;
      else if (ch === close) {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(s.slice(first, i + 1)); } catch { return null; }
        }
      }
    }
  }
  return null;
}

function endpoint(baseUrl, suffix) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  if (suffix.startsWith('/api/') && /:11434$/.test(base)) return `${base}${suffix}`;
  return `${base}${suffix}`;
}

export async function callAI({ task = 'chat', system = '', prompt = '', history = [], json = false, temperature, maxTokens, userId = null, timeoutMs = 60000, configOverride = null } = {}) {
  const cfg = configOverride ? { ...getAIConfig(), ...configOverride } : getAIConfig();
  if (!configOverride && !aiEnabled()) throw new AIUnavailableError('AI enhancement is turned off or no provider is available.');
  const started = performance.now();
  const promptChars = String(system).length + String(prompt).length + history.reduce((n, m) => n + String(m.content || '').length, 0);
  const apiKey = configOverride?.apiKey || decryptSecret(cfg.apiKeyEnc);
  let text = '';
  let modelUsed = cfg.model;

  try {
    if (cfg.provider === 'ollama') {
      const messages = [];
      if (system) messages.push({ role: 'system', content: system });
      for (const m of history) messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') });
      messages.push({ role: 'user', content: prompt });
      const res = await fetch(endpoint(cfg.baseUrl || 'http://127.0.0.1:11434', '/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: cfg.model, messages, stream: false, format: json ? 'json' : undefined,
          options: { temperature: temperature ?? cfg.temperature ?? 0.55, num_predict: maxTokens ?? cfg.maxTokens ?? 700 },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      text = String(data.message?.content || data.response || '').trim();
      modelUsed = data.model || cfg.model;
    } else {
      if (!apiKey) throw new Error(`No API key is stored for provider "${cfg.provider}".`);
      const isGroq = cfg.provider === 'groq';
      const isGptOss = isGroq && /gpt-oss/i.test(String(cfg.model || ''));
      const isReasoningGroq = isGroq && /gpt-oss|qwen/i.test(String(cfg.model || ''));
      const messages = [];
      if (system) messages.push({ role: 'system', content: system });
      for (const m of history) messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') });
      messages.push({ role: 'user', content: prompt });
      // Groq's GPT-OSS models work best without a system role: move the instructions into the first user message.
      if (isGptOss && system) {
        const firstUser = messages.find((m) => m.role === 'user');
        if (firstUser) firstUser.content = `Instructions: ${system}\n\n${firstUser.content}`;
        const systemIndex = messages.findIndex((m) => m.role === 'system');
        if (systemIndex >= 0) messages.splice(systemIndex, 1);
      }
      const base = cfg.baseUrl || (isGroq ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1');
      const outputTokens = maxTokens ?? cfg.maxTokens ?? 700;
      const res = await fetch(`${base.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: cfg.model, messages,
          temperature: temperature ?? cfg.temperature ?? 0.55,
          ...(isGroq
            ? { max_completion_tokens: isReasoningGroq ? Math.max(outputTokens, 384) : outputTokens, ...(isReasoningGroq ? { reasoning_effort: 'low' } : {}) }
            : { max_tokens: outputTokens }),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`AI provider returned HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      text = String(data.choices?.[0]?.message?.content || '').trim();
      modelUsed = data.model || cfg.model;
    }
    if (!text) throw new Error('The AI provider returned an empty response.');
    const latency = performance.now() - started;
    logUsage(userId, task, { ...cfg, model: modelUsed }, latency, promptChars, text.length, true);
    return { text, engine: `${cfg.provider}:${modelUsed}`, provider: cfg.provider, model: modelUsed, latencyMs: Math.round(latency) };
  } catch (err) {
    const latency = performance.now() - started;
    logUsage(userId, task, cfg, latency, promptChars, 0, false, err.message);
    logError('warn', 'ai', `Task "${task}" failed: ${err.message}`);
    throw new AIUnavailableError(err.name === 'TimeoutError' ? 'The AI provider timed out.' : err.message);
  }
}

export async function aiJSON(opts) {
  const result = await callAI({ ...opts, json: true });
  const parsed = extractJson(result.text);
  if (!parsed) throw new AIUnavailableError('The AI provider returned text that was not valid JSON.');
  return { ...result, data: parsed };
}

export function cleanProse(text) {
  let s = String(text || '').trim();
  // Remove roleplay stage directions such as "(Adjusts spectacles, smiling)" at the start or on their own line.
  s = s.replace(/^(?:\s*\([^)\n]{1,90}\)\s*)+/, '');
  s = s.replace(/^\s*\*[^*\n]{1,90}\*\s*/g, '');
  s = s.replace(/^\s*\[[^\]\n]{1,90}\]\s*/g, '');
  return s.trim();
}

export async function callWithFallback({ task, system, prompt, history, json, userId, timeoutMs, temperature, maxTokens }) {
  if (aiEnabled()) {
    try {
      const res = json ? await aiJSON({ task, system, prompt, history, userId, timeoutMs, temperature, maxTokens }) : await callAI({ task, system, prompt, history, userId, timeoutMs, temperature, maxTokens });
      return res;
    } catch (err) {
      // Caller supplies the local result. This function only reports failure.
      throw err;
    }
  }
  throw new AIUnavailableError('AI enhancement is off.');
}

export async function checkProvider(override = null) {
  const cfg = { ...getAIConfig(), ...(override || {}) };
  const started = performance.now();
  try {
    if (cfg.provider === 'ollama') {
      const res = await fetch(endpoint(cfg.baseUrl || 'http://127.0.0.1:11434', '/api/tags'), { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { ok: false, provider: cfg.provider, model: cfg.model, error: `HTTP ${res.status}`, latencyMs: Math.round(performance.now() - started) };
      const data = await res.json();
      const models = (data.models || []).map((m) => m.name);
      const found = models.some((m) => m === cfg.model || m.startsWith(`${cfg.model}:`) || cfg.model.startsWith(m));
      return { ok: found, provider: cfg.provider, model: cfg.model, models, error: found ? '' : `Model "${cfg.model}" is not installed in Ollama. Installed: ${models.join(', ') || 'none'}`, latencyMs: Math.round(performance.now() - started) };
    }
    const hasKey = Boolean(override?.apiKey || decryptSecret(cfg.apiKeyEnc));
    return { ok: hasKey, provider: cfg.provider, model: cfg.model, error: hasKey ? '' : 'No API key stored', latencyMs: Math.round(performance.now() - started), configured: hasKey };
  } catch (err) {
    return { ok: false, provider: cfg.provider, model: cfg.model, error: err.message, latencyMs: Math.round(performance.now() - started) };
  }
}

const NO_OPENAI_STT_PROVIDERS = ['ollama', 'gemini', 'openrouter'];

function remoteSttReady(cfg) {
  return Boolean(cfg.apiKeyEnc) && !NO_OPENAI_STT_PROVIDERS.includes(cfg.provider);
}

function sttModel(cfg) {
  const m = String(cfg.transcriptionModel || '').trim();
  if (cfg.provider === 'groq') return (!m || m === 'whisper-1') ? 'whisper-large-v3-turbo' : m;
  return m || 'whisper-1';
}

export function sttStatus() {
  const cfg = getAIConfig();
  const remote = remoteSttReady(cfg);
  return {
    available: remote || IS_WINDOWS,
    engine: remote ? `remote-whisper:${sttModel(cfg)}` : (IS_WINDOWS ? 'windows-system-speech' : 'browser-only'),
    localFallback: IS_WINDOWS,
    remote,
    note: remote
      ? `Server voice transcription is ready (${sttModel(cfg)}). Microphone buttons use the browser speech service first and fall back to this server model.`
      : (IS_WINDOWS ? 'Local Windows Speech Recognition transcribes WAV audio.' : 'Microphone buttons use the browser speech service. For server voice backup and audio uploads, add a free Groq API key in Owner Panel → AI Configuration.'),
  };
}

function wavToMono16k(buffer) {
  try {
    if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null;
    let offset = 12, fmt = null, data = null;
    while (offset + 8 <= buffer.length) {
      const id = buffer.toString('ascii', offset, offset + 4);
      const size = buffer.readUInt32LE(offset + 4);
      const start = offset + 8;
      if (id === 'fmt ') {
        fmt = { format: buffer.readUInt16LE(start), channels: buffer.readUInt16LE(start + 2), rate: buffer.readUInt32LE(start + 4), bits: buffer.readUInt16LE(start + 14) };
      } else if (id === 'data') {
        data = buffer.subarray(start, Math.min(buffer.length, start + size));
      }
      offset = start + size + (size % 2);
    }
    if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16) return null;
    const frameSize = fmt.channels * 2;
    const frames = Math.floor(data.length / frameSize);
    const samples = new Int16Array(frames);
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (let c = 0; c < fmt.channels; c++) sum += data.readInt16LE(i * frameSize + c * 2);
      samples[i] = Math.max(-32768, Math.min(32767, Math.round(sum / fmt.channels)));
    }
    const targetRate = 16000;
    const ratio = fmt.rate / targetRate;
    const outLen = Math.max(1, Math.floor(frames / ratio));
    const out = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos), i1 = Math.min(frames - 1, i0 + 1), f = pos - i0;
      out[i] = Math.round(samples[i0] * (1 - f) + samples[i1] * f);
    }
    const header = Buffer.alloc(44);
    header.write('RIFF', 0); header.writeUInt32LE(36 + out.length * 2, 4); header.write('WAVE', 8); header.write('fmt ', 12);
    header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22); header.writeUInt32LE(targetRate, 24);
    header.writeUInt32LE(targetRate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(out.length * 2, 40);
    return Buffer.concat([header, Buffer.from(out.buffer)]);
  } catch { return null; }
}

async function localWindowsSTT(wavBuffer) {
  if (!IS_WINDOWS) throw new AIUnavailableError('Local speech recognition is only available on Windows.');
  if (typeof wavBuffer === 'string' && fs.existsSync(wavBuffer)) {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', STT_SCRIPT, '-WavPath', wavBuffer], { timeout: 60000, maxBuffer: 1024 * 1024 });
    return stdout.trim();
  }
  const normalized = wavToMono16k(wavBuffer);
  if (!normalized) throw new AIUnavailableError('Local speech recognition needs WAV audio. Convert the audio to WAV or configure remote Whisper.');
  const tmp = path.join(os.tmpdir(), `louie-stt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
  fs.writeFileSync(tmp, normalized);
  try {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', STT_SCRIPT, '-WavPath', tmp], { timeout: 60000, maxBuffer: 1024 * 1024 });
    return stdout.trim();
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  }
}

export async function transcribeAudio({ buffer, filename = 'audio.wav', mimetype = 'audio/wav', userId = null }) {
  const cfg = getAIConfig();
  const apiKey = decryptSecret(cfg.apiKeyEnc);
  const errors = [];
  // Remote OpenAI-compatible Whisper when a compatible key is configured (Groq and OpenAI both support this).
  if (apiKey && !NO_OPENAI_STT_PROVIDERS.includes(cfg.provider)) {
    try {
      const model = sttModel(cfg);
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mimetype || 'audio/wav' }), filename);
      form.append('model', model);
      const base = (cfg.baseUrl || (cfg.provider === 'groq' ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')).replace(/\/+$/, '');
      const res = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 200);
        if (res.status === 429) throw new Error('The speech service is busy or its free daily limit is reached. Try again later.');
        throw new Error(`Whisper endpoint returned HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
      }
      const data = await res.json();
      return { text: String(data.text || '').trim(), engine: `whisper:${model}` };
    } catch (err) {
      errors.push(`Remote transcription failed: ${err.message}`);
      logError('warn', 'stt', `Remote transcription failed: ${err.message}`);
    }
  }
  if (IS_WINDOWS) {
    try {
      const text = await localWindowsSTT(buffer);
      return { text, engine: 'windows-system-speech' };
    } catch (err) {
      errors.push(`Local transcription failed: ${err.message}`);
    }
  }
  throw new AIUnavailableError(errors.join(' ') || 'Voice transcription is not set up on the server. Use Chrome, Edge, or Safari, or ask the owner to add a free Groq API key in Owner Panel → AI Configuration.');
}

export async function evaluateWithAI(task, system, prompt, userId, fallback = null) {
  if (!aiEnabled()) return fallback;
  try {
    const res = await aiJSON({ task, system, prompt, userId, maxTokens: 500, timeoutMs: 45000 });
    return { ...res.data, engine: res.engine };
  } catch {
    return fallback;
  }
}

export async function testAIPrompt({ prompt, system = '', temperature = 0.2, maxTokens = 90, userId = null } = {}) {
  const cfg = getAIConfig();
  return callAI({
    task: 'ai_test',
    system: system || 'You are President Louie AI in a diagnostic test. Reply concisely and accurately.',
    prompt: String(prompt || 'Reply with exactly: PRESIDENT LOUIE AI ONLINE'),
    temperature, maxTokens, timeoutMs: 40000, configOverride: cfg, userId,
  });
}

export function recoverOwnerRecoveryHash() {
  return normalizeRecovery(process.env.OWNER_RECOVERY_CODE || '');
}
