import crypto from 'node:crypto';
import { get, all, logActivity } from './db.js';
import { authMiddleware } from './auth.js';
import { CURRICULUM, CURRICULUM_BY_ID } from './curriculum.js';
import { loadLessonFull } from './professor.js';
import { BIG100, BIG100_CATEGORIES, BIG100_BY_ID } from './big100.js';
import { buildTruthTable, checkArgument } from './logic-lab.js';
import { APP_SECRET } from './config.js';

const DAY_MS = 86_400_000;
const ROUND_TIME_SEC = 60;
const ROUND_SIZE = 40;
const META_IDS = CURRICULUM.filter((l) => l.track === 'metaphysics').map((l) => l.id);
const QUIZ_TOKEN_TTL_MS = 60 * 60 * 1000;

function signQuizPayload(id) {
  const payload = Buffer.from(JSON.stringify({ id, exp: Date.now() + QUIZ_TOKEN_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', APP_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function readQuizToken(token) {
  const raw = String(token || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = crypto.createHmac('sha256', APP_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.id !== 'string' || !Number.isFinite(data.exp) || data.exp < Date.now()) return null;
    return data;
  } catch { return null; }
}

function shuffled(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Build the Rapid Fire question pool from the live, published lessons so owner
// edits, new lessons, and archived lessons are respected.
function buildRapidPool() {
  const rows = all("SELECT * FROM lessons WHERE status = 'published' ORDER BY order_index, created_at");
  const pool = [];
  for (const row of rows) {
    const quiz = loadLessonFull(row).content?.quiz || [];
    quiz.forEach((q, i) => {
      if (!q || !q.question || !Array.isArray(q.options) || q.options.length < 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return;
      if (q.options.slice(0, 4).some((o) => typeof o !== 'string' || !o.trim())) return;
      pool.push({
        key: `${row.id}:${i}`,
        lessonId: row.id,
        lessonTitle: row.title,
        category: row.branch || 'General',
        difficulty: row.difficulty || 'intermediate',
        question: q.question,
        options: q.options.slice(0, 4),
        answer: q.answer,
        explain: q.explain || '',
      });
    });
  }
  return pool;
}

function rapidItem(lessonId, index) {
  const row = get("SELECT * FROM lessons WHERE id = ? AND status = 'published'", lessonId);
  if (!row) return null;
  const quiz = loadLessonFull(row).content?.quiz || [];
  const q = quiz[index];
  if (!q || !q.question || !Array.isArray(q.options) || q.options.length < 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return null;
  return {
    key: `${lessonId}:${index}`, lessonId, lessonTitle: row.title, category: row.branch || 'General',
    difficulty: row.difficulty || 'intermediate', question: q.question, options: q.options.slice(0, 4),
    answer: q.answer, explain: q.explain || '',
  };
}

export function registerExtraRoutes(app) {
  app.get('/api/rapid-fire', authMiddleware, (req, res) => {
    const pool = buildRapidPool();
    res.json({
      durationSec: ROUND_TIME_SEC,
      roundSize: ROUND_SIZE,
      poolSize: pool.length,
      categories: [...new Set(pool.map((q) => q.category))],
      scoring: '10 points per correct answer, plus a streak bonus of 2 points for each answer in a row after the first (up to +10).',
    });
  });

  app.post('/api/rapid-fire/start', authMiddleware, (req, res) => {
    const pool = buildRapidPool();
    if (pool.length < 4) return res.status(503).json({ error: 'Not enough quiz questions are ready yet.' });
    const count = Math.min(ROUND_SIZE, pool.length);
    const questions = shuffled(pool).slice(0, count).map((q) => ({
      key: q.key, question: q.question, options: q.options, category: q.category, lessonTitle: q.lessonTitle, difficulty: q.difficulty,
    }));
    res.json({ durationSec: ROUND_TIME_SEC, total: questions.length, poolSize: pool.length, questions });
  });

  app.post('/api/rapid-fire/check', authMiddleware, (req, res) => {
    const key = String(req.body?.key || '');
    const choice = req.body?.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return res.status(400).json({ error: 'Choice must be 0, 1, 2, or 3.' });
    const sep = key.lastIndexOf(':');
    const lessonId = key.slice(0, sep);
    const index = Number(key.slice(sep + 1));
    if (sep <= 0 || !Number.isInteger(index) || index < 0) return res.status(400).json({ error: 'That question is not part of the Rapid Fire pool.' });
    const item = rapidItem(lessonId, index);
    if (!item) return res.status(400).json({ error: 'That question is not part of the Rapid Fire pool.' });
    res.json({ correct: choice === item.answer, correctChoice: item.answer, explain: item.explain, lessonId: item.lessonId, lessonTitle: item.lessonTitle });
  });

  app.post('/api/rapid-fire/finish', authMiddleware, (req, res) => {
    const score = Math.max(0, Math.min(100000, Math.round(Number(req.body?.score) || 0)));
    const answered = Math.max(0, Math.min(200, Math.round(Number(req.body?.answered) || 0)));
    const correct = Math.max(0, Math.min(answered, Math.round(Number(req.body?.correct) || 0)));
    logActivity(req.user.id, 'rapid_fire_completed', `${correct} correct in ${answered} questions · ${score} points`);
    res.json({ ok: true });
  });

  // The Big 100: curated idea cards with a server-checked name-that-idea quiz.
  app.get('/api/big100', authMiddleware, (req, res) => {
    res.json({ total: BIG100.length, categories: BIG100_CATEGORIES, items: BIG100 });
  });

  app.get('/api/big100/quiz', authMiddleware, (req, res) => {
    const category = String(req.query.category || 'all').trim();
    const pool = category === 'all' ? BIG100.slice() : BIG100.filter((item) => item.category === category);
    if (!pool.length) return res.status(400).json({ error: 'Pick a valid Big 100 category.' });
    const count = Math.max(4, Math.min(12, Math.round(Number(req.query.count) || 8)));
    if (pool.length < 4) return res.status(400).json({ error: 'That category needs at least 4 cards for a quiz.' });
    const picked = shuffled(pool).slice(0, Math.min(count, pool.length));
    const names = new Map(BIG100_CATEGORIES.map((c) => [c.id, c.name]));
    const questions = picked.map((item) => {
      const sameCategory = BIG100.filter((other) => other.category === item.category && other.id !== item.id);
      const distractors = shuffled(sameCategory.length >= 3 ? sameCategory : BIG100.filter((other) => other.id !== item.id))
        .slice(0, 3).map((other) => other.title);
      const options = shuffled([item.title, ...distractors]);
      return { token: signQuizPayload(item.id), gist: item.gist, category: item.category, categoryName: names.get(item.category) || item.category, options };
    });
    res.json({ total: questions.length, category, questions });
  });

  app.post('/api/big100/check', authMiddleware, (req, res) => {
    const data = readQuizToken(req.body?.token);
    if (!data) return res.status(400).json({ error: 'That quiz question is missing or expired. Start a new quiz.' });
    const item = BIG100_BY_ID.get(data.id);
    if (!item) return res.status(400).json({ error: 'That quiz question is no longer available.' });
    const selected = String(req.body?.selected || '').trim();
    if (!selected) return res.status(400).json({ error: 'Pick an answer first.' });
    res.json({
      correct: selected === item.title,
      answer: item.title,
      gist: item.gist,
      example: item.example,
      tryIt: item.tryIt,
      item,
    });
  });

  // Logic Lab: truth tables and semantic validity checks.
  app.post('/api/logic/truth-table', authMiddleware, (req, res) => {
    const formula = String(req.body?.formula || '').trim();
    if (!formula) return res.status(400).json({ error: 'Enter a formula first.' });
    const result = buildTruthTable(formula);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/logic/check', authMiddleware, (req, res) => {
    const premises = Array.isArray(req.body?.premises) ? req.body.premises.map((p) => String(p || '').trim()).filter(Boolean) : [];
    const conclusion = String(req.body?.conclusion || '').trim();
    if (!premises.length || !conclusion) return res.status(400).json({ error: 'Add at least one premise and a conclusion.' });
    const result = checkArgument({ premises, conclusion });
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  // Daily Paradox: one deterministic question per UTC day from the Metaphysics
  // Deep Dive track. Reads the current published lesson content from the database
  // and tells the client whether the student can open the lesson yet.
  app.get('/api/daily-paradox', authMiddleware, (req, res) => {
    if (!META_IDS.length) return res.status(404).json({ error: 'No philosophy puzzles are available yet.' });
    const day = Math.floor(Date.now() / DAY_MS);
    let row = null;
    for (let i = 0; i < META_IDS.length; i++) {
      const id = META_IDS[(day + i) % META_IDS.length];
      const candidate = get("SELECT * FROM lessons WHERE id = ? AND status = 'published'", id);
      if (candidate) { row = candidate; break; }
    }
    if (!row) return res.status(404).json({ error: 'No philosophy puzzles are available yet.' });
    const full = loadLessonFull(row);
    const content = full.content || {};
    const steps = content.steps || [];
    const last = steps[steps.length - 1];
    const items = app.locals.lessonHelpers?.computeLessonRows?.(req, false) || [];
    const item = items.find((x) => x.row.id === full.id);
    const known = CURRICULUM_BY_ID[full.id];
    res.json({
      date: new Date(day * DAY_MS).toISOString().slice(0, 10),
      lessonId: full.id,
      lessonTitle: full.title,
      branch: full.branch,
      difficulty: full.difficulty,
      order: full.order_index,
      trackIndex: known?.trackIndex || null,
      locked: Boolean(item?.locked),
      question: content.application?.prompt || last?.title || full.title,
      hint: last?.simpler || steps[0]?.simpler || '',
      take: last?.narration || full.description || '',
    });
  });
}
