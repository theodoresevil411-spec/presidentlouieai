import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { all, get, run, now, logActivity, getSetting, setSetting, dbHealth, backupDatabase, pruneBackups, listBackups } from './db.js';
import { authMiddleware, requireOwner } from './auth.js';
import { VERSION, PORT, IS_PROD, DATA_DIR, IS_DESKTOP_SERVER } from './config.js';
import { getAIConfig, getPublicAIConfig, saveAIConfig, checkProvider, testAIPrompt, aiEnabled, AIUnavailableError, sttStatus } from './ai.js';
import { DEFAULT_FEATURES, DEFAULT_PROMPTS } from './seed.js';

const devMode = [authMiddleware, requireOwner, (req, res, next) => {
  if ((req.settings?.mode || 'student') !== 'developer') return res.status(403).json({ error: 'Switch to Developer Mode to use technical diagnostics.' });
  next();
}];
const count = (sql, ...p) => get(sql, ...p)?.n || 0;

function flags() { return { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) }; }

function testSteps() {
  const elements = [
    { id: 'sync-rect', type: 'rect', x: 120, y: 140, w: 220, h: 110, color: '#4d8dff', fill: 'rgba(77,141,255,0.1)', width: 3, radius: 12 },
    { id: 'sync-arrow', type: 'arrow', x: 360, y: 195, x2: 540, y2: 195, color: '#f2c14e', width: 4 },
    { id: 'sync-text', type: 'text', x: 570, y: 174, text: 'SYNC OK', color: '#f4f7ff', size: 32, width: 220, font: 'display', weight: 700 },
  ];
  const steps = [
    { id: 'sync-step-1', title: 'Draw shape', ops: [{ type: 'add', el: elements[0] }] },
    { id: 'sync-step-2', title: 'Connect', ops: [{ type: 'add', el: elements[1] }] },
    { id: 'sync-step-3', title: 'Label', ops: [{ type: 'add', el: elements[2] }] },
  ];
  return { steps, elements };
}

function syncChecksum(elements) {
  const canonical = elements.map((e) => ({ id: e.id, type: e.type, x: e.x ?? null, y: e.y ?? null, text: e.text ?? null }));
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16);
}

function applyOps(steps) {
  let elements = [];
  for (const s of steps || []) {
    for (const op of s.ops || []) {
      if (op.type === 'add' && op.el) elements.push(op.el);
      else if (op.type === 'remove') elements = elements.filter((e) => e.id !== op.id);
      else if (op.type === 'clear') elements = [];
    }
  }
  return elements;
}

function backupList() { return listBackups(); }

async function eventLoopDelayMs() {
  const samples = [];
  for (let i = 0; i < 4; i++) {
    const start = performance.now();
    await new Promise((r) => setTimeout(r, 15));
    samples.push(performance.now() - start - 15);
  }
  return +(samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2);
}

export function registerDeveloperRoutes(app) {
  app.get('/api/dev/overview', ...devMode, async (req, res) => {
    const mem = process.memoryUsage();
    const pub = getPublicAIConfig();
    const metrics = req.app.locals.metrics;
    res.json({
      version: VERSION, serverTime: now(),
      runtime: { node: process.version, platform: process.platform, arch: process.arch, pid: process.pid, uptimeSec: Math.round(process.uptime()), cpuCount: os.cpus().length, loadAvg: os.loadavg().map((n) => +n.toFixed(2)), totalMem: os.totalmem(), freeMem: os.freemem(), appMemoryMb: +(mem.rss / 1048576).toFixed(1), heapUsedMb: +(mem.heapUsed / 1048576).toFixed(1) },
      deployment: { mode: IS_DESKTOP_SERVER ? 'desktop-server' : 'web-server', production: IS_PROD, port: PORT, dataDir: DATA_DIR, desktopShell: req.headers['user-agent']?.includes('Electron') || false, publicUrl: process.env.PUBLIC_URL || null, version: VERSION, buildTime: req.app.locals.startedAt },
      database: { ...dbHealth(), tables: count("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"), users: count('SELECT COUNT(*) AS n FROM users'), lessons: count('SELECT COUNT(*) AS n FROM lessons'), progress: count('SELECT COUNT(*) AS n FROM progress'), debates: count('SELECT COUNT(*) AS n FROM debates'), messages: count('SELECT COUNT(*) AS n FROM messages') },
      ai: { ...pub, apiKeyHidden: true, enabled: aiEnabled() },
      stt: sttStatus(), features: flags(),
      errors: { last24h: count("SELECT COUNT(*) AS n FROM error_logs WHERE created_at >= datetime('now','-1 day')"), warnings: count("SELECT COUNT(*) AS n FROM error_logs WHERE level = 'warn'"), total: count('SELECT COUNT(*) AS n FROM error_logs') },
      metrics: { requests: metrics.requests, errors: metrics.errors, avgResponseMs: metrics.requests ? +(metrics.totalMs / metrics.requests).toFixed(1) : 0, startedAt: metrics.startedAt },
      backups: backupList().slice(0, 5), flagsAvailable: Object.keys(DEFAULT_FEATURES),
    });
  });

  app.get('/api/dev/logs', ...devMode, (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 80));
    const level = String(req.query.level || '');
    let rows = all('SELECT id, level, source, message, stack, created_at FROM error_logs ORDER BY id DESC LIMIT 500');
    if (level && level !== 'all') rows = rows.filter((r) => r.level === level);
    res.json({ logs: rows.slice(0, limit).map((r) => ({ id: r.id, level: r.level, source: r.source, message: r.message, stack: r.stack, createdAt: r.created_at })) });
  });

  app.delete('/api/dev/logs', ...devMode, (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirmation required to clear error logs.' });
    run('DELETE FROM error_logs');
    logActivity(req.user.id, 'logs_cleared', 'Error logs cleared from Developer Mode');
    res.json({ ok: true });
  });

  app.get('/api/dev/performance', ...devMode, async (req, res) => {
    const mem = process.memoryUsage();
    const metrics = req.app.locals.metrics;
    const delay = await eventLoopDelayMs();
    const topPaths = Object.entries(metrics.byPath || {}).map(([p, v]) => ({ path: p, hits: v.hits, avgMs: +(v.totalMs / Math.max(1, v.hits)).toFixed(2), errors: v.errors })).sort((a, b) => b.hits - a.hits).slice(0, 12);
    const db = dbHealth();
    const ai24 = get("SELECT COUNT(*) AS calls, SUM(success) AS ok, AVG(latency_ms) AS avgMs FROM ai_usage WHERE created_at >= datetime('now','-1 day')");
    res.json({
      capturedAt: now(), eventLoopDelayMs: delay, cpuLoad: os.loadavg().map((n) => +n.toFixed(2)),
      memory: { rssMb: +(mem.rss / 1048576).toFixed(1), heapUsedMb: +(mem.heapUsed / 1048576).toFixed(1), heapTotalMb: +(mem.heapTotal / 1048576).toFixed(1), externalMb: +(mem.external / 1048576).toFixed(1), systemFreeMb: Math.round(os.freemem() / 1048576) },
      uptimeSec: Math.round(process.uptime()), requests: { total: metrics.requests, errors: metrics.errors, avgMs: metrics.requests ? +(metrics.totalMs / metrics.requests).toFixed(2) : 0, topPaths },
      database: { latencyMs: db.latencyMs, sizeBytes: db.sizeBytes, ok: db.ok },
      ai24h: { calls: ai24?.calls || 0, success: ai24?.ok || 0, avgLatencyMs: Math.round(ai24?.avgMs || 0) },
    });
  });

  app.get('/api/dev/api-status', ...devMode, async (req, res) => {
    const checks = [];
    const db = dbHealth();
    checks.push({ id: 'database', name: 'SQLite database', ok: db.ok, detail: db.ok ? `quick_check ok · ${db.latencyMs} ms` : (db.error || 'failed'), latencyMs: db.latencyMs });
    const ai = await checkProvider();
    checks.push({ id: 'ai', name: `AI provider (${ai.provider})`, ok: ai.ok, detail: ai.ok ? `Model ${ai.model} ready` : (ai.error || 'offline'), latencyMs: ai.latencyMs });
    let storageOk = false, storageDetail = '';
    try { const probe = path.join(DATA_DIR, `.write-test-${Date.now()}`); fs.writeFileSync(probe, 'ok'); storageOk = fs.readFileSync(probe, 'utf8') === 'ok'; fs.unlinkSync(probe); storageDetail = `Writable · ${DATA_DIR}`; } catch (err) { storageDetail = err.message; }
    checks.push({ id: 'storage', name: 'Data directory', ok: storageOk, detail: storageDetail });
    const stt = sttStatus();
    checks.push({ id: 'stt', name: 'Speech-to-text', ok: stt.available, detail: stt.note });
    checks.push({ id: 'session', name: 'Session & authorization', ok: true, detail: 'JWT httpOnly cookie · server-side owner role check active' });
    res.json({ checkedAt: now(), ok: checks.every((c) => c.ok), checks });
  });

  app.post('/api/dev/ai-test', ...devMode, async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) return res.status(400).json({ error: 'Enter a test prompt.' });
      if (prompt.length > 2000) return res.status(400).json({ error: 'Test prompt is too long.' });
      const out = await testAIPrompt({ prompt, system: String(req.body?.system || '').slice(0, 1200), temperature: req.body?.temperature, maxTokens: Number(req.body?.maxTokens) || 160, userId: req.user.id });
      res.json({ ok: true, output: out.text, engine: out.engine, provider: out.provider, model: out.model, latencyMs: out.latencyMs });
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof AIUnavailableError ? err.message : 'AI test failed.' });
    }
  });

  app.get('/api/dev/prompts', ...devMode, (req, res) => {
    const cfg = getAIConfig();
    res.json({ prompts: { ...DEFAULT_PROMPTS, ...(cfg.prompts || {}) }, labels: Object.keys(DEFAULT_PROMPTS) });
  });
  app.put('/api/dev/prompts', ...devMode, (req, res) => {
    const input = req.body?.prompts;
    if (!input || typeof input !== 'object') return res.status(400).json({ error: 'Prompts object is required.' });
    const clean = {};
    for (const key of Object.keys(DEFAULT_PROMPTS)) if (typeof input[key] === 'string' && input[key].trim()) clean[key] = input[key].trim().slice(0, 4000);
    const config = saveAIConfig({ prompts: clean });
    logActivity(req.user.id, 'prompts_updated', Object.keys(clean).join(', '));
    res.json({ prompts: config.prompts, message: 'Prompt configuration saved.' });
  });

  app.get('/api/dev/feature-flags', ...devMode, (req, res) => res.json({ flags: flags() }));
  app.put('/api/dev/feature-flags', ...devMode, (req, res) => {
    const patch = req.body?.flags && typeof req.body.flags === 'object' ? req.body.flags : req.body || {};
    const next = { ...flags() };
    for (const key of Object.keys(DEFAULT_FEATURES)) if (patch[key] !== undefined) next[key] = Boolean(patch[key]);
    setSetting('feature_flags', next);
    logActivity(req.user.id, 'features_updated', JSON.stringify(next));
    res.json({ flags: next, message: 'Feature flags updated.' });
  });

  app.get('/api/dev/whiteboard-sync-test', ...devMode, (req, res) => {
    const t = testSteps();
    res.json({ id: 'drawing-sync-v1', steps: t.steps, note: 'Apply these steps in order and compute a checksum over [{id,type,x,y,text}], then POST it back.' });
  });
  app.post('/api/dev/whiteboard-sync-test', ...devMode, (req, res) => {
    const steps = Array.isArray(req.body?.steps) ? req.body.steps : testSteps().steps;
    const elements = applyOps(steps);
    const expectedChecksum = syncChecksum(elements);
    res.json({ expectedChecksum, count: elements.length, passed: req.body?.clientChecksum === expectedChecksum, checkedAt: now() });
  });

  app.get('/api/dev/usage', ...devMode, (req, res) => {
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(); d.setUTCDate(d.getUTCDate() - i); days.push(d.toISOString().slice(0, 10)); }
    const byDay = days.map((d) => { const r = get("SELECT COUNT(*) AS calls, SUM(success) AS ok, AVG(latency_ms) AS avgMs FROM ai_usage WHERE substr(created_at,1,10) = ?", d); return { date: d, calls: r?.calls || 0, ok: r?.ok || 0, avgMs: Math.round(r?.avgMs || 0) }; });
    const byTask = all("SELECT task, COUNT(*) AS calls, SUM(success) AS ok, AVG(latency_ms) AS avgMs FROM ai_usage WHERE created_at >= datetime('now','-14 days') GROUP BY task ORDER BY calls DESC");
    const totals = get("SELECT COUNT(*) AS calls, SUM(success) AS ok, AVG(latency_ms) AS avgMs, COALESCE(SUM(prompt_chars),0) AS promptChars, COALESCE(SUM(output_chars),0) AS outputChars FROM ai_usage");
    const recent = all('SELECT task, provider, model, latency_ms, success, error, created_at FROM ai_usage ORDER BY id DESC LIMIT 20').map((r) => ({ task: r.task, provider: r.provider, model: r.model, latencyMs: r.latency_ms, success: Boolean(r.success), error: r.error, createdAt: r.created_at }));
    res.json({ byDay, byTask: byTask.map((r) => ({ task: r.task, calls: r.calls, ok: r.ok || 0, avgMs: Math.round(r.avgMs || 0) })), totals: { calls: totals?.calls || 0, success: totals?.ok || 0, avgMs: Math.round(totals?.avgMs || 0), promptChars: totals?.promptChars || 0, outputChars: totals?.outputChars || 0 }, recent });
  });

  app.post('/api/dev/backup', ...devMode, (req, res) => {
    try {
      const created = backupDatabase('dev'); pruneBackups(12); logActivity(req.user.id, 'backup_created', created.filename);
      res.status(201).json({ created, backups: backupList(), message: `Backup created: ${created.filename}` });
    } catch (err) { res.status(500).json({ error: `Backup failed: ${err.message}` }); }
  });

  app.post('/api/dev/debug', ...devMode, async (req, res) => {
    const raw = String(req.body?.command || '').trim();
    const [cmd, ...rest] = raw.split(/\s+/);
    const c = (cmd || '').toLowerCase();
    const t0 = performance.now();
    let output = '';
    if (c === 'help' || c === '') output = 'Safe debug commands: help, status, db, logs, features, ai, ping, version, uptime, metrics, tables, backups. Commands are read-only.';
    else if (c === 'ping') output = `pong · ${Math.round(performance.now() - t0)} ms`;
    else if (c === 'version') output = `President Louie AI v${VERSION} · Node ${process.version} · ${process.platform}/${process.arch}`;
    else if (c === 'uptime') output = `Server uptime: ${Math.round(process.uptime())} seconds`;
    else if (c === 'status') { const db = dbHealth(); output = `Server: online\nDatabase: ${db.ok ? 'ok' : 'error'} (${db.latencyMs} ms)\nAI enabled: ${aiEnabled()}\nMode: developer\nProduction: ${IS_PROD}`; }
    else if (c === 'db') { const db = dbHealth(); output = `SQLite quick_check: ${db.ok ? 'ok' : 'failed'}\nLatency: ${db.latencyMs} ms\nSize: ${(db.sizeBytes / 1024).toFixed(1)} KB\nUsers: ${count('SELECT COUNT(*) AS n FROM users')} · Lessons: ${count('SELECT COUNT(*) AS n FROM lessons')} · Progress rows: ${count('SELECT COUNT(*) AS n FROM progress')}`; }
    else if (c === 'tables') output = all("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((r) => r.name).join(', ');
    else if (c === 'logs') output = all('SELECT level, source, message, created_at FROM error_logs ORDER BY id DESC LIMIT 8').map((r) => `[${r.created_at}] ${r.level.toUpperCase()} ${r.source}: ${r.message}`).join('\n') || 'No error logs.';
    else if (c === 'features') output = JSON.stringify(flags(), null, 2);
    else if (c === 'ai') { const p = getPublicAIConfig(); const s = await checkProvider(); output = `Provider: ${p.provider}\nModel: ${p.model}\nBase URL: ${p.baseUrl}\nAPI key stored: ${p.hasKey ? 'yes (hidden)' : 'no'}\nFeature enabled: ${aiEnabled()}\nConnection: ${s.ok ? 'online' : `offline — ${s.error}`}\nLatency: ${s.latencyMs} ms`; }
    else if (c === 'metrics') { const m = req.app.locals.metrics; output = `Requests: ${m.requests}\nErrors: ${m.errors}\nAvg response: ${m.requests ? (m.totalMs / m.requests).toFixed(1) : 0} ms\nEvent loop delay: ${await eventLoopDelayMs()} ms\nRSS: ${(process.memoryUsage().rss / 1048576).toFixed(1)} MB`; }
    else if (c === 'backups') output = backupList().slice(0, 8).map((b) => `${b.filename} · ${(b.size / 1024).toFixed(0)} KB · ${b.modifiedAt}`).join('\n') || 'No backups yet.';
    else output = `Unknown debug command "${cmd}". Type "help" for the safe command list.`;
    res.json({ command: raw, output, elapsedMs: +(performance.now() - t0).toFixed(2), readOnly: true });
  });
}
