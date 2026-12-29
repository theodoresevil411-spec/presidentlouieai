import crypto from 'node:crypto';
import { all, get, run, tx, now, today, logActivity } from './db.js';
import { computeUserStats, ACHIEVEMENTS } from './knowledge.js';
import { C, txt, head, rule, rect, highlight, A, step, DEFAULT_QUIZ } from './curriculum-kit.js';
import { BRANCHES } from './curriculum.js';

export const BRANCH_COLORS = ['#ff4d5a', '#4d8dff', '#f2c14e', '#46d9e8', '#a78bfa', '#42d392', '#fb923c', '#f472b6'];

export function slugify(title) {
  return String(title || 'lesson').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'lesson';
}

export function branchColorFor(branch) {
  const known = BRANCHES.find((b) => b.name.toLowerCase() === String(branch).toLowerCase());
  if (known) return known.color;
  let h = 0; for (const ch of String(branch)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BRANCH_COLORS[h % BRANCH_COLORS.length];
}

export function defaultLessonContent({ title, description }) {
  const desc = String(description || '').trim() || `This custom lesson explains ${title} and how to use it in a real debate.`;
  const key = String(title).toLowerCase().split(/\s+/).filter((w) => w.length > 3).slice(0, 4);
  return {
    objectives: [`Explain ${title} in your own words`, `Apply ${title} to a practical argument`],
    concepts: [title, 'Custom lesson'],
    steps: [
      step(`What is ${title}?`, desc,
        `In plain words: ${title} is a tool for testing reasons. Start by asking what claim is being made and what would support it.`,
        `Think of ${title} as a lens: it brings one part of an argument into focus while the rest stays in view.`,
        `Use ${title} on a real argument you heard today. State the claim, the reason, and whether the reason supports the claim.`,
        A(head(String(title).toUpperCase(), { size: 34, width: 880 }), rule(64, 108, 170, C.blue),
          rect(64, 160, 860, 180, { color: C.blue, fill: C.panel }), txt(88, 184, desc.slice(0, 300), { size: 26, width: 810 }),
          rect(64, 370, 860, 100, { color: C.gold, fill: C.goldPanel }), txt(88, 388, 'DEBATE LENS', { font: 'display', size: 23, color: C.gold, width: 300 }), txt(88, 426, 'Claim  →  Reasons  →  Test the link.', { size: 25, width: 780 }),
          highlight(64, 438, 500, C.gold))),
    ],
    quiz: DEFAULT_QUIZ(String(title).toLowerCase()),
    teachBack: { prompt: `Explain ${title} in your own words, as if teaching a beginner. Include an example.`, keywords: [...new Set([...key, 'because', 'claim', 'reason', 'example', 'argument'])] },
    application: { prompt: `Create a short argument that uses ${title} correctly, then explain why it works.`, keywords: [...new Set([...key, 'claim', 'premise', 'conclusion', 'reason', 'because', 'supports'])] },
  };
}

export function validateLessonContent(content) {
  if (!content || typeof content !== 'object') return 'Content must be an object.';
  if (!Array.isArray(content.steps) || content.steps.length === 0) return 'Content must include at least one board step.';
  if (content.steps.length > 40) return 'Keep the lesson to 40 board steps or fewer.';
  for (const [i, s] of content.steps.entries()) {
    if (!s || typeof s.title !== 'string' || !s.title.trim()) return `Step ${i + 1} needs a title.`;
    if (typeof s.narration !== 'string' || !s.narration.trim()) return `Step ${i + 1} needs narration.`;
    if (s.simpler !== undefined && typeof s.simpler !== 'string') return `Step ${i + 1}: simpler explanation must be text.`;
    if (!Array.isArray(s.ops)) return `Step ${i + 1} needs an ops array.`;
    for (const op of s.ops) {
      if (!op || op.type !== 'add' || !op.el || typeof op.el !== 'object' || !op.el.type || !op.el.id) return `Step ${i + 1} has an invalid board operation. Each op must be {"type":"add","el":{...}} with type and id.`;
    }
  }
  if (!Array.isArray(content.quiz) || content.quiz.length === 0) return 'Content must include at least one quiz question.';
  for (const [i, q] of content.quiz.entries()) {
    if (!q.question || !Array.isArray(q.options) || q.options.length < 2) return `Quiz question ${i + 1} needs a question and at least two options.`;
    if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) return `Quiz question ${i + 1} needs a valid answer index.`;
  }
  if (!content.teachBack?.prompt || !Array.isArray(content.teachBack?.keywords) || !content.teachBack.keywords.length) return 'Teach Back needs a prompt and at least one keyword.';
  if (!content.application?.prompt || !Array.isArray(content.application?.keywords) || !content.application.keywords.length) return 'Application needs a prompt and at least one keyword.';
  return null;
}

export function createLesson({ title, branch, difficulty = 'beginner', description = '', prereqs = [], x, y, content, createdBy = null, publish = false }) {
  const cleanTitle = String(title || '').trim().slice(0, 90);
  if (cleanTitle.length < 3) throw Object.assign(new Error('Lesson title must be at least 3 characters.'), { status: 400 });
  const branchName = String(branch || 'Custom').trim().slice(0, 40) || 'Custom';
  const allLessons = all('SELECT id, x, y, order_index, branch FROM lessons ORDER BY order_index DESC');
  let id = slugify(cleanTitle);
  if (get('SELECT id FROM lessons WHERE id = ?', id)) id = `${id}-${crypto.randomBytes(2).toString('hex')}`;
  const existingPrereqs = (Array.isArray(prereqs) ? prereqs : []).filter((p) => get('SELECT id FROM lessons WHERE id = ?', p));
  const finalContent = content || defaultLessonContent({ title: cleanTitle, description });
  const problem = validateLessonContent(finalContent);
  if (problem) throw Object.assign(new Error(problem), { status: 400 });
  const sameBranch = all('SELECT x, y FROM lessons WHERE branch = ? ORDER BY order_index DESC', branchName);
  const maxOrder = allLessons[0]?.order_index || 0;
  const autoX = sameBranch.length ? Number(sameBranch[0].x) + 185 : Math.min(1180, 40 + (allLessons.length % 6) * 185);
  const autoY = sameBranch.length ? Number(sameBranch[0].y) + 96 : 60 + ((allLessons.length * 83) % 520);
  const fx = Number.isFinite(Number(x)) && x !== undefined && x !== null ? Math.max(0, Number(x)) : autoX;
  const fy = Number.isFinite(Number(y)) && y !== undefined && y !== null ? Math.max(0, Number(y)) : autoY;
  const t = now();
  tx(() => {
    run(`INSERT INTO lessons(id, title, subtitle, branch, branch_color, difficulty, description, order_index, x, y, status, version, content_json, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      id, cleanTitle, String(description || '').slice(0, 140) || 'Custom lesson', branchName, branchColorFor(branchName), ['beginner', 'intermediate', 'advanced'].includes(difficulty) ? difficulty : 'beginner', String(description || '').slice(0, 800), maxOrder + 1, fx, fy, publish ? 'published' : 'draft', JSON.stringify(finalContent), createdBy, t, t);
    for (const p of existingPrereqs) run('INSERT OR IGNORE INTO prerequisites(lesson_id, prereq_id) VALUES (?, ?)', id, p);
  });
  return get('SELECT * FROM lessons WHERE id = ?', id);
}

export function updateLesson(id, patch = {}) {
  const row = get('SELECT * FROM lessons WHERE id = ?', id);
  if (!row) throw Object.assign(new Error('Lesson not found.'), { status: 404 });
  const sets = [], vals = [];
  const addField = (col, val) => { sets.push(`${col} = ?`); vals.push(val); };
  if (patch.title !== undefined) { const t = String(patch.title).trim().slice(0, 90); if (t.length < 3) throw Object.assign(new Error('Title is too short.'), { status: 400 }); addField('title', t); }
  if (patch.subtitle !== undefined) addField('subtitle', String(patch.subtitle).slice(0, 140));
  if (patch.branch !== undefined) { addField('branch', String(patch.branch).trim().slice(0, 40) || row.branch); addField('branch_color', branchColorFor(patch.branch || row.branch)); }
  if (patch.difficulty !== undefined) { if (!['beginner', 'intermediate', 'advanced'].includes(patch.difficulty)) throw Object.assign(new Error('Invalid difficulty.'), { status: 400 }); addField('difficulty', patch.difficulty); }
  if (patch.description !== undefined) addField('description', String(patch.description).slice(0, 800));
  if (patch.order_index !== undefined) addField('order_index', Number(patch.order_index) || row.order_index);
  if (patch.x !== undefined) addField('x', Math.max(0, Number(patch.x) || 0));
  if (patch.y !== undefined) addField('y', Math.max(0, Number(patch.y) || 0));
  if (patch.status !== undefined) { if (!['published', 'draft', 'archived'].includes(patch.status)) throw Object.assign(new Error('Invalid status.'), { status: 400 }); addField('status', patch.status); }
  if (patch.content !== undefined) {
    const problem = validateLessonContent(patch.content);
    if (problem) throw Object.assign(new Error(problem), { status: 400 });
    addField('content_json', JSON.stringify(patch.content));
  }
  addField('version', Number(row.version || 1) + 1);
  addField('updated_at', now());
  tx(() => {
    run(`UPDATE lessons SET ${sets.join(', ')} WHERE id = ?`, ...vals, id);
    if (Array.isArray(patch.prereqs)) {
      const clean = [...new Set(patch.prereqs.filter((p) => p !== id && get('SELECT id FROM lessons WHERE id = ?', p)))];
      run('DELETE FROM prerequisites WHERE lesson_id = ?', id);
      for (const p of clean) run('INSERT OR IGNORE INTO prerequisites(lesson_id, prereq_id) VALUES (?, ?)', id, p);
    }
  });
  return get('SELECT * FROM lessons WHERE id = ?', id);
}

export function resetUserProgress(userId, actorId = null) {
  const u = get('SELECT * FROM users WHERE id = ?', userId);
  if (!u) throw Object.assign(new Error('User not found.'), { status: 404 });
  tx(() => {
    run('DELETE FROM progress WHERE user_id = ?', userId);
    run('DELETE FROM unlocks WHERE user_id = ?', userId);
    run('UPDATE user_settings SET start_lesson_id = NULL, updated_at = ? WHERE user_id = ?', now(), userId);
  });
  logActivity(userId, 'progress_reset', actorId && actorId !== userId ? `Reset by owner #${actorId}` : 'Personal progress reset');
  return { ok: true, userId };
}

export function unlockAllForUser(userId, actorId = null) {
  const lessons = all("SELECT id FROM lessons WHERE status = 'published'");
  tx(() => {
    for (const l of lessons) run('INSERT OR IGNORE INTO unlocks(user_id, lesson_id, granted_by, created_at) VALUES (?, ?, ?, ?)', userId, l.id, actorId, now());
  });
  return { ok: true, granted: lessons.length };
}

export function setStartingLesson(userId, lessonId, actorId = null) {
  const row = get('SELECT * FROM lessons WHERE id = ?', lessonId);
  if (!row) throw Object.assign(new Error('Lesson not found.'), { status: 404 });
  if (row.status === 'archived') throw Object.assign(new Error('That lesson is archived.'), { status: 400 });
  run('INSERT OR IGNORE INTO unlocks(user_id, lesson_id, granted_by, created_at) VALUES (?, ?, ?, ?)', userId, lessonId, actorId, now());
  run('UPDATE user_settings SET start_lesson_id = ?, updated_at = ? WHERE user_id = ?', lessonId, now(), userId);
  logActivity(userId, 'starting_point_set', row.title);
  return { ok: true, lessonId, title: row.title, unlocked: true };
}

export function userAdminRow(u) {
  const learned = get("SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND status = 'mastered'", u.id)?.n || 0;
  const learning = get("SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND status = 'learning'", u.id)?.n || 0;
  const debates = get('SELECT COUNT(*) AS n FROM debates WHERE user_id = ?', u.id)?.n || 0;
  const diagrams = get('SELECT COUNT(*) AS n FROM diagrams WHERE user_id = ?', u.id)?.n || 0;
  return { id: u.id, username: u.username, displayName: u.display_name, role: u.role, active: Boolean(u.active), createdAt: u.created_at, lastLogin: u.last_login, mastered: learned, learning, debates, diagrams, unlockCount: get('SELECT COUNT(*) AS n FROM unlocks WHERE user_id = ?', u.id)?.n || 0 };
}

export function listUsers(q = '') {
  const query = String(q || '').toLowerCase().trim();
  let rows = all('SELECT * FROM users ORDER BY id');
  if (query) rows = rows.filter((u) => u.username_lower.includes(query) || u.display_name.toLowerCase().includes(query));
  return rows.map(userAdminRow);
}

function parseJson(value, fallback) { try { return JSON.parse(value); } catch { return fallback; } }

// Full read-only account view for the owner. Never returns password or recovery hashes.
export function userAccountDetail(id) {
  const u = get('SELECT * FROM users WHERE id = ?', id);
  if (!u) return null;
  const s = get('SELECT * FROM user_settings WHERE user_id = ?', id);
  const stats = computeUserStats(id);
  const unlockedMap = Object.fromEntries(all('SELECT achievement_id, unlocked_at FROM achievements WHERE user_id = ?', id).map((r) => [r.achievement_id, r.unlocked_at]));
  const achievements = ACHIEVEMENTS.map((a) => {
    const current = Math.min(stats[a.metric] || 0, a.goal);
    return { id: a.id, title: a.title, description: a.description, tier: a.tier, metric: a.metric, goal: a.goal, current, unlocked: Boolean(unlockedMap[a.id]), unlockedAt: unlockedMap[a.id] || null };
  });
  const prog = Object.fromEntries(all('SELECT * FROM progress WHERE user_id = ?', id).map((r) => [r.lesson_id, r]));
  const unlockRows = all('SELECT k.lesson_id, k.created_at, l.title FROM unlocks k LEFT JOIN lessons l ON l.id = k.lesson_id WHERE k.user_id = ? ORDER BY k.created_at DESC', id);
  const unlockSet = new Set(unlockRows.map((r) => r.lesson_id));
  const pre = {};
  for (const r of all('SELECT lesson_id, prereq_id FROM prerequisites')) (pre[r.lesson_id] ||= []).push(r.prereq_id);
  const lessons = all("SELECT * FROM lessons WHERE status != 'archived' ORDER BY order_index, created_at").map((l) => {
    const p = prog[l.id];
    return {
      id: l.id, title: l.title, branch: l.branch, status: l.status, difficulty: l.difficulty,
      progress: p?.status || 'not_started', quizScore: p?.quiz_score || 0, teachbackScore: p?.teachback_score || 0, applicationScore: p?.application_score || 0,
      attempts: p?.attempts || 0, startedAt: p?.started_at || null, masteredAt: p?.mastered_at || null, updatedAt: p?.updated_at || null,
      unlocked: unlockSet.has(l.id), prereqs: pre[l.id] || [],
    };
  });
  const debates = all('SELECT id, kind, title, topic, input_text, score, created_at FROM debates WHERE user_id = ? ORDER BY created_at DESC LIMIT 25', id)
    .map((r) => ({ id: r.id, kind: r.kind, title: r.title, topic: r.topic, score: r.score, excerpt: String(r.input_text || '').slice(0, 260), createdAt: r.created_at }));
  const savedItems = all('SELECT id, type, title, content, tags_json, source, created_at FROM saved_items WHERE user_id = ? ORDER BY updated_at DESC LIMIT 25', id)
    .map((r) => ({ id: r.id, type: r.type, title: r.title, excerpt: String(r.content || '').slice(0, 500), tags: parseJson(r.tags_json, []), source: r.source, createdAt: r.created_at }));
  const diagrams = all('SELECT id, title, elements_json, lesson_id, updated_at FROM diagrams WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20', id)
    .map((r) => ({ id: r.id, title: r.title, lessonId: r.lesson_id || null, elements: parseJson(r.elements_json, []).length, updatedAt: r.updated_at }));
  const practice = all('SELECT id, opponent, topic, side, difficulty, rounds_json, status, score_json, created_at, updated_at FROM practice_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', id)
    .map((r) => { const sc = parseJson(r.score_json, {}); return { id: r.id, opponent: r.opponent, topic: r.topic, side: r.side, difficulty: r.difficulty, rounds: parseJson(r.rounds_json, []).length, status: r.status, score: typeof sc?.overall === 'number' ? sc.overall : null, grade: sc?.grade || null, createdAt: r.created_at, updatedAt: r.updated_at }; });
  const activity = all('SELECT type, detail, created_at FROM activity_log WHERE user_id = ? ORDER BY id DESC LIMIT 30', id).map((r) => ({ type: r.type, detail: r.detail, createdAt: r.created_at }));
  const aiUsage = get('SELECT COUNT(*) AS calls, COALESCE(SUM(success), 0) AS ok FROM ai_usage WHERE user_id = ?', id) || { calls: 0, ok: 0 };
  const messageCount = get('SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.user_id = ?', id)?.n || 0;
  return {
    user: {
      ...userAdminRow(u),
      settings: s ? { mode: s.mode, difficulty: s.difficulty, voiceEnabled: Boolean(s.voice_enabled), speechRate: s.speech_rate, voicePitch: s.voice_pitch, theme: s.theme, startLessonId: s.start_lesson_id || null, updatedAt: s.updated_at } : null,
    },
    stats: { ...stats, achievementsUnlocked: achievements.filter((a) => a.unlocked).length, achievementsTotal: achievements.length, savedItemsTotal: get('SELECT COUNT(*) AS n FROM saved_items WHERE user_id = ?', id)?.n || 0, debatesTotal: get('SELECT COUNT(*) AS n FROM debates WHERE user_id = ?', id)?.n || 0, practiceTotal: get('SELECT COUNT(*) AS n FROM practice_sessions WHERE user_id = ?', id)?.n || 0, unlocks: unlockRows.length, aiCalls: aiUsage.calls || 0, chatMessages: messageCount },
    achievements, lessons, unlocks: unlockRows.map((r) => ({ lessonId: r.lesson_id, title: r.title || r.lesson_id, createdAt: r.created_at })),
    debates, savedItems, diagrams, practice, activity,
  };
}

export function ownerOverview() {
  const count = (sql) => get(sql)?.n || 0;
  const recent = all('SELECT a.type, a.detail, a.created_at, u.username FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 14');
  return {
    users: { total: count('SELECT COUNT(*) AS n FROM users'), active: count('SELECT COUNT(*) AS n FROM users WHERE active = 1'), newThisWeek: count("SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now','-7 days')"), onlineRecently: count("SELECT COUNT(*) AS n FROM users WHERE last_login >= datetime('now','-1 day')") },
    lessons: { total: count("SELECT COUNT(*) AS n FROM lessons WHERE status != 'archived'"), published: count("SELECT COUNT(*) AS n FROM lessons WHERE status = 'published'"), drafts: count("SELECT COUNT(*) AS n FROM lessons WHERE status = 'draft'"), custom: count("SELECT COUNT(*) AS n FROM lessons WHERE created_by IS NOT NULL") },
    progress: { records: count('SELECT COUNT(*) AS n FROM progress'), mastered: count("SELECT COUNT(*) AS n FROM progress WHERE status = 'mastered'"), learning: count("SELECT COUNT(*) AS n FROM progress WHERE status = 'learning'") },
    content: { debates: count('SELECT COUNT(*) AS n FROM debates'), savedArguments: count('SELECT COUNT(*) AS n FROM saved_items'), diagrams: count('SELECT COUNT(*) AS n FROM diagrams WHERE 1=1'), practiceSessions: count('SELECT COUNT(*) AS n FROM practice_sessions'), aiConversations: count('SELECT COUNT(*) AS n FROM conversations') },
    ai: { calls24h: count("SELECT COUNT(*) AS n FROM ai_usage WHERE created_at >= datetime('now','-1 day')"), failures24h: count("SELECT COUNT(*) AS n FROM ai_usage WHERE success = 0 AND created_at >= datetime('now','-1 day')") },
    backups: count('SELECT COUNT(*) AS n FROM activity_log WHERE type = ?') ,
    recentActivity: recent,
  };
}

export function analyticsData() {
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setUTCDate(d.getUTCDate() - i); days.push(d.toISOString().slice(0, 10)); }
  const activityByDay = days.map((d) => ({ date: d, events: get("SELECT COUNT(*) AS n FROM activity_log WHERE substr(created_at,1,10) = ?", d)?.n || 0 }));
  const lessonMastery = all(`SELECT l.id, l.title, l.branch, SUM(CASE WHEN p.status = 'mastered' THEN 1 ELSE 0 END) AS mastered, SUM(CASE WHEN p.status = 'learning' THEN 1 ELSE 0 END) AS learning, COUNT(p.id) AS started FROM lessons l LEFT JOIN progress p ON p.lesson_id = l.id WHERE l.status = 'published' GROUP BY l.id ORDER BY mastered DESC, l.order_index LIMIT 20`);
  const signupsByDay = days.map((d) => ({ date: d, count: get('SELECT COUNT(*) AS n FROM users WHERE substr(created_at,1,10) = ?', d)?.n || 0 }));
  const kindCounts = all('SELECT kind, COUNT(*) AS n FROM debates GROUP BY kind ORDER BY n DESC');
  const aiByTask = all('SELECT task, COUNT(*) AS n, AVG(latency_ms) AS avgMs, SUM(success) AS ok FROM (SELECT task, latency_ms, success FROM ai_usage WHERE created_at >= datetime(\'now\',\'-7 days\')) GROUP BY task ORDER BY n DESC LIMIT 12');
  return { generatedAt: now(), days, activityByDay, lessonMastery, signupsByDay, kindCounts, aiByTask, totals: { users: get('SELECT COUNT(*) AS n FROM users')?.n || 0, weeklyEvents: activityByDay.reduce((n, d) => n + d.events, 0) } };
}

export { today };
