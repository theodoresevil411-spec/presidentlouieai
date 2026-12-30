// Adaptive Skill Quiz engine.
// 600-question bank: 100 questions at each of 6 levels (server/quiz-bank/level-1..6.js).
// A run asks 24 questions. It starts at Level 2. Each correct answer makes the next question
// one level harder (max Level 6). Each wrong answer makes it one level easier (min Level 1).
// A correct answer at Level N earns N points. Max score = 24 * 6 = 144 points.
// The weighted percent places the student on the T5 (lowest) to T0 (highest) scale.
// Session state is stateless: it travels in an HMAC-signed token, so it works on serverless hosts.

import crypto from 'node:crypto';
import { APP_SECRET } from './config.js';
import level1 from './quiz-bank/level-1.js';
import level2 from './quiz-bank/level-2.js';
import level3 from './quiz-bank/level-3.js';
import level4 from './quiz-bank/level-4.js';
import level5 from './quiz-bank/level-5.js';
import level6 from './quiz-bank/level-6.js';

export const QUESTION_BANK = [...level1, ...level2, ...level3, ...level4, ...level5, ...level6];
export const BANK_BY_ID = new Map(QUESTION_BANK.map((q) => [q.id, q]));
export const BANK_BY_LEVEL = { 1: level1, 2: level2, 3: level3, 4: level4, 5: level5, 6: level6 };
export const TOTAL_QUESTIONS = 24;
export const START_LEVEL = 2;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 6;
export const MAX_POINTS = TOTAL_QUESTIONS * MAX_LEVEL;
export const CATEGORIES = [...new Set(QUESTION_BANK.map((q) => q.category))];

export const TIERS = [
  { id: 'T0', name: 'Grandmaster', min: 85, max: 100, color: '#f2c14e', blurb: 'Top tier. You find subtle flaws and explain exactly why an argument fails.' },
  { id: 'T1', name: 'Master', min: 70, max: 84, color: '#ff8a93', blurb: 'You handle formal logic and debate structure with confidence.' },
  { id: 'T2', name: 'Expert', min: 55, max: 69, color: '#a78bfa', blurb: 'Strong reasoning. Close the small gaps and the top tier is yours.' },
  { id: 'T3', name: 'Adept', min: 40, max: 54, color: '#4d8dff', blurb: 'You spot common flaws. More work on form and evidence will move you up.' },
  { id: 'T4', name: 'Apprentice', min: 25, max: 39, color: '#46d9e8', blurb: 'The basics are there. Learn the common fallacies and argument forms.' },
  { id: 'T5', name: 'Novice', min: 0, max: 24, color: '#8fa3c4', blurb: 'Start with the first Main Path lessons, then take the quiz again.' },
];

export function publicTiers() {
  return TIERS.map((t) => ({ ...t }));
}

export function tierForPercent(percent) {
  return TIERS.find((t) => percent >= t.min) || TIERS[TIERS.length - 1];
}

export function tierById(id) {
  return TIERS.find((t) => t.id === id) || null;
}

export function clampLevel(level) {
  const n = Number.isFinite(Number(level)) ? Math.round(Number(level)) : START_LEVEL;
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, n));
}

export function questionById(id) {
  return BANK_BY_ID.get(id) || null;
}

// Question shown to the student: no answer index and no explanation.
export function publicQuestion(q) {
  return { id: q.id, text: q.text, options: q.options.slice(), category: q.category, level: q.level };
}

// Pick a random unseen question at the wanted level. If that level is used up, try the nearest levels.
export function pickQuestion(level, usedIds) {
  const used = usedIds instanceof Set ? usedIds : new Set(usedIds || []);
  const lv = clampLevel(level);
  for (let step = 0; step <= MAX_LEVEL; step++) {
    const tryLevels = step === 0 ? [lv] : [lv - step, lv + step].filter((n) => n >= MIN_LEVEL && n <= MAX_LEVEL);
    for (const L of tryLevels) {
      const pool = BANK_BY_LEVEL[L].filter((q) => !used.has(q.id));
      if (pool.length) return pool[crypto.randomInt(pool.length)];
    }
  }
  return null;
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

// Token payload: { u: userId, q: current question id, h: [[questionId, choice], ...] }
export function signState(payload) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', APP_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState(token) {
  try {
    if (typeof token !== 'string' || token.length > 4000) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expect = crypto.createHmac('sha256', APP_SECRET).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p || typeof p !== 'object') return null;
    if (!Number.isInteger(p.u) || typeof p.q !== 'string' || !BANK_BY_ID.has(p.q) || !Array.isArray(p.h)) return null;
    if (p.h.length >= TOTAL_QUESTIONS) return null;
    for (const entry of p.h) {
      if (!Array.isArray(entry) || entry.length !== 2) return null;
      if (typeof entry[0] !== 'string' || !BANK_BY_ID.has(entry[0])) return null;
      if (!Number.isInteger(entry[1]) || entry[1] < 0 || entry[1] > 3) return null;
    }
    return p;
  } catch {
    return null;
  }
}

// Walk the answer history: sum weighted points, count correct answers, track the level reached,
// and find the level for the next question.
export function stateSummary(history) {
  let level = START_LEVEL;
  let earned = 0;
  let correctCount = 0;
  let reachedLevel = 0;
  const cats = {};
  for (const [id, choice] of history) {
    const q = BANK_BY_ID.get(id);
    if (!q) continue;
    const ok = choice === q.answer;
    reachedLevel = Math.max(reachedLevel, q.level);
    const c = cats[q.category] || (cats[q.category] = { category: q.category, correct: 0, total: 0, points: 0, maxPoints: 0 });
    c.total++;
    c.maxPoints += q.level;
    if (ok) {
      earned += q.level;
      correctCount++;
      c.correct++;
      c.points += q.level;
    }
    level = clampLevel(level + (ok ? 1 : -1));
  }
  return { earned, correctCount, reachedLevel, nextLevel: level, cats };
}

export function buildResult(history) {
  const summary = stateSummary(history);
  const percent = Math.round((summary.earned / MAX_POINTS) * 100);
  const tier = tierForPercent(percent);
  const better = TIERS.filter((t) => t.min > tier.min).sort((a, b) => a.min - b.min)[0] || null;
  // Show every subject area, including areas the adaptive path did not ask about.
  const breakdown = CATEGORIES.map((category) => {
    const c = summary.cats[category] || { category, correct: 0, total: 0, points: 0, maxPoints: 0 };
    return { ...c, attempted: c.total > 0, percent: c.maxPoints > 0 ? Math.round((c.points / c.maxPoints) * 100) : 0 };
  });
  const attempted = breakdown.filter((c) => c.attempted);
  const byPercent = attempted.slice().sort((a, b) => a.percent - b.percent);
  const weakest = byPercent[0] || null;
  const strongest = attempted.slice().sort((a, b) => b.percent - a.percent)[0] || null;
  const nextTier = better
    ? { id: better.id, name: better.name, min: better.min, pointsAway: Math.max(0, Math.ceil((better.min / 100) * MAX_POINTS) - summary.earned) }
    : null;
  const results = history.map(([id, choice]) => {
    const q = BANK_BY_ID.get(id);
    return {
      id: q.id, text: q.text, category: q.category, level: q.level, options: q.options.slice(),
      correct: choice === q.answer, chosen: choice, correctChoice: q.answer, explain: q.explain,
    };
  });
  const at = new Date().toISOString();
  let message;
  if (tier.id === 'T0') message = 'You reached T0, the top tier. You climbed to Level 6 and held it. Try again after more lessons to keep the edge.';
  else if (tier.id === 'T5') message = `You are at T5 for now. You reached Level ${summary.reachedLevel}. Start with the first Main Path lessons, then take the quiz again.${nextTier ? ` ${nextTier.pointsAway} more points would move you up.` : ''}`;
  else message = `You are at ${tier.id} (${tier.name}). You reached Level ${summary.reachedLevel} of 6.${nextTier ? ` ${nextTier.pointsAway} more points would move you to ${nextTier.id}.` : ''}`;
  return {
    tier: { ...tier }, tierId: tier.id, tierName: tier.name, percent, score: percent, correct: summary.correctCount, total: history.length,
    earnedPoints: summary.earned, maxPoints: MAX_POINTS, reachedLevel: summary.reachedLevel, breakdown, weakest, strongest, nextTier, results, message, at,
  };
}
