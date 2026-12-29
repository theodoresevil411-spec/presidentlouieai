import { all, get, run, now, logActivity, getSetting, setSetting, backupDatabase, pruneBackups, listBackups } from './db.js';
import { authMiddleware, requireOwner, publicUser } from './auth.js';
import { getPublicAIConfig, saveAIConfig, checkProvider, testAIPrompt, aiEnabled, AIUnavailableError } from './ai.js';
import { DEFAULT_FEATURES, DEFAULT_WHITEBOARD } from './seed.js';
import { createLesson, updateLesson, listUsers, userAccountDetail, ownerOverview, analyticsData, setStartingLesson, unlockAllForUser, resetUserProgress } from './owner-utils.js';
import { getCommandHistory, executeCommand, COMMAND_HELP } from './commands.js';
import { loadLessonFull } from './professor.js';
import { safeParse } from './routes-debate.js';
import { activeAnnouncements, listAnnouncements, createAnnouncement, setAnnouncementActive, deleteAnnouncement, touchPresence, clearPresence, listPresence, countOnlinePresence, PRESENCE_ONLINE_MS } from './site.js';

const ownerMode = [authMiddleware, requireOwner, (req, res, next) => {
  if ((req.settings?.mode || 'student') !== 'owner') return res.status(403).json({ error: 'Switch to Owner mode to use the Owner Panel.' });
  next();
}];

function backupList() { return listBackups(); }

export function registerOwnerRoutes(app) {
  // Signed-in website features: presence heartbeat and active announcements.
  app.post('/api/presence/heartbeat', authMiddleware, (req, res) => {
    touchPresence(req.user.id, { path: req.body?.path, device: req.body?.device });
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, announcements: activeAnnouncements(), serverTime: now() });
  });
  app.post('/api/presence/leave', authMiddleware, (req, res) => {
    clearPresence(req.user.id);
    res.json({ ok: true });
  });
  app.get('/api/announcements/active', authMiddleware, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ announcements: activeAnnouncements(), serverTime: now() });
  });

  // Commands are available to the authorized owner in any mode so /owner and /system can switch modes.
  app.post('/api/commands', authMiddleware, requireOwner, async (req, res) => {
    try {
      const out = await executeCommand(req, req.body?.command, Boolean(req.body?.confirm));
      res.json(out);
    } catch (err) { req.logError?.('commands', err); res.status(500).json({ error: `Command failed: ${err.message}` }); }
  });
  app.get('/api/commands/history', authMiddleware, requireOwner, (req, res) => {
    res.json({ history: getCommandHistory(req.user.id, 30), help: COMMAND_HELP });
  });

  app.get('/api/owner/overview', ...ownerMode, (req, res) => {
    const overview = ownerOverview();
    overview.backups = backupList().length;
    overview.onlineNow = countOnlinePresence();
    overview.owner = publicUser(req.user);
    overview.ai = { ...getPublicAIConfig(), health: null };
    res.json(overview);
  });

  app.get('/api/owner/users', ...ownerMode, (req, res) => {
    res.json({ users: listUsers(req.query.q || '') });
  });

  app.get('/api/owner/users/:id', ...ownerMode, (req, res) => {
    const detail = userAccountDetail(Number(req.params.id));
    if (!detail) return res.status(404).json({ error: 'User not found.' });
    logActivity(req.user.id, 'user_viewed', `Viewed account @${detail.user.username}`);
    res.json(detail);
  });

  app.put('/api/owner/users/:id', ...ownerMode, (req, res) => {
    const id = Number(req.params.id);
    const target = get('SELECT * FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'The owner account cannot be changed here.' });
    const sets = [], vals = [];
    if (req.body?.active !== undefined) { sets.push('active = ?'); vals.push(req.body.active ? 1 : 0); }
    if (req.body?.displayName !== undefined) {
      const dn = String(req.body.displayName).trim().slice(0, 40);
      if (dn.length < 2) return res.status(400).json({ error: 'Display name is too short.' });
      sets.push('display_name = ?'); vals.push(dn);
    }
    if (!sets.length) return res.status(400).json({ error: 'Nothing to update.' });
    run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, ...vals, id);
    logActivity(req.user.id, 'user_updated', `${target.username}: ${sets.join(', ')}`);
    res.json({ user: listUsers('').find((u) => u.id === id) });
  });

  app.post('/api/owner/users/:id/reset-progress', ...ownerMode, (req, res) => {
    const id = Number(req.params.id);
    const target = get('SELECT * FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Use the personal Reset Progress control for the owner account.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirmation required. This erases the user\'s lesson progress.' });
    resetUserProgress(id, req.user.id);
    res.json({ ok: true, message: `Progress reset for @${target.username}.` });
  });

  app.post('/api/owner/users/:id/unlock-all', ...ownerMode, (req, res) => {
    const id = Number(req.params.id);
    const target = get('SELECT * FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Use Unlock All Lessons in your personal controls.' });
    const r = unlockAllForUser(id, req.user.id);
    logActivity(req.user.id, 'user_unlock_all', `${target.username}: ${r.granted} lessons`);
    res.json({ ok: true, granted: r.granted, message: `Unlocked ${r.granted} lessons for @${target.username}.` });
  });

  app.post('/api/owner/users/:id/unlock', ...ownerMode, (req, res) => {
    const id = Number(req.params.id);
    const target = get('SELECT * FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner') return res.status(403).json({ error: 'Use your personal starting-point controls.' });
    const lesson = get('SELECT * FROM lessons WHERE id = ?', req.body?.lessonId);
    if (!lesson) return res.status(404).json({ error: 'Lesson not found.' });
    run('INSERT OR IGNORE INTO unlocks(user_id, lesson_id, granted_by, created_at) VALUES (?, ?, ?, ?)', id, lesson.id, req.user.id, now());
    res.json({ ok: true, message: `Unlocked "${lesson.title}" for @${target.username}.` });
  });

  app.get('/api/owner/lessons', ...ownerMode, (req, res) => {
    const rows = all('SELECT * FROM lessons ORDER BY order_index, created_at');
    const pre = {};
    for (const r of all('SELECT lesson_id, prereq_id FROM prerequisites')) (pre[r.lesson_id] ||= []).push(r.prereq_id);
    const lessons = rows.map((r) => ({
      id: r.id, title: r.title, subtitle: r.subtitle, branch: r.branch, branchColor: r.branch_color, difficulty: r.difficulty, description: r.description,
      order: r.order_index, x: r.x, y: r.y, status: r.status, version: r.version, isCustom: Boolean(r.created_by), createdAt: r.created_at, updatedAt: r.updated_at,
      prereqs: pre[r.id] || [], content: safeParse(r.content_json, {}), started: get('SELECT COUNT(*) AS n FROM progress WHERE lesson_id = ?', r.id)?.n || 0, mastered: get("SELECT COUNT(*) AS n FROM progress WHERE lesson_id = ? AND status = 'mastered'", r.id)?.n || 0,
    }));
    res.json({ lessons });
  });

  app.post('/api/owner/lessons', ...ownerMode, (req, res) => {
    try {
      const b = req.body || {};
      const row = createLesson({ title: b.title, branch: b.branch, difficulty: b.difficulty, description: b.description, prereqs: b.prereqs, x: b.x, y: b.y, content: b.content, createdBy: req.user.id, publish: Boolean(b.publish) });
      logActivity(req.user.id, 'lesson_created', row.title);
      run('UPDATE lessons SET subtitle = ? WHERE id = ?', String(b.subtitle || 'Custom lesson').slice(0, 140), row.id);
      res.status(201).json({ lesson: { ...loadLessonFull(get('SELECT * FROM lessons WHERE id = ?', row.id)), prereqs: b.prereqs || [] } });
    } catch (err) { res.status(err.status || 500).json({ error: err.message || 'Could not create lesson.' }); }
  });

  app.put('/api/owner/lessons/:id', ...ownerMode, (req, res) => {
    try {
      const row = updateLesson(req.params.id, req.body || {});
      logActivity(req.user.id, 'lesson_updated', row.title);
      res.json({ lesson: { ...loadLessonFull(row), prereqs: all('SELECT prereq_id FROM prerequisites WHERE lesson_id = ?', row.id).map((x) => x.prereq_id) } });
    } catch (err) { res.status(err.status || 500).json({ error: err.message || 'Could not update lesson.' }); }
  });

  app.post('/api/owner/lessons/:id/publish', ...ownerMode, (req, res) => {
    const row = get('SELECT * FROM lessons WHERE id = ?', req.params.id);
    if (!row) return res.status(404).json({ error: 'Lesson not found.' });
    const publish = req.body?.publish !== false;
    run('UPDATE lessons SET status = ?, version = version + 1, updated_at = ? WHERE id = ?', publish ? 'published' : 'draft', now(), row.id);
    logActivity(req.user.id, publish ? 'lesson_published' : 'lesson_unpublished', row.title);
    res.json({ ok: true, status: publish ? 'published' : 'draft', message: `"${row.title}" is now ${publish ? 'published' : 'a draft'}. User progress was preserved.` });
  });

  app.post('/api/owner/lessons/:id/archive', ...ownerMode, (req, res) => {
    const row = get('SELECT * FROM lessons WHERE id = ?', req.params.id);
    if (!row) return res.status(404).json({ error: 'Lesson not found.' });
    if (!row.created_by) return res.status(403).json({ error: 'Core curriculum lessons cannot be archived.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirmation required to archive this lesson.' });
    run("UPDATE lessons SET status = 'archived', updated_at = ? WHERE id = ?", now(), row.id);
    logActivity(req.user.id, 'lesson_archived', row.title);
    res.json({ ok: true, message: `"${row.title}" archived.` });
  });

  app.put('/api/owner/teachmap/:id/position', ...ownerMode, (req, res) => {
    const row = get('SELECT id FROM lessons WHERE id = ?', req.params.id);
    if (!row) return res.status(404).json({ error: 'Lesson not found.' });
    const x = Math.max(0, Math.min(2400, Number(req.body?.x) || 0));
    const y = Math.max(0, Math.min(1600, Number(req.body?.y) || 0));
    run('UPDATE lessons SET x = ?, y = ?, updated_at = ? WHERE id = ?', x, y, now(), row.id);
    res.json({ ok: true, id: row.id, x, y });
  });

  app.post('/api/owner/start-lesson', ...ownerMode, (req, res) => {
    try {
      const r = setStartingLesson(req.user.id, String(req.body?.lessonId || ''), req.user.id);
      res.json(r);
    } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
  });

  app.post('/api/owner/unlock-all', ...ownerMode, (req, res) => {
    const r = unlockAllForUser(req.user.id, req.user.id);
    logActivity(req.user.id, 'unlock_all', `${r.granted} lessons unlocked`);
    res.json({ ok: true, granted: r.granted, message: `Unlocked ${r.granted} published lessons. Progress was not changed.` });
  });

  app.post('/api/owner/reset-progress', ...ownerMode, (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirmation required. This erases your lesson progress and unlocks.' });
    resetUserProgress(req.user.id, req.user.id);
    res.json({ ok: true, message: 'Personal learning progress reset. Saved items and debate history are unchanged.' });
  });

  app.get('/api/owner/ai-config', ...ownerMode, async (req, res) => {
    const health = await checkProvider();
    res.json({ config: getPublicAIConfig(), health, enabled: aiEnabled() });
  });

  app.put('/api/owner/ai-config', ...ownerMode, async (req, res) => {
    try {
      const b = req.body || {};
      if (b.baseUrl !== undefined && !/^https?:\/\//i.test(String(b.baseUrl))) return res.status(400).json({ error: 'Base URL must start with http:// or https://.' });
      if (b.provider && !/^[a-z0-9_-]{2,30}$/i.test(b.provider)) return res.status(400).json({ error: 'Provider name is invalid.' });
      if (b.model !== undefined && !String(b.model).trim()) return res.status(400).json({ error: 'Model name is required.' });
      const config = saveAIConfig(b);
      logActivity(req.user.id, 'ai_config_updated', `${config.provider}:${config.model}`);
      const health = await checkProvider();
      res.json({ config, health, message: 'AI configuration saved. API keys are encrypted and never returned to the browser.' });
    } catch (err) { req.logError?.('owner-ai', err); res.status(500).json({ error: 'Could not save AI configuration.' }); }
  });

  app.post('/api/owner/ai-config/test', ...ownerMode, async (req, res) => {
    try {
      const out = await testAIPrompt({ prompt: req.body?.prompt || 'Reply with exactly: PRESIDENT LOUIE AI ONLINE', userId: req.user.id, maxTokens: 100 });
      res.json({ ok: true, output: out.text, engine: out.engine, latencyMs: out.latencyMs, provider: out.provider, model: out.model });
    } catch (err) {
      res.status(502).json({ ok: false, error: err instanceof AIUnavailableError ? err.message : 'AI test failed.' });
    }
  });

  app.get('/api/owner/whiteboard-config', ...ownerMode, (req, res) => {
    res.json({ config: { ...DEFAULT_WHITEBOARD, ...(getSetting('whiteboard_config', {}) || {}) } });
  });
  app.put('/api/owner/whiteboard-config', ...ownerMode, (req, res) => {
    const current = { ...DEFAULT_WHITEBOARD, ...(getSetting('whiteboard_config', {}) || {}) };
    const b = req.body || {};
    const next = {
      grid: b.grid === undefined ? current.grid : Boolean(b.grid),
      snap: b.snap === undefined ? current.snap : Boolean(b.snap),
      defaultColor: /^#[0-9a-f]{6}$/i.test(String(b.defaultColor || '')) ? b.defaultColor : current.defaultColor,
      playbackSpeed: b.playbackSpeed === undefined ? current.playbackSpeed : Math.max(0.5, Math.min(2, Number(b.playbackSpeed) || 1)),
    };
    setSetting('whiteboard_config', next);
    logActivity(req.user.id, 'whiteboard_config_updated', 'Whiteboard settings changed');
    res.json({ config: next, message: 'Whiteboard configuration saved.' });
  });

  app.get('/api/owner/features', ...ownerMode, (req, res) => {
    res.json({ flags: { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) } });
  });
  app.put('/api/owner/features', ...ownerMode, (req, res) => {
    const current = { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) };
    const patch = req.body?.flags && typeof req.body.flags === 'object' ? req.body.flags : req.body || {};
    const next = { ...current };
    for (const key of Object.keys(DEFAULT_FEATURES)) if (patch[key] !== undefined) next[key] = Boolean(patch[key]);
    setSetting('feature_flags', next);
    logActivity(req.user.id, 'features_updated', JSON.stringify(next));
    res.json({ flags: next, message: 'Feature flags saved.' });
  });

  app.get('/api/owner/analytics', ...ownerMode, (req, res) => {
    res.json({ analytics: analyticsData() });
  });

  app.get('/api/owner/presence', ...ownerMode, (req, res) => {
    const rows = listPresence();
    res.set('Cache-Control', 'no-store');
    res.json({
      online: rows.filter((r) => r.online),
      recent: rows.filter((r) => !r.online).slice(0, 30),
      onlineWindowSec: Math.round(PRESENCE_ONLINE_MS / 1000),
      totalUsers: get('SELECT COUNT(*) AS n FROM users')?.n || 0,
      serverTime: now(),
    });
  });

  app.get('/api/owner/announcements', ...ownerMode, (req, res) => {
    res.json({ announcements: listAnnouncements() });
  });
  app.post('/api/owner/announcements', ...ownerMode, (req, res) => {
    try {
      const announcement = createAnnouncement({ message: req.body?.message, level: req.body?.level, userId: req.user.id });
      res.status(201).json({ announcement, announcements: listAnnouncements(), message: 'Announcement sent. It now shows across the website.' });
    } catch (err) { res.status(err.status || 500).json({ error: err.message || 'Could not send the announcement.' }); }
  });
  app.post('/api/owner/announcements/:id/toggle', ...ownerMode, (req, res) => {
    try {
      const active = req.body?.active === undefined ? undefined : Boolean(req.body.active);
      const current = get('SELECT active FROM announcements WHERE id = ?', req.params.id);
      if (!current) return res.status(404).json({ error: 'Announcement not found.' });
      const announcement = setAnnouncementActive(req.params.id, active === undefined ? !current.active : active, req.user.id);
      res.json({ announcement, announcements: listAnnouncements(), message: announcement?.active ? 'Announcement is now visible on the website.' : 'Announcement is now hidden from the website.' });
    } catch (err) { res.status(err.status || 500).json({ error: err.message || 'Could not update the announcement.' }); }
  });
  app.delete('/api/owner/announcements/:id', ...ownerMode, (req, res) => {
    try {
      deleteAnnouncement(req.params.id, req.user.id);
      res.json({ announcements: listAnnouncements(), message: 'Announcement deleted.' });
    } catch (err) { res.status(err.status || 500).json({ error: err.message || 'Could not delete the announcement.' }); }
  });

  app.get('/api/owner/backups', ...ownerMode, (req, res) => {
    res.json({ backups: backupList(), directory: 'data/backups' });
  });
  app.post('/api/owner/backups', ...ownerMode, (req, res) => {
    try {
      const created = backupDatabase('manual');
      pruneBackups(12);
      logActivity(req.user.id, 'backup_created', created.filename);
      res.status(201).json({ created, backups: backupList(), message: `Backup created: ${created.filename}` });
    } catch (err) { req.logError?.('backup', err); res.status(500).json({ error: `Backup failed: ${err.message}` }); }
  });
}
