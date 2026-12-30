import crypto from 'node:crypto';
import { all, get, run, now, logActivity, getSetting } from './db.js';
import { authMiddleware, requireOwner, publicSettings } from './auth.js';
import { VERSION } from './config.js';
import { BRANCHES, CURRICULUM, CURRICULUM_BY_ID } from './curriculum.js';
import { PACKS, findPack, buildPackPayload } from './packs.js';
import { getAIConfig, getPublicAIConfig, getAIStatus, aiEnabled, callAI, AIUnavailableError, sttStatus, cleanProse } from './ai.js';
import { sanitizeLessonRow, localProfessorAnswer, evaluateOpenResponse, lessonPromptContext, loadLessonFull } from './professor.js';
import { getDailyChallenges, getAchievements, computeUserStats } from './knowledge.js';
import { DEFAULT_FEATURES, DEFAULT_WHITEBOARD } from './seed.js';
import { QUESTION_BANK, TOTAL_QUESTIONS as QUIZ_TOTAL, START_LEVEL as QUIZ_START_LEVEL, MAX_LEVEL as QUIZ_MAX_LEVEL, MAX_POINTS as QUIZ_MAX_POINTS, CATEGORIES as QUIZ_CATEGORIES, publicTiers, publicQuestion, questionById, pickQuestion, signState, verifyState, stateSummary, buildResult, tierById } from './skill-quiz.js';

function progressMap(userId) {
  return Object.fromEntries(all('SELECT * FROM progress WHERE user_id = ?', userId).map((r) => [r.lesson_id, r]));
}
function unlockSet(userId) {
  return new Set(all('SELECT lesson_id FROM unlocks WHERE user_id = ?', userId).map((r) => r.lesson_id));
}
function prereqMap() {
  const map = {};
  for (const r of all('SELECT lesson_id, prereq_id FROM prerequisites')) (map[r.lesson_id] ||= []).push(r.prereq_id);
  return map;
}
function formatProgress(row) {
  return row ? { status: row.status, quizScore: row.quiz_score, teachbackScore: row.teachback_score, applicationScore: row.application_score, attempts: row.attempts, startedAt: row.started_at, masteredAt: row.mastered_at } : { status: 'not_started', quizScore: 0, teachbackScore: 0, applicationScore: 0, attempts: 0 };
}
// Skill level chosen at login: unlocks the first N main-track lessons.
// beginner: first 3 lessons; intermediate: all beginner lessons (1-11);
// advanced: all beginner + intermediate lessons (1-68). More lessons unlock by mastering prerequisites.
const MAIN_ORDERED = CURRICULUM.filter((l) => l.track === 'main').sort((a, b) => a.order - b.order);
const BEGINNER_COUNT = MAIN_ORDERED.filter((l) => l.difficulty === 'beginner').length;
const FOUNDATION_COUNT = MAIN_ORDERED.filter((l) => l.difficulty === 'beginner' || l.difficulty === 'intermediate').length;
const SKILL_LEVELS = [
  { id: 'beginner', name: 'Beginner', badge: 'Cadet', tagline: 'Learn the foundations step by step', cap: 3, description: `Unlocks the first 3 lessons of the Main Path. Each lesson you master unlocks the next one.`, }
  , { id: 'intermediate', name: 'Intermediate', badge: 'Strategist', tagline: 'Skip the warm-up', cap: BEGINNER_COUNT, description: `Unlocks all ${BEGINNER_COUNT} Beginner lessons of the Main Path (orders 1-${BEGINNER_COUNT}). Intermediate lessons open as you master them.` }
  , { id: 'advanced', name: 'Advanced', badge: 'Master', tagline: 'Start with the full core', cap: FOUNDATION_COUNT, description: `Unlocks all ${FOUNDATION_COUNT} Beginner and Intermediate lessons of the Main Path (orders 1-${FOUNDATION_COUNT}). Advanced lessons open as you master them.` },
];
function skillLevelInfo(id) {
  return SKILL_LEVELS.find((l) => l.id === id) || SKILL_LEVELS[0];
}
function applySkillUnlocks(userId, levelId) {
  const level = skillLevelInfo(levelId);
  const targets = MAIN_ORDERED.filter((l) => l.order <= level.cap);
  for (const l of targets) {
    run('INSERT OR IGNORE INTO unlocks(user_id, lesson_id, granted_by, created_at) VALUES (?, ?, ?, ?)', userId, l.id, userId, now());
  }
  return { cap: level.cap, targetCount: targets.length, orderIds: targets.map((l) => l.order) };
}
function computeLessonRows(req, includeDrafts = false) {
  const lessons = all("SELECT * FROM lessons ORDER BY order_index, created_at");
  const pm = progressMap(req.user.id), unlocks = unlockSet(req.user.id), prereqs = prereqMap();
  const filtered = lessons.filter((l) => includeDrafts || l.status === 'published' || req.user.role === 'owner');
  return filtered.map((l) => {
    const pre = prereqs[l.id] || [];
    const prog = pm[l.id];
    const started = prog && prog.status !== 'not_started';
    const prereqDone = pre.every((p) => pm[p]?.status === 'mastered');
    const ownerBypass = req.user.role === 'owner' && (l.status === 'draft' || unlocks.has(l.id));
    const locked = !started && pre.length > 0 && !prereqDone && !unlocks.has(l.id) && !ownerBypass;
    return { row: l, prereqs: pre, progress: prog, locked, unlocked: unlocks.has(l.id) };
  });
}
function lessonRowWithAccess(req, id) {
  const row = get('SELECT * FROM lessons WHERE id = ?', id);
  if (!row) return null;
  const items = computeLessonRows(req, true);
  return items.find((x) => x.row.id === id) || null;
}
function trackInfo(id, branch) {
  const known = CURRICULUM_BY_ID[id];
  if (known) return { track: known.track, trackIndex: known.trackIndex || null };
  return { track: branch === 'Powerscaling' ? 'powerscaling' : 'main', trackIndex: null };
}
function summaryOf(item) {
  const c = loadLessonFull(item.row).content || {};
  return {
    id: item.row.id, title: item.row.title, subtitle: item.row.subtitle, branch: item.row.branch, branchColor: item.row.branch_color,
    difficulty: item.row.difficulty, description: item.row.description, order: item.row.order_index, x: item.row.x, y: item.row.y,
    status: item.row.status, stepsCount: (c.steps || []).length, duration: Math.max(6, Math.round((c.steps || []).length * 2.5)),
    concepts: item.row.content_json ? (JSON.parse(item.row.content_json).concepts || []) : [],
    prereqs: item.prereqs, progress: formatProgress(item.progress), locked: item.locked, unlocked: Boolean(item.unlocked),
    glossary: c.glossary || [],
    ...trackInfo(item.row.id, item.row.branch),
  };
}
function ensureCanUseLesson(req, item, res, forStart = false) {
  if (!item) { res.status(404).json({ error: 'Lesson not found.' }); return false; }
  if (item.row.status !== 'published' && req.user.role !== 'owner') { res.status(404).json({ error: 'Lesson not found.' }); return false; }
  if (req.user.role === 'owner' && forStart && item.locked) {
    run('INSERT OR IGNORE INTO unlocks(user_id, lesson_id, granted_by, created_at) VALUES (?, ?, ?, ?)', req.user.id, item.row.id, req.user.id, now());
    return true;
  }
  if (req.user.role === 'owner' && !forStart) return true;
  if (item.locked) { res.status(403).json({ error: 'This lesson is locked. Master its prerequisites or ask the owner to unlock it.' }); return false; }
  return true;
}
function upsertProgress(userId, lessonId, patch) {
  const existing = get('SELECT * FROM progress WHERE user_id = ? AND lesson_id = ?', userId, lessonId);
  const t = now();
  if (!existing) {
    const status = patch.status || 'learning';
    const quiz = patch.quiz_score ?? 0, tb = patch.teachback_score ?? 0, app = patch.application_score ?? 0;
    const mastered = quiz >= 75 && tb >= 60 && app >= 60;
    run('INSERT INTO progress(user_id, lesson_id, status, quiz_score, teachback_score, application_score, attempts, started_at, mastered_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      userId, lessonId, mastered ? 'mastered' : status, quiz, tb, app, patch.attempts ?? 0, existing?.started_at || t, mastered ? t : null, t);
  } else {
    const quiz = Math.max(existing.quiz_score, patch.quiz_score ?? 0);
    const tb = Math.max(existing.teachback_score, patch.teachback_score ?? 0);
    const app = Math.max(existing.application_score, patch.application_score ?? 0);
    const attempts = existing.attempts + (patch.attempts ?? 0);
    const mastered = quiz >= 75 && tb >= 60 && app >= 60;
    const status = mastered ? 'mastered' : (existing.status === 'mastered' ? 'mastered' : 'learning');
    const masteredAt = existing.mastered_at || (mastered ? t : null);
    run('UPDATE progress SET status = ?, quiz_score = ?, teachback_score = ?, application_score = ?, attempts = ?, updated_at = ?, mastered_at = ? WHERE user_id = ? AND lesson_id = ?',
      status, quiz, tb, app, attempts, t, masteredAt, userId, lessonId);
  }
  const fresh = get('SELECT * FROM progress WHERE user_id = ? AND lesson_id = ?', userId, lessonId);
  return { progress: formatProgress(fresh), mastered: fresh.status === 'mastered', newlyMastered: fresh.status === 'mastered' && existing?.status !== 'mastered' };
}
function getOrCreateConversation(userId, conversationId, context, title) {
  if (conversationId) {
    const c = get('SELECT * FROM conversations WHERE id = ? AND user_id = ?', conversationId, userId);
    if (c) return c;
  }
  const existing = get('SELECT * FROM conversations WHERE user_id = ? AND context = ? ORDER BY updated_at DESC LIMIT 1', userId, context);
  if (existing) return existing;
  const id = crypto.randomUUID();
  run('INSERT INTO conversations(id, user_id, context, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', id, userId, context, title, now(), now());
  return get('SELECT * FROM conversations WHERE id = ?', id);
}
function addMessage(conversationId, role, content, engine) {
  run('INSERT INTO messages(conversation_id, role, content, engine, created_at) VALUES (?, ?, ?, ?, ?)', conversationId, role, content, engine, now());
  run('UPDATE conversations SET updated_at = ? WHERE id = ?', now(), conversationId);
}

export function registerAcademyRoutes(app) {
  app.get('/api/config/public', authMiddleware, async (req, res) => {
    const pub = getPublicAIConfig();
    const flags = { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) };
    const wb = { ...DEFAULT_WHITEBOARD, ...(getSetting('whiteboard_config', {}) || {}) };
    const aiStatus = await getAIStatus();
    res.json({
      version: VERSION, ai: { enabled: pub.enabled !== false && flags.aiEnhancement !== false, provider: pub.provider, model: pub.model, hasKey: pub.hasKey, available: aiStatus.available, mode: aiStatus.mode, detail: aiStatus.detail }, stt: sttStatus(),
      features: flags, whiteboard: wb, branches: BRANCHES, isDesktop: req.headers['user-agent']?.includes('Electron') || false, serverTime: now(),
    });
  });

  app.get('/api/lessons', authMiddleware, (req, res) => {
    const items = computeLessonRows(req, req.user.role === 'owner' && req.query.all === '1');
    const lessons = items.map(summaryOf);
    const published = lessons.filter((l) => l.status === 'published');
    res.json({ lessons, stats: { total: published.length, mastered: published.filter((l) => l.progress.status === 'mastered').length, learning: published.filter((l) => l.progress.status === 'learning').length, notStarted: published.filter((l) => l.progress.status === 'not_started').length } });
  });

  app.get('/api/teachmap', authMiddleware, (req, res) => {
    const items = computeLessonRows(req, req.user.role === 'owner');
    const nodes = items.map((it) => {
      const c = loadLessonFull(it.row).content || {};
      return { id: it.row.id, order: it.row.order_index, title: it.row.title, subtitle: it.row.subtitle, branch: it.row.branch, branchColor: it.row.branch_color, difficulty: it.row.difficulty, x: it.row.x, y: it.row.y, status: it.row.status, progress: it.progress?.status || 'not_started', quizScore: it.progress?.quiz_score || 0, locked: it.locked, unlocked: Boolean(it.unlocked), prereqs: it.prereqs, concepts: c.concepts || [], stepsCount: (c.steps || []).length, description: it.row.description, ...trackInfo(it.row.id, it.row.branch) };
    });
    const branchMap = new Map(BRANCHES.map((b) => [b.name, { ...b, custom: false }]));
    for (const n of nodes) if (!branchMap.has(n.branch)) branchMap.set(n.branch, { name: n.branch, color: n.branchColor || '#4d8dff', description: 'Custom branch.', custom: true });
    res.json({ nodes, branches: [...branchMap.values()], isOwner: req.user.role === 'owner' });
  });

  const packSummaries = (req) => computeLessonRows(req, false)
    .filter((it) => it.row.status === 'published' || req.user.role === 'owner')
    .map(summaryOf);

  app.get('/api/packs', authMiddleware, (req, res) => {
    const summaries = packSummaries(req);
    res.json({ packs: PACKS.map((p) => buildPackPayload(p, summaries)) });
  });

  app.get('/api/packs/:id', authMiddleware, (req, res) => {
    const pack = findPack(req.params.id);
    if (!pack) return res.status(404).json({ error: 'Pack not found.' });
    res.json({ pack: buildPackPayload(pack, packSummaries(req)) });
  });

  // Pack Challenge: pulls quiz questions from the lessons inside one pack.
  const packChallengePool = (pack) => {
    const pool = [];
    for (const lessonId of pack.lessons) {
      const row = get('SELECT * FROM lessons WHERE id = ?', lessonId);
      if (!row) continue;
      const quiz = loadLessonFull(row).content?.quiz || [];
      quiz.forEach((q, i) => {
        if (!q || !q.question || !Array.isArray(q.options) || q.options.length < 2 || !Number.isInteger(q.answer)) return;
        pool.push({
          key: `${lessonId}:${i}`, lessonId, lessonTitle: row.title, category: row.branch || 'General',
          question: q.question, options: q.options.slice(0, 4), answer: q.answer, explain: q.explain || '',
        });
      });
    }
    return pool;
  };

  app.get('/api/packs/:id/challenge', authMiddleware, (req, res) => {
    const pack = findPack(req.params.id);
    if (!pack) return res.status(404).json({ error: 'Pack not found.' });
    const pool = packChallengePool(pack).map((q, idx) => ({ ...q, _order: idx }));
    if (pool.length < 3) return res.status(400).json({ error: 'This pack does not have enough quiz questions for a challenge yet.' });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const size = Math.min(10, pool.length);
    const questions = pool.slice(0, size).map((q) => ({ key: q.key, lessonTitle: q.lessonTitle, category: q.category, question: q.question, options: q.options }));
    res.json({ pack: { id: pack.id, title: pack.title }, total: questions.length, questions });
  });

  app.post('/api/packs/:id/challenge/check', authMiddleware, (req, res) => {
    const pack = findPack(req.params.id);
    if (!pack) return res.status(404).json({ error: 'Pack not found.' });
    const key = String(req.body?.key || '');
    const choice = req.body?.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return res.status(400).json({ error: 'Choice must be 0, 1, 2, or 3.' });
    const item = packChallengePool(pack).find((q) => q.key === key);
    if (!item) return res.status(400).json({ error: 'That question is not part of this pack challenge.' });
    res.json({ correct: choice === item.answer, correctChoice: item.answer, explain: item.explain, lessonTitle: item.lessonTitle });
  });

  app.get('/api/lessons/:id', authMiddleware, (req, res) => {
    try {
      const item = lessonRowWithAccess(req, req.params.id);
      if (!ensureCanUseLesson(req, item, res, false)) return;
      const allItems = computeLessonRows(req, true);
      const safe = sanitizeLessonRow(item.row, item.prereqs, item.progress, item.locked);
      safe.prereqTitles = item.prereqs.map((p) => allItems.find((x) => x.row.id === p)?.row.title || p);
      safe.isDraftPreview = item.row.status !== 'published' && req.user.role === 'owner';
      safe.isOwnerPreview = req.user.role === 'owner';
      safe.concepts = loadLessonFull(item.row).content?.concepts || [];
      res.json({ lesson: safe });
    } catch (err) { req.logError?.('lesson', err); res.status(500).json({ error: 'Could not load lesson.' }); }
  });

  app.post('/api/lessons/:id/start', authMiddleware, (req, res) => {
    const item = lessonRowWithAccess(req, req.params.id);
    if (!ensureCanUseLesson(req, item, res, true)) return;
    const existing = item.progress;
    if (!existing) {
      run("INSERT INTO progress(user_id, lesson_id, status, started_at, updated_at) VALUES (?, ?, 'learning', ?, ?)", req.user.id, item.row.id, now(), now());
      logActivity(req.user.id, 'lesson_started', item.row.title);
    }
    const fresh = get('SELECT * FROM progress WHERE user_id = ? AND lesson_id = ?', req.user.id, item.row.id);
    res.json({ progress: formatProgress(fresh), unlocked: true });
  });

  app.post('/api/lessons/:id/quiz', authMiddleware, (req, res) => {
    const item = lessonRowWithAccess(req, req.params.id);
    if (!ensureCanUseLesson(req, item, res, true)) return;
    const content = loadLessonFull(item.row).content;
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const quiz = content.quiz || [];
    if (!quiz.length) return res.status(400).json({ error: 'This lesson has no quiz yet.' });
    let correct = 0;
    const results = quiz.map((q, i) => {
      const ok = Number(answers[i]) === q.answer;
      if (ok) correct++;
      return { correct: ok, correctIndex: q.answer, explain: q.explain || '' };
    });
    const score = Math.round((correct / quiz.length) * 100);
    const upd = upsertProgress(req.user.id, item.row.id, { quiz_score: score, attempts: 1 });
    if (score >= 75) logActivity(req.user.id, 'quiz_passed', `${item.row.title} (${score}%)`);
    if (upd.newlyMastered) logActivity(req.user.id, 'lesson_mastered', item.row.title);
    res.json({ score, correct, total: quiz.length, results, ...upd });
  });

  for (const kind of ['teachback', 'apply']) {
    app.post(`/api/lessons/:id/${kind}`, authMiddleware, (req, res) => {
      const item = lessonRowWithAccess(req, req.params.id);
      if (!ensureCanUseLesson(req, item, res, true)) return;
      const content = loadLessonFull(item.row).content;
      const spec = kind === 'teachback' ? content.teachBack : content.application;
      if (!spec) return res.status(400).json({ error: 'This lesson has no prompt for this step yet.' });
      const answer = String(req.body?.answer || '').trim();
      if (answer.length > 5000) return res.status(400).json({ error: 'Answer is too long.' });
      const ev = evaluateOpenResponse(spec, answer);
      const patch = kind === 'teachback' ? { teachback_score: ev.score } : { application_score: ev.score };
      const upd = upsertProgress(req.user.id, item.row.id, patch);
      if (ev.passed) logActivity(req.user.id, kind === 'teachback' ? 'teachback_passed' : 'application_passed', `${item.row.title} (${ev.score})`);
      if (upd.newlyMastered) logActivity(req.user.id, 'lesson_mastered', item.row.title);
      res.json({ ...ev, ...upd, kind });
    });
  }

  app.post('/api/lessons/:id/ask', authMiddleware, async (req, res) => {
    try {
      const item = lessonRowWithAccess(req, req.params.id);
      if (!ensureCanUseLesson(req, item, res, false)) return;
      const full = loadLessonFull(item.row);
      const content = full.content || {};
      const stepIndex = Math.max(0, Math.min((content.steps || []).length - 1, Number(req.body?.stepIndex) || 0));
      const step = (content.steps || [])[stepIndex];
      const question = String(req.body?.question || '').slice(0, 1200);
      const kind = ['simpler', 'analogy', 'example', 'redraw'].includes(req.body?.kind) ? req.body.kind : null;
      if (!step) return res.status(400).json({ error: 'This lesson has no board steps yet.' });
      const local = localProfessorAnswer({ question: question || 'Please explain this step.', lesson: full, step, kind });
      let answer = local.answer, engine = 'local';
      if (aiEnabled()) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.professor}\n${cfg.systemPrompt || ''}`;
          const ai = await callAI({ task: 'professor', system, prompt: lessonPromptContext(full, step, question || 'Please explain this step in a fresh, simple way.', kind), userId: req.user.id, maxTokens: 320, timeoutMs: 45000 });
          answer = cleanProse(ai.text) || answer; engine = ai.engine;
        } catch (err) { engine = 'local'; }
      }
      const context = `lesson:${item.row.id}`;
      const conv = getOrCreateConversation(req.user.id, req.body?.conversationId, context, item.row.title);
      addMessage(conv.id, 'user', question || `[${kind || 'explain'}]`, 'user');
      addMessage(conv.id, 'assistant', answer, engine);
      res.json({ answer, engine, overlay: local.overlay, overlayKind: local.overlayKind, followUps: local.followUps || [], conversationId: conv.id, stepIndex });
    } catch (err) { req.logError?.('professor', err); res.status(500).json({ error: 'Professor Louie could not answer right now.' }); }
  });

  app.get('/api/conversations', authMiddleware, (req, res) => {
    const context = String(req.query.context || '');
    if (!context) {
      return res.json({ conversations: all('SELECT id, context, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30', req.user.id) });
    }
    const conv = get('SELECT * FROM conversations WHERE user_id = ? AND context = ? ORDER BY updated_at DESC LIMIT 1', req.user.id, context);
    res.json({ conversation: conv || null, messages: conv ? all('SELECT id, role, content, engine, created_at FROM messages WHERE conversation_id = ? ORDER BY id', conv.id) : [] });
  });

  app.delete('/api/conversations', authMiddleware, (req, res) => {
    const context = String(req.query.context || '');
    if (context) {
      run('DELETE FROM conversations WHERE user_id = ? AND context = ?', req.user.id, context);
    } else {
      run('DELETE FROM conversations WHERE user_id = ?', req.user.id);
    }
    res.json({ ok: true });
  });

  app.get('/api/dashboard', authMiddleware, (req, res) => {
    const stats = computeUserStats(req.user.id);
    const ach = getAchievements(req.user.id);
    const daily = getDailyChallenges(req.user.id);
    const items = computeLessonRows(req, false).filter((it) => it.row.status === 'published');
    const summaries = items.map(summaryOf);
    const settings = req.settings;
    const skillId = settings?.skill_level || 'beginner';
    const skill = skillLevelInfo(skillId);
    const preferTier = (list) => list.find((l) => l.difficulty === skillId) || list[0] || null;
    let nextLesson = settings?.start_lesson_id ? summaries.find((l) => l.id === settings.start_lesson_id) : null;
    if (!nextLesson) {
      const open = summaries.filter((l) => !l.locked);
      const learning = open.filter((l) => l.progress.status === 'learning');
      const todo = open.filter((l) => l.progress.status !== 'mastered');
      nextLesson = preferTier(learning) || preferTier(todo) || summaries[0] || null;
    }
    const recent = all(`SELECT a.type, a.detail, a.created_at FROM activity_log a WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 8`, req.user.id);
    const unlockRows = unlockSet(req.user.id);
    res.json({
      stats, achievements: { unlocked: ach.unlockedCount, total: ach.total, next: ach.achievements.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress)[0] || null },
      daily, nextLesson, recentActivity: recent, settings: publicSettings(settings), totalLessons: summaries.length,
      skill: { level: skillId, name: skill.name, badge: skill.badge, cap: skill.cap, chosen: Boolean(settings?.skill_chosen), unlockedCount: MAIN_ORDERED.filter((l) => unlockRows.has(l.id)).length },
      masteryPercent: summaries.length ? Math.round((summaries.filter((l) => l.progress.status === 'mastered').length / summaries.length) * 100) : 0,
    });
  });

  app.get('/api/skill-levels', authMiddleware, (req, res) => {
    const current = req.settings?.skill_level || 'beginner';
    const unlocks = unlockSet(req.user.id);
    res.json({
      current,
      chosen: Boolean(req.settings?.skill_chosen),
      levels: SKILL_LEVELS.map(({ cap, ...l }) => ({ ...l, unlocksCount: cap })),
      unlockedMain: MAIN_ORDERED.filter((l) => unlocks.has(l.id)).length,
      totalLessons: all("SELECT COUNT(*) AS n FROM lessons WHERE status = 'published'")[0]?.n || 0,
    });
  });

  app.post('/api/skill-level', authMiddleware, (req, res) => {
    const levelId = String(req.body?.level || '').toLowerCase();
    if (!SKILL_LEVELS.some((l) => l.id === levelId)) return res.status(400).json({ error: 'Skill level must be beginner, intermediate, or advanced.' });
    const level = skillLevelInfo(levelId);
    run('UPDATE user_settings SET skill_level = ?, skill_chosen = 1, difficulty = ?, updated_at = ? WHERE user_id = ?', levelId, levelId, now(), req.user.id);
    const granted = applySkillUnlocks(req.user.id, levelId);
    logActivity(req.user.id, 'skill_level_selected', `${level.name}: ${granted.targetCount} Main Path lessons unlocked`);
    const fresh = get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id);
    res.json({
      settings: publicSettings(fresh),
      level: { id: level.id, name: level.name, badge: level.badge, cap: level.cap },
      unlockedCount: granted.targetCount,
      message: `${level.name} selected. ${granted.targetCount} Main Path lessons are unlocked.`,
    });
  });

  // Adaptive Skill Quiz: 24 questions from a 600-question bank. Correct answers raise the difficulty
  // level, wrong answers lower it, and the weighted score places the student on the T5 (lowest) to T0 (highest) scale.
  app.get('/api/skill-quiz', authMiddleware, (req, res) => {
    const s = req.settings;
    const current = s?.rank_tier ? { tier: s.rank_tier, tierName: tierById(s.rank_tier)?.name || '', score: s.rank_score ?? null, at: s.rank_at || null } : null;
    res.json({
      tiers: publicTiers(), questionCount: QUIZ_TOTAL, bankSize: QUESTION_BANK.length, startLevel: QUIZ_START_LEVEL, maxLevel: QUIZ_MAX_LEVEL,
      maxPoints: QUIZ_MAX_POINTS, categories: QUIZ_CATEGORIES, current,
    });
  });

  app.post('/api/skill-quiz/start', authMiddleware, (req, res) => {
    const q = pickQuestion(QUIZ_START_LEVEL, []);
    if (!q) return res.status(503).json({ error: 'The question bank is empty.' });
    const token = signState({ u: req.user.id, q: q.id, h: [] });
    res.json({ token, question: publicQuestion(q), index: 1, total: QUIZ_TOTAL, level: q.level, maxPoints: QUIZ_MAX_POINTS });
  });

  app.post('/api/skill-quiz/answer', authMiddleware, (req, res) => {
    const state = verifyState(req.body?.token);
    if (!state || state.u !== req.user.id) return res.status(400).json({ error: 'This quiz session is not valid. Start the quiz again.' });
    if (String(req.body?.id || '') !== state.q) return res.status(400).json({ error: 'That question does not match this quiz session. Start the quiz again.' });
    const choice = req.body?.choice;
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) return res.status(400).json({ error: 'Choice must be 0, 1, 2, or 3.' });
    const q = questionById(state.q);
    if (!q) return res.status(400).json({ error: 'This quiz session is not valid. Start the quiz again.' });
    const correct = choice === q.answer;
    const history = [...state.h, [q.id, choice]];
    const summary = stateSummary(history);
    const base = { correct, correctChoice: q.answer, explain: q.explain, pointsEarned: correct ? q.level : 0, earnedPoints: summary.earned, level: q.level };
    if (history.length >= QUIZ_TOTAL) {
      const result = buildResult(history);
      run('UPDATE user_settings SET rank_tier = ?, rank_score = ?, rank_at = ?, updated_at = ? WHERE user_id = ?', result.tierId, result.percent, result.at, now(), req.user.id);
      logActivity(req.user.id, 'skill_quiz_completed', `${result.tierId} ${result.tierName} · ${result.percent}% (adaptive, reached Level ${result.reachedLevel})`);
      const fresh = get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id);
      return res.json({ ...base, done: true, index: QUIZ_TOTAL, total: QUIZ_TOTAL, token: null, nextQuestion: null, result: { ...result, saved: true }, settings: publicSettings(fresh) });
    }
    const used = new Set(history.map((entry) => entry[0]));
    const next = pickQuestion(summary.nextLevel, used);
    if (!next) return res.status(503).json({ error: 'No questions are left in the bank.' });
    const token = signState({ u: req.user.id, q: next.id, h: history });
    res.json({ ...base, done: false, index: history.length + 1, total: QUIZ_TOTAL, token, nextQuestion: publicQuestion(next) });
  });

  app.post('/api/mode', authMiddleware, (req, res) => {
    const mode = String(req.body?.mode || '').toLowerCase();
    if (!['student', 'owner', 'developer'].includes(mode)) return res.status(400).json({ error: 'Mode must be student, owner, or developer.' });
    if (mode !== 'student') {
      if (req.user.role !== 'owner') return res.status(403).json({ error: 'Owner authorization required for Owner and Developer modes.' });
      req.settings = { ...req.settings, mode };
    }
    run('UPDATE user_settings SET mode = ?, updated_at = ? WHERE user_id = ?', mode, now(), req.user.id);
    logActivity(req.user.id, 'mode_switch', `Switched to ${mode} mode`);
    const fresh = get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id);
    res.json({ settings: publicSettings(fresh), message: `Now in ${mode.charAt(0).toUpperCase() + mode.slice(1)} mode. Student progress is unchanged.` });
  });

  app.put('/api/settings', authMiddleware, (req, res) => {
    const s = req.settings;
    const b = req.body || {};
    const difficulty = ['beginner', 'intermediate', 'advanced'].includes(b.difficulty) ? b.difficulty : s.difficulty;
    const voiceEnabled = b.voiceEnabled === undefined ? s.voice_enabled : (b.voiceEnabled ? 1 : 0);
    const speechRate = b.speechRate === undefined ? s.speech_rate : Math.max(0.6, Math.min(1.4, Number(b.speechRate) || s.speech_rate));
    const voicePitch = b.voicePitch === undefined ? s.voice_pitch : Math.max(0.5, Math.min(1.4, Number(b.voicePitch) || s.voice_pitch));
    run('UPDATE user_settings SET difficulty = ?, voice_enabled = ?, speech_rate = ?, voice_pitch = ?, updated_at = ? WHERE user_id = ?', difficulty, voiceEnabled, speechRate, voicePitch, now(), req.user.id);
    logActivity(req.user.id, 'settings_updated', 'Learning preferences updated');
    res.json({ settings: publicSettings(get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id)) });
  });

  app.post('/api/assistant/chat', authMiddleware, async (req, res) => {
    try {
      const message = String(req.body?.message || '').trim().slice(0, 1500);
      if (!message) return res.status(400).json({ error: 'Message is required.' });
      const flags = { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) };
      const isFloating = req.body?.context === 'floating';
      if (isFloating && flags.floatingAssistant === false) return res.status(403).json({ error: 'The floating assistant is turned off by the owner.' });
      const context = isFloating ? 'floating' : 'assistant';
      const conv = getOrCreateConversation(req.user.id, req.body?.conversationId, context, isFloating ? 'Floating Assistant' : 'Command Center Chat');
      const history = all('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 10', conv.id).reverse();
      let answer, engine = 'local', links = [];
      const { localAssistantReply } = await import('./professor.js');
      let learnerContext = {};
      try {
        const lessonList = computeLessonRows(req, false).filter((it) => it.row.status === 'published').map(summaryOf);
        const openList = lessonList.filter((l) => !l.locked);
        const skillId = req.settings?.skill_level || 'beginner';
        const preferTier = (list) => list.find((l) => l.difficulty === skillId) || list[0] || null;
        const nextLesson = lessonList.find((l) => l.id === req.settings?.start_lesson_id && !l.locked)
          || preferTier(openList.filter((l) => l.progress.status === 'learning'))
          || preferTier(openList.filter((l) => l.progress.status !== 'mastered'))
          || null;
        const stats = computeUserStats(req.user.id);
        learnerContext = {
          unlockedIds: openList.map((l) => l.id),
          nextLesson: nextLesson ? { id: nextLesson.id, title: nextLesson.title, branch: nextLesson.branch, description: nextLesson.description } : null,
          mastered: lessonList.filter((l) => l.progress.status === 'mastered').length,
          totalLessons: lessonList.length,
          streak: stats.streak || 0,
          rankTier: req.settings?.rank_tier || null,
          rankScore: req.settings?.rank_score ?? null,
        };
      } catch { /* personal context is optional */ }
      const local = localAssistantReply(message, history, learnerContext);
      answer = local.answer;
      links = Array.isArray(local.links) ? local.links : [];
      if (aiEnabled()) {
        try {
          const cfg = getAIConfig();
          const ai = await callAI({ task: 'assistant', system: `${cfg.prompts.assistant}\n${cfg.systemPrompt || ''}`, prompt: message, history, userId: req.user.id, maxTokens: 320, timeoutMs: 45000 });
          const aiText = cleanProse(ai.text);
          if (aiText) { answer = aiText; engine = ai.engine; links = []; }
        } catch { engine = 'local'; }
      }
      addMessage(conv.id, 'user', message, 'user');
      addMessage(conv.id, 'assistant', answer, engine);
      res.json({ answer, engine, conversationId: conv.id, links });
    } catch (err) { req.logError?.('assistant', err); res.status(500).json({ error: 'The assistant could not reply.' }); }
  });

  // Mode-gated owner tools are mounted in routes-owner.js; these helpers are exported for reuse.
  app.locals.lessonHelpers = { computeLessonRows, summaryOf, upsertProgress, formatProgress, progressMap, unlockSet, prereqMap, loadLessonFull };
}

export { computeLessonRows, summaryOf, upsertProgress, formatProgress, loadLessonFull };
