import crypto from 'node:crypto';
import { logActivity } from './db.js';
import { authMiddleware } from './auth.js';
import { CURRICULUM } from './curriculum.js';

// Rapid Fire: a timed quiz that pulls questions from every published lesson.
// Answers stay on the server; the client receives questions without the key.
const rapidPool = [];
for (const lesson of CURRICULUM) {
  const quiz = lesson.content?.quiz || [];
  quiz.forEach((q, i) => {
    if (!q || !q.question || !Array.isArray(q.options) || q.options.length < 4 || !Number.isInteger(q.answer)) return;
    rapidPool.push({
      key: `${lesson.id}:${i}`,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      category: lesson.branch || 'General',
      difficulty: lesson.difficulty || 'intermediate',
      question: q.question,
      options: q.options.slice(0, 4),
      answer: q.answer,
      explain: q.explain || '',
    });
  });
}
const rapidByKey = new Map(rapidPool.map((q) => [q.key, q]));

function shuffled(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const DAILY_POOL = CURRICULUM.filter((l) => l.track === 'metaphysics');

export function registerExtraRoutes(app) {
  app.get('/api/rapid-fire', authMiddleware, (req, res) => {
    res.json({
      durationSec: 60,
      roundSize: 40,
      poolSize: rapidPool.length,
      categories: [...new Set(rapidPool.map((q) => q.category))],
      scoring: '10 points per correct answer, plus a streak bonus of 2 points for each answer in a row after the first (up to +10).',
    });
  });

  app.post('/api/rapid-fire/start', authMiddleware, (req, res) => {
    if (rapidPool.length < 4) return res.status(503).json({ error: 'Not enough quiz questions are ready yet.' });
    const count = Math.min(40, rapidPool.length);
    const questions = shuffled(rapidPool).slice(0, count).map((q) => ({
      key: q.key, question: q.question, options: q.options, category: q.category, lessonTitle: q.lessonTitle, difficulty: q.difficulty,
    }));
    res.json({ durationSec: 60, total: questions.length, poolSize: rapidPool.length, questions });
  });

  app.post('/api/rapid-fire/check', authMiddleware, (req, res) => {
    const key = String(req.body?.key || '');
    const choice = req.body?.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return res.status(400).json({ error: 'Choice must be 0, 1, 2, or 3.' });
    const item = rapidByKey.get(key);
    if (!item) return res.status(400).json({ error: 'That question is not part of the Rapid Fire pool.' });
    res.json({ correct: choice === item.answer, correctChoice: item.answer, explain: item.explain, lessonId: item.lessonId, lessonTitle: item.lessonTitle });
  });

  app.post('/api/rapid-fire/finish', authMiddleware, (req, res) => {
    const score = Math.max(0, Math.min(100000, Math.round(Number(req.body?.score) || 0)));
    const correct = Math.max(0, Math.min(200, Math.round(Number(req.body?.correct) || 0)));
    const answered = Math.max(0, Math.min(200, Math.round(Number(req.body?.answered) || 0)));
    logActivity(req.user.id, 'rapid_fire_completed', `${correct} correct in ${answered} questions · ${score} points`);
    res.json({ ok: true });
  });

  // Daily Paradox: one deterministic question per UTC day from the Metaphysics Deep Dive track.
  app.get('/api/daily-paradox', authMiddleware, (req, res) => {
    if (!DAILY_POOL.length) return res.status(404).json({ error: 'No philosophy puzzles are available yet.' });
    const day = Math.floor(Date.now() / 86_400_000);
    const lesson = DAILY_POOL[day % DAILY_POOL.length];
    const steps = lesson.content?.steps || [];
    const last = steps[steps.length - 1];
    const prompt = lesson.content?.application?.prompt || last?.title || lesson.title;
    const take = last?.narration || lesson.description;
    res.json({
      date: new Date(day * 86_400_000).toISOString().slice(0, 10),
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      branch: lesson.branch,
      difficulty: lesson.difficulty,
      question: prompt,
      hint: last?.simpler || lesson.content?.steps?.[0]?.simpler || '',
      take,
    });
  });
}
