// Live website features: who is online (presence heartbeats) and owner announcements.
import crypto from 'node:crypto';
import { all, get, run, now, logActivity } from './db.js';

export const PRESENCE_ONLINE_MS = 120 * 1000;
const PRESENCE_WRITE_GAP_MS = 30 * 1000;
const DEVICES = ['web', 'mobile', 'desktop'];
const ANNOUNCEMENT_LEVELS = ['info', 'warning', 'urgent'];

export function touchPresence(userId, { path = '/', device = 'web' } = {}) {
  const cleanPath = String(path || '/').slice(0, 180);
  const cleanDevice = DEVICES.includes(String(device)) ? String(device) : 'web';
  const stamp = now();
  const existing = get('SELECT last_seen FROM presence WHERE user_id = ?', userId);
  if (!existing) {
    run('INSERT INTO presence(user_id, last_seen, path, device) VALUES (?, ?, ?, ?)', userId, stamp, cleanPath, cleanDevice);
    return;
  }
  const age = Date.now() - Date.parse(existing.last_seen);
  // Heartbeats arrive often. Only write when the row is old enough, so one user does not create many database saves.
  if (!(age >= 0 && age < PRESENCE_WRITE_GAP_MS)) {
    run('UPDATE presence SET last_seen = ?, path = ?, device = ? WHERE user_id = ?', stamp, cleanPath, cleanDevice, userId);
  }
}

export function clearPresence(userId) {
  run('DELETE FROM presence WHERE user_id = ?', userId);
}

export function listPresence() {
  const cutoff = new Date(Date.now() - PRESENCE_ONLINE_MS).toISOString();
  const rows = all(`
    SELECT p.user_id, p.last_seen, p.path, p.device,
           u.username, u.display_name, u.role,
           COALESCE(s.mode, 'student') AS mode, COALESCE(s.difficulty, 'beginner') AS difficulty
    FROM presence p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN user_settings s ON s.user_id = p.user_id
    ORDER BY p.last_seen DESC
    LIMIT 120
  `);
  return rows.map((r) => ({
    userId: r.user_id,
    username: r.username,
    displayName: r.display_name,
    role: r.role,
    mode: r.mode,
    difficulty: r.difficulty,
    path: r.path || '/',
    device: r.device || 'web',
    lastSeen: r.last_seen,
    online: r.last_seen >= cutoff,
  }));
}

export function countOnlinePresence() {
  const cutoff = new Date(Date.now() - PRESENCE_ONLINE_MS).toISOString();
  return get('SELECT COUNT(*) AS n FROM presence WHERE last_seen >= ?', cutoff)?.n || 0;
}

export function activeAnnouncements() {
  return all("SELECT id, message, level, created_at AS createdAt, updated_at AS updatedAt FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 5")
    .map((r) => ({ id: r.id, message: r.message, level: r.level, createdAt: r.createdAt, updatedAt: r.updatedAt }));
}

export function listAnnouncements() {
  return all(`
    SELECT a.id, a.message, a.level, a.active, a.created_at AS createdAt, a.updated_at AS updatedAt, u.username AS createdBy
    FROM announcements a LEFT JOIN users u ON u.id = a.created_by
    ORDER BY a.created_at DESC LIMIT 60
  `).map((r) => ({ id: r.id, message: r.message, level: r.level, active: Boolean(r.active), createdAt: r.createdAt, updatedAt: r.updatedAt, createdBy: r.createdBy || null }));
}

export function createAnnouncement({ message, level, userId }) {
  const clean = String(message || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 2) { const err = new Error('Write an announcement first (at least 2 characters).'); err.status = 400; throw err; }
  if (clean.length > 500) { const err = new Error('Announcement must be 500 characters or fewer.'); err.status = 400; throw err; }
  const cleanLevel = ANNOUNCEMENT_LEVELS.includes(String(level)) ? String(level) : 'info';
  const id = crypto.randomUUID();
  const stamp = now();
  run('INSERT INTO announcements(id, message, level, active, created_by, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)', id, clean, cleanLevel, userId || null, stamp, stamp);
  logActivity(userId || null, 'announcement_sent', clean.slice(0, 120));
  return listAnnouncements().find((a) => a.id === id) || { id, message: clean, level: cleanLevel, active: true, createdAt: stamp, updatedAt: stamp };
}

export function setAnnouncementActive(id, active, userId) {
  const row = get('SELECT * FROM announcements WHERE id = ?', id);
  if (!row) { const err = new Error('Announcement not found.'); err.status = 404; throw err; }
  run('UPDATE announcements SET active = ?, updated_at = ? WHERE id = ?', active ? 1 : 0, now(), id);
  logActivity(userId || null, active ? 'announcement_activated' : 'announcement_hidden', String(row.message).slice(0, 120));
  return listAnnouncements().find((a) => a.id === id);
}

export function deleteAnnouncement(id, userId) {
  const row = get('SELECT * FROM announcements WHERE id = ?', id);
  if (!row) { const err = new Error('Announcement not found.'); err.status = 404; throw err; }
  run('DELETE FROM announcements WHERE id = ?', id);
  logActivity(userId || null, 'announcement_deleted', String(row.message).slice(0, 120));
}
