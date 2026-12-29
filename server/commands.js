import { all, get, run, now, logActivity } from './db.js';
import { createLesson, setStartingLesson, unlockAllForUser, resetUserProgress } from './owner-utils.js';
import { validateLessonContent } from './owner-utils.js';
import { checkProvider, aiEnabled, getPublicAIConfig } from './ai.js';
import { publicSettings } from './auth.js';

export const COMMAND_HELP = [
  ['/owner', 'Switch to Owner mode and open the Owner Panel.'],
  ['/startlesson [lesson]', 'Set any lesson as your starting point and unlock it. Accepts an ID or title text.'],
  ['/unlockall', 'Unlock every published lesson for your account.'],
  ['/resetprogress', 'Reset your personal learning progress (asks for confirmation).'],
  ['/addlesson [name]', 'Create a new draft lesson and branch entry.'],
  ['/publish', 'Publish all draft lessons to the Teach Map.'],
  ['/preview [lesson]', 'Open any lesson, including drafts, as a preview.'],
  ['/setdifficulty [beginner|intermediate|advanced]', 'Set your learning difficulty.'],
  ['/whitetest', 'Run whiteboard diagnostics on every published lesson.'],
  ['/aiconfig', 'Open Owner Mode at AI configuration.'],
  ['/users', 'Open Owner Mode user management.'],
  ['/system', 'Switch to Developer Mode and open System Diagnostics.'],
];

function findLesson(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  const rows = all("SELECT * FROM lessons WHERE status != 'archived' ORDER BY order_index");
  return rows.find((l) => l.id.toLowerCase() === q) || rows.find((l) => l.title.toLowerCase() === q) || rows.find((l) => l.id.toLowerCase().includes(q)) || rows.find((l) => l.title.toLowerCase().includes(q)) || null;
}

async function setMode(req, mode) {
  run('UPDATE user_settings SET mode = ?, updated_at = ? WHERE user_id = ?', mode, now(), req.user.id);
  logActivity(req.user.id, 'mode_switch', `Switched to ${mode} mode via command`);
  req.settings = get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id);
}

export async function executeCommand(req, raw, confirmed = false) {
  const input = String(raw || '').trim();
  if (!input.startsWith('/')) return { ok: false, message: 'Commands start with "/". Type /help to see the command list.' };
  const space = input.indexOf(' ');
  const cmd = (space === -1 ? input : input.slice(0, space)).toLowerCase();
  const arg = space === -1 ? '' : input.slice(space + 1).trim();
  let out;
  const finish = (result) => {
    try { run('INSERT INTO command_log(user_id, command, result, created_at) VALUES (?, ?, ?, ?)', req.user.id, input.slice(0, 200), String(result.message || '').slice(0, 400), now()); } catch { /* ignore */ }
    return { ok: true, ...result };
  };
  const lessonList = () => all("SELECT id, title FROM lessons WHERE status != 'archived' ORDER BY order_index").slice(0, 6).map((l) => `${l.title} (${l.id})`).join(', ');

  switch (cmd) {
    case '/help':
      return finish({ message: 'Owner commands: ' + COMMAND_HELP.map(([c]) => c).join(' · '), action: null });
    case '/owner': {
      await setMode(req, 'owner');
      return finish({ message: 'Owner mode active. Welcome back, President Louie.', action: { type: 'navigate', to: '/owner' }, settings: publicSettings(req.settings) });
    }
    case '/startlesson': {
      if (!arg) return finish({ message: `Usage: /startlesson [lesson]. Try: ${lessonList()}`, action: null, error: true });
      const lesson = findLesson(arg);
      if (!lesson) return finish({ message: `Lesson "${arg}" was not found. Try: ${lessonList()}`, action: null, error: true });
      if (lesson.status === 'archived') return finish({ message: 'That lesson is archived. Publish or restore it first.', action: null, error: true });
      setStartingLesson(req.user.id, lesson.id, req.user.id);
      return finish({ message: `Starting point set to "${lesson.title}". It is unlocked and ready in Student Mode.`, action: { type: 'navigate', to: `/learn/${lesson.id}` }, lessonId: lesson.id });
    }
    case '/unlockall': {
      const r = unlockAllForUser(req.user.id, req.user.id);
      logActivity(req.user.id, 'unlock_all', `${r.granted} lessons unlocked`);
      return finish({ message: `Unlocked ${r.granted} published lessons for your account. Progress was not changed.`, action: { type: 'refresh' } });
    }
    case '/resetprogress': {
      if (!confirmed) {
        return finish({ message: 'This will erase your personal lesson progress and unlocks. Your saved arguments, diagrams, and debates stay. Run the command again and confirm, or press Confirm.', requiresConfirmation: true, action: null });
      }
      resetUserProgress(req.user.id, req.user.id);
      return finish({ message: 'Personal learning progress reset. You are back at absolute zero.', action: { type: 'refresh' } });
    }
    case '/addlesson': {
      if (!arg) return finish({ message: 'Usage: /addlesson [lesson name]', action: null, error: true });
      try {
        const row = createLesson({ title: arg, branch: 'Custom', description: `${arg} — a custom lesson created by the owner. Edit its steps, quiz, and Teach Back prompt in Owner Mode.`, createdBy: req.user.id, publish: false });
        logActivity(req.user.id, 'lesson_created', row.title);
        return finish({ message: `Draft lesson "${row.title}" created (${row.id}) in branch Custom. Edit it in Owner Mode → Curriculum, then run /publish.`, action: { type: 'navigate', to: `/owner?tab=curriculum&lesson=${row.id}` }, lessonId: row.id });
      } catch (err) { return finish({ message: `Could not add lesson: ${err.message}`, action: null, error: true }); }
    }
    case '/publish': {
      const drafts = all("SELECT id, title FROM lessons WHERE status = 'draft'");
      if (!drafts.length) return finish({ message: 'No draft lessons are waiting to be published.', action: { type: 'refresh' } });
      for (const l of drafts) run("UPDATE lessons SET status = 'published', version = version + 1, updated_at = ? WHERE id = ?", now(), l.id);
      logActivity(req.user.id, 'lessons_published', drafts.map((d) => d.title).join(', ').slice(0, 300));
      return finish({ message: `Published ${drafts.length} lesson${drafts.length > 1 ? 's' : ''}: ${drafts.map((d) => d.title).join(', ')}. Student progress was preserved.`, action: { type: 'refresh' }, published: drafts.length });
    }
    case '/preview': {
      if (!arg) return finish({ message: `Usage: /preview [lesson]. Try: ${lessonList()}`, action: null, error: true });
      const lesson = findLesson(arg);
      if (!lesson) return finish({ message: `Lesson "${arg}" was not found. Try: ${lessonList()}`, action: null, error: true });
      return finish({ message: `Opening preview of "${lesson.title}"${lesson.status === 'draft' ? ' (draft)' : ''}. Locked prerequisites are bypassed for your owner preview.`, action: { type: 'navigate', to: `/learn/${lesson.id}?preview=1` } });
    }
    case '/setdifficulty': {
      const level = arg.toLowerCase();
      if (!['beginner', 'intermediate', 'advanced'].includes(level)) return finish({ message: 'Usage: /setdifficulty [beginner|intermediate|advanced]', action: null, error: true });
      run('UPDATE user_settings SET difficulty = ?, updated_at = ? WHERE user_id = ?', level, now(), req.user.id);
      req.settings = get('SELECT * FROM user_settings WHERE user_id = ?', req.user.id);
      return finish({ message: `Difficulty set to ${level}.`, action: { type: 'refresh' } });
    }
    case '/whitetest': {
      const rows = all("SELECT id, title, content_json FROM lessons WHERE status = 'published'");
      const errors = [];
      let stepCount = 0, opCount = 0;
      for (const r of rows) {
        try {
          const c = JSON.parse(r.content_json);
          const problem = validateLessonContent(c);
          if (problem) errors.push(`${r.title}: ${problem}`);
          for (const s of c.steps || []) { stepCount++; for (const op of s.ops || []) { opCount++; if (!op.el?.id || !op.el?.type) errors.push(`${r.title} / ${s.title}: malformed op`); } }
        } catch (e) { errors.push(`${r.title}: invalid JSON (${e.message})`); }
      }
      return finish({ message: errors.length ? `Whiteboard test FAILED with ${errors.length} issue(s): ${errors.slice(0, 3).join(' | ')}` : `Whiteboard test PASSED: ${rows.length} lessons, ${stepCount} synchronized steps, ${opCount} drawing operations validated. Opening the live whiteboard self-test now.`, action: errors.length ? null : { type: 'navigate', to: '/whiteboard?test=1' }, error: errors.length > 0, diagnostics: { lessons: rows.length, steps: stepCount, ops: opCount, errors } });
    }
    case '/aiconfig': {
      await setMode(req, 'owner');
      const health = await checkProvider();
      const pub = getPublicAIConfig();
      return finish({ message: `AI configuration open. Provider: ${pub.provider}, model: ${pub.model}. Status: ${health.ok ? 'online' : `offline (${health.error || 'not ready'})`}.`, action: { type: 'navigate', to: '/owner?tab=ai' }, settings: publicSettings(req.settings) });
    }
    case '/users': {
      await setMode(req, 'owner');
      const count = get('SELECT COUNT(*) AS n FROM users')?.n || 0;
      return finish({ message: `User management open. ${count} account${count === 1 ? '' : 's'} registered.`, action: { type: 'navigate', to: '/owner?tab=users' }, settings: publicSettings(req.settings) });
    }
    case '/system': {
      await setMode(req, 'developer');
      return finish({ message: 'Developer Mode active. Loading system diagnostics.', action: { type: 'navigate', to: '/developer' }, settings: publicSettings(req.settings) });
    }
    default:
      return finish({ message: `Unknown command "${cmd}". Type /help for the owner command list.`, action: null, error: true });
  }
}

export function getCommandHistory(userId, limit = 30) {
  return all('SELECT command, result, created_at FROM command_log WHERE user_id = ? ORDER BY id DESC LIMIT ?', userId, limit).map((r) => ({ command: r.command, result: r.result, createdAt: r.created_at }));
}
