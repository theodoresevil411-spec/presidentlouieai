import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { APP_SECRET, COOKIE_NAME, IS_PROD, IS_DESKTOP_SERVER } from './config.js';
import { get, all, run, tx, now, logActivity } from './db.js';
import { ensureSettings } from './seed.js';

const attempts = new Map();
const WINDOW_MS = 10 * 60 * 1000;

export function normalizeRecovery(code) {
  return String(code || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export function generateRecoveryCode() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `LOUIE-${part()}-${part()}`;
}

export function passwordProblem(password) {
  const p = String(password || '');
  if (p.length < 8) return 'Password must be at least 8 characters long.';
  if (p.length > 128) return 'Password is too long.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Password must include at least one letter and one number.';
  return null;
}

export function usernameProblem(username) {
  const u = String(username || '').trim();
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(u)) return 'Username must be 3–20 characters and use only letters, numbers, dots, dashes, or underscores.';
  const owner = get("SELECT username_lower FROM users WHERE role = 'owner' ORDER BY id LIMIT 1");
  if (owner && u.toLowerCase() === String(owner.username_lower).toLowerCase()) return 'That username is reserved for the application owner.';
  return null;
}

function rateLimit(req, res, action, keyExtra = '', limit = 10) {
  const key = `${action}:${req.ip}:${keyExtra}`;
  const nowMs = Date.now();
  const entry = attempts.get(key);
  if (!entry || nowMs - entry.start > WINDOW_MS) {
    attempts.set(key, { start: nowMs, count: 1 });
    return true;
  }
  entry.count++;
  if (entry.count > limit) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    return false;
  }
  return true;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    // HTTPS-only cookie on a hosted production site behind a proxy. Set COOKIE_SECURE=0 to turn it off.
    secure: process.env.COOKIE_SECURE === '1' || (IS_PROD && !IS_DESKTOP_SERVER && process.env.COOKIE_SECURE !== '0'),
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export function publicUser(row) {
  if (!row) return null;
  return { id: row.id, username: row.username, displayName: row.display_name, role: row.role, active: Boolean(row.active), createdAt: row.created_at, lastLogin: row.last_login, isOwner: row.role === 'owner' };
}

export function publicSettings(row) {
  if (!row) return { mode: 'student', difficulty: 'beginner', skillLevel: 'beginner', skillChosen: false, rankTier: null, rankScore: null, rankAt: null, voiceEnabled: true, speechRate: 0.82, voicePitch: 0.84, theme: 'dark', startLessonId: null };
  return { mode: row.mode, difficulty: row.difficulty, skillLevel: row.skill_level || 'beginner', skillChosen: Boolean(row.skill_chosen), rankTier: row.rank_tier || null, rankScore: row.rank_score ?? null, rankAt: row.rank_at || null, voiceEnabled: Boolean(row.voice_enabled), speechRate: row.speech_rate, voicePitch: row.voice_pitch, theme: row.theme, startLessonId: row.start_lesson_id || null };
}

export function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: 1, sv: Number(user.session_version || 0) }, APP_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE_NAME, token, cookieOptions());
}

export function clearSession(res) {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
}

export function authMiddleware(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME] || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const payload = jwt.verify(token, APP_SECRET);
    const user = get('SELECT * FROM users WHERE id = ?', payload.sub);
    if (!user) return res.status(401).json({ error: 'Session is no longer valid.' });
    if (!user.active) return res.status(403).json({ error: 'This account has been disabled.' });
    if (Number(payload.sv || 0) !== Number(user.session_version || 0)) return res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
    req.user = user;
    ensureSettings(user.id);
    req.settings = get('SELECT * FROM user_settings WHERE user_id = ?', user.id);
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

export function requireOwner(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  if (req.user.role !== 'owner' || !req.user.active) {
    return res.status(403).json({ error: 'Owner authorization required. This action is restricted to the application owner.' });
  }
  next();
}

export function requireMode(minMode) {
  return (req, res, next) => {
    if (minMode === 'student') return next();
    requireOwner(req, res, () => {
      const mode = req.settings?.mode || 'student';
      if (mode !== minMode) return res.status(403).json({ error: `Switch to ${minMode === 'developer' ? 'Developer' : 'Owner'} mode to use this area.` });
      next();
    });
  };
}

export function registerAuthRoutes(app) {
  app.post('/api/auth/register', (req, res) => {
    try {
      if (!rateLimit(req, res, 'register', '', 15)) return;
      const { username, password, displayName } = req.body || {};
      const problem = usernameProblem(username) || passwordProblem(password);
      if (problem) return res.status(400).json({ error: problem });
      const clean = String(username).trim();
      const lower = clean.toLowerCase();
      if (get('SELECT id FROM users WHERE username_lower = ?', lower)) return res.status(409).json({ error: 'That username is already taken. Usernames are unique and case-insensitive.' });
      if (!rateLimit(req, res, 'register-ip', '', 40)) return;
      const recoveryCode = generateRecoveryCode();
      const result = run(
        'INSERT INTO users(username, username_lower, display_name, password_hash, recovery_hash, role, active, created_at, last_login) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
        clean, lower, String(displayName || clean).trim().slice(0, 40) || clean, bcrypt.hashSync(String(password), 12),
        bcrypt.hashSync(normalizeRecovery(recoveryCode), 10), 'student', now(), now()
      );
      const userId = Number(result.lastInsertRowid);
      ensureSettings(userId);
      const user = get('SELECT * FROM users WHERE id = ?', userId);
      issueSession(res, user);
      logActivity(userId, 'account_created', 'New student account');
      res.status(201).json({ user: publicUser(user), recoveryCode, notice: 'Save this recovery code. It is shown only once.' });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'That username is already taken. Usernames are unique and case-insensitive.' });
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not create account.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { username, password } = req.body || {};
      const lower = String(username || '').trim().toLowerCase();
      if (!lower || !password) return res.status(400).json({ error: 'Username and password are required.' });
      if (!rateLimit(req, res, 'login', lower, 8)) return;
      const user = get('SELECT * FROM users WHERE username_lower = ?', lower);
      const ok = user && bcrypt.compareSync(String(password), user.password_hash);
      if (!ok) return res.status(401).json({ error: 'Incorrect username or password.' });
      if (!user.active) return res.status(403).json({ error: 'This account is disabled. Contact the owner.' });
      run('UPDATE users SET last_login = ? WHERE id = ?', now(), user.id);
      ensureSettings(user.id);
      issueSession(res, user);
      logActivity(user.id, 'login', req.headers['user-agent']?.includes('Electron') ? 'Desktop app' : 'Web app');
      const fresh = get('SELECT * FROM users WHERE id = ?', user.id);
      res.json({ user: publicUser(fresh) });
    } catch (err) {
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not sign in.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSession(res);
    res.json({ ok: true });
  });

  app.post('/api/auth/recover', (req, res) => {
    try {
      const { username, recoveryCode, newPassword } = req.body || {};
      const lower = String(username || '').trim().toLowerCase();
      if (!lower || !recoveryCode || !newPassword) return res.status(400).json({ error: 'Username, recovery code, and new password are required.' });
      if (!rateLimit(req, res, 'recover', lower, 6)) return;
      const problem = passwordProblem(newPassword);
      if (problem) return res.status(400).json({ error: problem });
      const user = get('SELECT * FROM users WHERE username_lower = ?', lower);
      const ok = user && bcrypt.compareSync(normalizeRecovery(recoveryCode), user.recovery_hash);
      if (!ok) return res.status(401).json({ error: 'Username or recovery code is incorrect.' });
      const newCode = generateRecoveryCode();
      run('UPDATE users SET password_hash = ?, recovery_hash = ?, session_version = session_version + 1 WHERE id = ?', bcrypt.hashSync(String(newPassword), 12), bcrypt.hashSync(normalizeRecovery(newCode), 10), user.id);
      logActivity(user.id, 'password_recovered', 'Account recovered with recovery code');
      res.json({ ok: true, recoveryCode: newCode, notice: 'Password changed. Save your new recovery code; the old one no longer works. Other devices have been signed out.' });
    } catch (err) {
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not recover account.' });
    }
  });

  app.get('/api/auth/me', authMiddleware, (req, res) => {
    res.json({ user: publicUser(req.user), settings: publicSettings(req.settings) });
  });

  app.post('/api/auth/change-password', authMiddleware, (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      if (!bcrypt.compareSync(String(currentPassword || ''), req.user.password_hash)) return res.status(401).json({ error: 'Current password is incorrect.' });
      const problem = passwordProblem(newPassword);
      if (problem) return res.status(400).json({ error: problem });
      run('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?', bcrypt.hashSync(String(newPassword), 12), req.user.id);
      const updated = get('SELECT * FROM users WHERE id = ?', req.user.id);
      issueSession(res, updated);
      logActivity(req.user.id, 'password_changed', 'Password changed from profile');
      res.json({ ok: true, notice: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not change password.' });
    }
  });

  app.post('/api/auth/recovery-code', authMiddleware, (req, res) => {
    try {
      const { password } = req.body || {};
      if (!bcrypt.compareSync(String(password || ''), req.user.password_hash)) return res.status(401).json({ error: 'Password is incorrect.' });
      const code = generateRecoveryCode();
      run('UPDATE users SET recovery_hash = ? WHERE id = ?', bcrypt.hashSync(normalizeRecovery(code), 10), req.user.id);
      res.json({ recoveryCode: code });
    } catch (err) {
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not generate a recovery code.' });
    }
  });

  // A student can erase their own account and all stored data. The owner account stays.
  app.delete('/api/auth/account', authMiddleware, (req, res) => {
    try {
      if (!rateLimit(req, res, 'delete-account', String(req.user.id), 6)) return;
      if (req.user.role === 'owner') return res.status(403).json({ error: 'The owner account cannot be deleted here.' });
      const password = String(req.body?.password || '');
      if (!password || !bcrypt.compareSync(password, req.user.password_hash)) return res.status(401).json({ error: 'Password is incorrect.' });
      const uid = req.user.id;
      tx(() => {
        for (const conv of all('SELECT id FROM conversations WHERE user_id = ?', uid)) {
          run('DELETE FROM messages WHERE conversation_id = ?', conv.id);
        }
        for (const table of ['conversations', 'user_settings', 'progress', 'unlocks', 'saved_items', 'diagrams', 'debates', 'practice_sessions', 'achievements', 'presence', 'activity_log', 'ai_usage', 'command_log']) {
          run(`DELETE FROM ${table} WHERE user_id = ?`, uid);
        }
        run('UPDATE lessons SET created_by = NULL WHERE created_by = ?', uid);
        run('UPDATE announcements SET created_by = NULL WHERE created_by = ?', uid);
        run('UPDATE unlocks SET granted_by = NULL WHERE granted_by = ?', uid);
        run('DELETE FROM users WHERE id = ?', uid);
      });
      clearSession(res);
      res.json({ ok: true, notice: 'Your account and stored data were deleted.' });
    } catch (err) {
      req.logError?.('auth', err);
      res.status(500).json({ error: 'Could not delete the account.' });
    }
  });

  app.patch('/api/profile', authMiddleware, (req, res) => {
    const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
    if (displayName.length < 2) return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    run('UPDATE users SET display_name = ? WHERE id = ?', displayName, req.user.id);
    res.json({ user: publicUser(get('SELECT * FROM users WHERE id = ?', req.user.id)) });
  });
}
