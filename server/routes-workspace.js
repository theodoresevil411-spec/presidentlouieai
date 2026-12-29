import crypto from 'node:crypto';
import { all, get, run, now, logActivity } from './db.js';
import { authMiddleware, publicUser, publicSettings } from './auth.js';
import { libraryEntries, JARGON, getAchievements, getDailyChallenges, computeUserStats } from './knowledge.js';
import { safeParse } from './routes-debate.js';

const str = (v, max = 20000) => String(v ?? '').trim().slice(0, max);

export function registerWorkspaceRoutes(app) {
  app.get('/api/library', authMiddleware, (req, res) => {
    const q = str(req.query.q, 120).toLowerCase();
    const category = str(req.query.category, 60);
    let entries = libraryEntries();
    if (category && category !== 'All') entries = entries.filter((e) => e.category === category);
    if (q) entries = entries.filter((e) => `${e.title} ${e.subtitle} ${e.body} ${e.example || ''} ${e.why || ''} ${(e.tags || []).join(' ')}`.toLowerCase().includes(q));
    const categories = ['All', ...new Set(libraryEntries().map((e) => e.category))];
    res.json({ entries, categories, total: libraryEntries().length, matched: entries.length });
  });

  app.get('/api/tools/jargon', authMiddleware, (req, res) => {
    res.json({ jargon: JARGON });
  });

  app.get('/api/saved', authMiddleware, (req, res) => {
    const type = str(req.query.type, 30), q = str(req.query.q, 120).toLowerCase();
    let rows = all('SELECT * FROM saved_items WHERE user_id = ? ORDER BY updated_at DESC', req.user.id);
    if (type && type !== 'all') rows = rows.filter((r) => r.type === type);
    if (q) rows = rows.filter((r) => `${r.title} ${r.content} ${r.tags_json}`.toLowerCase().includes(q));
    res.json({ items: rows.map((r) => ({ id: r.id, type: r.type, title: r.title, content: r.content, tags: safeParse(r.tags_json, []), source: r.source, createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  app.post('/api/saved', authMiddleware, (req, res) => {
    const type = ['argument', 'note', 'response', 'library', 'plan'].includes(req.body?.type) ? req.body.type : 'note';
    const title = str(req.body?.title, 120);
    const content = str(req.body?.content, 20000);
    if (!title) return res.status(400).json({ error: 'A title is required.' });
    if (!content) return res.status(400).json({ error: 'Content is required.' });
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.slice(0, 8).map((t) => str(t, 30)).filter(Boolean) : [];
    const id = crypto.randomUUID();
    const t = now();
    run('INSERT INTO saved_items(id, user_id, type, title, content, tags_json, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, type, title, content, JSON.stringify(tags), str(req.body?.source, 120), t, t);
    logActivity(req.user.id, 'argument_saved', `${type}: ${title}`);
    res.status(201).json({ item: { id, type, title, content, tags, source: str(req.body?.source, 120), createdAt: t, updatedAt: t } });
  });

  app.put('/api/saved/:id', authMiddleware, (req, res) => {
    const row = get('SELECT * FROM saved_items WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Saved item not found.' });
    const title = req.body?.title !== undefined ? str(req.body.title, 120) : row.title;
    const content = req.body?.content !== undefined ? str(req.body.content, 20000) : row.content;
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.slice(0, 8).map((t) => str(t, 30)).filter(Boolean) : safeParse(row.tags_json, []);
    if (!title || !content) return res.status(400).json({ error: 'Title and content are required.' });
    run('UPDATE saved_items SET title = ?, content = ?, tags_json = ?, updated_at = ? WHERE id = ?', title, content, JSON.stringify(tags), now(), row.id);
    res.json({ item: { id: row.id, type: row.type, title, content, tags, source: row.source, createdAt: row.created_at, updatedAt: now() } });
  });

  app.delete('/api/saved/:id', authMiddleware, (req, res) => {
    const row = get('SELECT id FROM saved_items WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Saved item not found.' });
    run('DELETE FROM saved_items WHERE id = ?', row.id);
    res.json({ ok: true });
  });

  app.get('/api/diagrams', authMiddleware, (req, res) => {
    const rows = all('SELECT id, title, lesson_id, elements_json, steps_json, view_json, created_at, updated_at FROM diagrams WHERE user_id = ? ORDER BY updated_at DESC', req.user.id);
    res.json({ diagrams: rows.map((r) => ({ id: r.id, title: r.title, lessonId: r.lesson_id, elementCount: safeParse(r.elements_json, []).length, stepCount: safeParse(r.steps_json, []).length, view: safeParse(r.view_json, {}), createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  app.get('/api/diagrams/:id', authMiddleware, (req, res) => {
    const r = get('SELECT * FROM diagrams WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!r) return res.status(404).json({ error: 'Diagram not found.' });
    res.json({ diagram: { id: r.id, title: r.title, lessonId: r.lesson_id, elements: safeParse(r.elements_json, []), steps: safeParse(r.steps_json, []), view: safeParse(r.view_json, {}), createdAt: r.created_at, updatedAt: r.updated_at } });
  });

  app.post('/api/diagrams', authMiddleware, (req, res) => {
    const title = str(req.body?.title, 120) || 'Untitled diagram';
    const elements = Array.isArray(req.body?.elements) ? req.body.elements.slice(0, 1200) : [];
    const steps = Array.isArray(req.body?.steps) ? req.body.steps.slice(-250) : [];
    const view = req.body?.view && typeof req.body.view === 'object' ? req.body.view : {};
    const payload = JSON.stringify(elements);
    if (payload.length > 2_500_000) return res.status(413).json({ error: 'Diagram is too large to save.' });
    const id = crypto.randomUUID(); const t = now();
    run('INSERT INTO diagrams(id, user_id, title, elements_json, steps_json, view_json, lesson_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, title, payload, JSON.stringify(steps), JSON.stringify(view), str(req.body?.lessonId, 80) || null, t, t);
    logActivity(req.user.id, 'diagram_saved', title);
    res.status(201).json({ diagram: { id, title, elements, steps, view, lessonId: str(req.body?.lessonId, 80) || null, createdAt: t, updatedAt: t } });
  });

  app.put('/api/diagrams/:id', authMiddleware, (req, res) => {
    const row = get('SELECT id FROM diagrams WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Diagram not found.' });
    const title = req.body?.title !== undefined ? (str(req.body.title, 120) || 'Untitled diagram') : get('SELECT title FROM diagrams WHERE id = ?', row.id).title;
    const elements = Array.isArray(req.body?.elements) ? req.body.elements.slice(0, 1200) : safeParse(get('SELECT elements_json FROM diagrams WHERE id = ?', row.id).elements_json, []);
    const steps = Array.isArray(req.body?.steps) ? req.body.steps.slice(-250) : safeParse(get('SELECT steps_json FROM diagrams WHERE id = ?', row.id).steps_json, []);
    const view = req.body?.view && typeof req.body.view === 'object' ? req.body.view : safeParse(get('SELECT view_json FROM diagrams WHERE id = ?', row.id).view_json, {});
    const payload = JSON.stringify(elements);
    if (payload.length > 2_500_000) return res.status(413).json({ error: 'Diagram is too large to save.' });
    run('UPDATE diagrams SET title = ?, elements_json = ?, steps_json = ?, view_json = ?, updated_at = ? WHERE id = ?', title, payload, JSON.stringify(steps), JSON.stringify(view), now(), row.id);
    res.json({ diagram: { id: row.id, title, elements, steps, view, updatedAt: now() } });
  });

  app.delete('/api/diagrams/:id', authMiddleware, (req, res) => {
    const row = get('SELECT id FROM diagrams WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Diagram not found.' });
    run('DELETE FROM diagrams WHERE id = ?', row.id);
    res.json({ ok: true });
  });

  app.get('/api/debates', authMiddleware, (req, res) => {
    const kind = str(req.query.kind, 30);
    let rows = all('SELECT * FROM debates WHERE user_id = ? ORDER BY created_at DESC LIMIT 80', req.user.id);
    if (kind && kind !== 'all') rows = rows.filter((r) => r.kind === kind);
    res.json({ debates: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, topic: r.topic, inputText: r.input_text, result: safeParse(r.result_json, {}), score: r.score, createdAt: r.created_at })) });
  });

  app.get('/api/debates/:id', authMiddleware, (req, res) => {
    const r = get('SELECT * FROM debates WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!r) return res.status(404).json({ error: 'Debate record not found.' });
    res.json({ debate: { id: r.id, kind: r.kind, title: r.title, topic: r.topic, inputText: r.input_text, result: safeParse(r.result_json, {}), score: r.score, createdAt: r.created_at } });
  });

  app.delete('/api/debates/:id', authMiddleware, (req, res) => {
    const r = get('SELECT id FROM debates WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!r) return res.status(404).json({ error: 'Debate record not found.' });
    run('DELETE FROM debates WHERE id = ?', r.id);
    res.json({ ok: true });
  });

  app.get('/api/achievements', authMiddleware, (req, res) => {
    res.json({ ...getAchievements(req.user.id), daily: getDailyChallenges(req.user.id) });
  });

  app.get('/api/challenges', authMiddleware, (req, res) => {
    res.json(getDailyChallenges(req.user.id));
  });

  app.get('/api/profile/overview', authMiddleware, (req, res) => {
    res.json({ user: publicUser(req.user), settings: publicSettings(req.settings), stats: computeUserStats(req.user.id), achievements: getAchievements(req.user.id) });
  });

  app.get('/api/export', authMiddleware, (req, res) => {
    const format = ['json', 'csv', 'md'].includes(req.query.format) ? req.query.format : 'json';
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `president-louie-${req.user.username_lower}-${stamp}`;
    const saved = all('SELECT * FROM saved_items WHERE user_id = ? ORDER BY created_at', req.user.id);
    const debates = all('SELECT * FROM debates WHERE user_id = ? ORDER BY created_at', req.user.id);
    const progress = all('SELECT p.*, l.title AS lesson_title, l.branch FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = ? ORDER BY l.order_index', req.user.id);
    if (format === 'csv') {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = ['Lesson,Branch,Status,Quiz Score,Teach Back Score,Application Score,Attempts,Started At,Mastered At'];
      for (const p of progress) lines.push([p.lesson_title, p.branch, p.status, p.quiz_score, p.teachback_score, p.application_score, p.attempts, p.started_at || '', p.mastered_at || ''].map(esc).join(','));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${base}-progress.csv"`);
      return res.send('\uFEFF' + lines.join('\r\n'));
    }
    if (format === 'md') {
      const ach = getAchievements(req.user.id);
      const out = [`# President Louie AI Export — ${req.user.display_name} (@${req.user.username})`, `Exported: ${new Date().toISOString()}`, '', '## Learning Progress', ''];
      for (const p of progress) out.push(`- **${p.lesson_title}** (${p.branch}) — ${p.status} · Quiz ${p.quiz_score} · Teach Back ${p.teachback_score} · Application ${p.application_score}`);
      out.push('', '## Saved Arguments & Notes', '');
      for (const s of saved) out.push(`### ${s.title} (${s.type})`, '', s.content, '');
      out.push('## Achievements', '');
      for (const a of ach.achievements) out.push(`- [${a.unlocked ? 'x' : ' '}] ${a.title} — ${a.current}/${a.goal}`);
      out.push('', '## Response Generator Outputs', '');
      for (const d of debates.filter((x) => x.kind === 'generation')) {
        const r = safeParse(d.result_json, {});
        out.push(`### ${r.title || d.title}`, '', `Input: ${d.input_text}`, '');
        for (const sec of r.sections || []) out.push(`**${sec.title}**`, '', sec.content, '');
      }
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.md"`);
      return res.send(out.join('\n'));
    }
    const diagrams = all('SELECT * FROM diagrams WHERE user_id = ? ORDER BY created_at', req.user.id).map((d) => ({ id: d.id, title: d.title, elements: safeParse(d.elements_json, []), steps: safeParse(d.steps_json, []), view: safeParse(d.view_json, {}), createdAt: d.created_at }));
    const payload = {
      exportedAt: now(), application: 'President Louie AI', user: publicUser(req.user), settings: publicSettings(req.settings), stats: computeUserStats(req.user.id),
      progress: progress.map((p) => ({ lessonId: p.lesson_id, title: p.lesson_title, branch: p.branch, status: p.status, quizScore: p.quiz_score, teachbackScore: p.teachback_score, applicationScore: p.application_score, attempts: p.attempts, startedAt: p.started_at, masteredAt: p.mastered_at })),
      savedItems: saved.map((s) => ({ type: s.type, title: s.title, content: s.content, tags: safeParse(s.tags_json, []), createdAt: s.created_at })),
      debates: debates.map((d) => ({ kind: d.kind, title: d.title, topic: d.topic, inputText: d.input_text, result: safeParse(d.result_json, {}), score: d.score, createdAt: d.created_at })),
      diagrams, achievements: getAchievements(req.user.id).achievements, conversations: all('SELECT id, context, title, created_at FROM conversations WHERE user_id = ?', req.user.id).map((c) => ({ ...c, messages: all('SELECT role, content, engine, created_at FROM messages WHERE conversation_id = ? ORDER BY id', c.id) })),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });
}
