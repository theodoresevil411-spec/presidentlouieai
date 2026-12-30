import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DB_PATH, BACKUP_DIR, IS_SERVERLESS, IS_CLOUDFLARE } from './config.js';

// Load node:sqlite without a static import so the Netlify function bundler keeps it
// as the Node.js built-in module. On Cloudflare the database is an in-memory sql.js
// handle supplied by the Pages Function (see openDatabaseHandle below).
let DatabaseSync = null;
if (!IS_CLOUDFLARE) {
  const nodeRequire = createRequire(path.join(process.cwd(), 'package.json'));
  const sqliteSpecifier = ['node', 'sqlite'].join(':');
  ({ DatabaseSync } = nodeRequire(sqliteSpecifier));
}

// On a normal server the database opens once at startup.
// On serverless hosting (Netlify) the function opens a fresh copy for each request
// from the saved database file, then saves it back when something changed.
let db = null;
let dirty = false;
let activeDbPath = DB_PATH;

// Backup files made during one serverless request, uploaded after the request succeeds.
let pendingBackupUploads = [];
let pendingBackupDeletes = [];
let pendingBackupBlobs = [];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  recovery_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login TEXT,
  session_version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'student',
  difficulty TEXT NOT NULL DEFAULT 'beginner',
  skill_level TEXT NOT NULL DEFAULT 'beginner',
  skill_chosen INTEGER NOT NULL DEFAULT 0,
  rank_tier TEXT,
  rank_score INTEGER,
  rank_at TEXT,
  voice_enabled INTEGER NOT NULL DEFAULT 1,
  speech_rate REAL NOT NULL DEFAULT 0.82,
  voice_pitch REAL NOT NULL DEFAULT 0.84,
  theme TEXT NOT NULL DEFAULT 'dark',
  start_lesson_id TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT 'Foundations',
  branch_color TEXT NOT NULL DEFAULT '#e63946',
  difficulty TEXT NOT NULL DEFAULT 'beginner',
  description TEXT NOT NULL DEFAULT '',
  order_index INTEGER NOT NULL DEFAULT 100,
  x REAL NOT NULL DEFAULT 40,
  y REAL NOT NULL DEFAULT 40,
  status TEXT NOT NULL DEFAULT 'published',
  version INTEGER NOT NULL DEFAULT 1,
  content_json TEXT NOT NULL,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS prerequisites (
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  prereq_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  PRIMARY KEY (lesson_id, prereq_id)
);
CREATE TABLE IF NOT EXISTS progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'not_started',
  quiz_score INTEGER NOT NULL DEFAULT 0,
  teachback_score INTEGER NOT NULL DEFAULT 0,
  application_score INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  mastered_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS unlocks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  granted_by INTEGER,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS saved_items (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'note',
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS diagrams (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  elements_json TEXT NOT NULL DEFAULT '[]',
  steps_json TEXT NOT NULL DEFAULT '[]',
  view_json TEXT NOT NULL DEFAULT '{}',
  lesson_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS debates (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  input_text TEXT NOT NULL DEFAULT '',
  result_json TEXT NOT NULL DEFAULT '{}',
  score INTEGER,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS practice_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent TEXT NOT NULL,
  topic TEXT NOT NULL,
  side TEXT NOT NULL DEFAULT 'For',
  difficulty TEXT NOT NULL DEFAULT 'beginner',
  rounds_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  score_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  context TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Conversation',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  engine TEXT NOT NULL DEFAULT 'local',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS achievements (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL DEFAULT 'error',
  source TEXT NOT NULL DEFAULT 'server',
  message TEXT NOT NULL,
  stack TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  task TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  prompt_chars INTEGER NOT NULL DEFAULT 0,
  output_chars INTEGER NOT NULL DEFAULT 0,
  success INTEGER NOT NULL DEFAULT 1,
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS command_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  command TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS backups (
  filename TEXT PRIMARY KEY,
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  modified_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS presence (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_seen TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  device TEXT NOT NULL DEFAULT 'web'
);
CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  message TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info',
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_progress_user ON progress(user_id);
CREATE INDEX IF NOT EXISTS idx_presence_seen ON presence(last_seen);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_debates_user ON debates(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_items(user_id, type);
`;

// Slower narration default: move existing settings that still use the old 0.95 default.
const SPEECH_RATE_MIGRATION = 'UPDATE user_settings SET speech_rate = 0.82 WHERE ABS(speech_rate - 0.95) < 0.0001;';

function ensureColumn(handle, table, column, definition) {
  const cols = handle.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) handle.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function applySchema(handle) {
  handle.exec(SCHEMA_SQL);
  handle.exec(SPEECH_RATE_MIGRATION);
  // Skill level chosen at login and the main-track unlocks it grants.
  ensureColumn(handle, 'user_settings', 'skill_level', "TEXT NOT NULL DEFAULT 'beginner'");
  ensureColumn(handle, 'user_settings', 'skill_chosen', 'INTEGER NOT NULL DEFAULT 0');
  // Latest Skill Quiz rank (T5 lowest to T0 highest) and its percent score.
  ensureColumn(handle, 'user_settings', 'rank_tier', 'TEXT');
  ensureColumn(handle, 'user_settings', 'rank_score', 'INTEGER');
  ensureColumn(handle, 'user_settings', 'rank_at', 'TEXT');
  // Bumped when the password changes so older session tokens stop working.
  ensureColumn(handle, 'users', 'session_version', 'INTEGER NOT NULL DEFAULT 0');
}

export function openDatabase(filePath, { initialize = false } = {}) {
  closeDatabase();
  db = new DatabaseSync(filePath);
  activeDbPath = filePath;
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (initialize) applySchema(db);
  dirty = false;
  pendingBackupUploads = [];
  pendingBackupDeletes = [];
  pendingBackupBlobs = [];
  return db;
}

// Cloudflare Pages Function entry point: the caller builds a sql.js handle from the
// saved database bytes and hands it over for the request.
export function openDatabaseHandle(handle, { initialize = false } = {}) {
  closeDatabase();
  db = handle;
  activeDbPath = '';
  if (initialize) applySchema(db);
  dirty = false;
  pendingBackupUploads = [];
  pendingBackupDeletes = [];
  pendingBackupBlobs = [];
  return db;
}

export function exportDatabaseBytes() {
  return db?.export ? db.export() : null;
}

export function markClean() {
  dirty = false;
}

export function closeDatabase() {
  if (!db) return;
  if (!db.isSqlJs) { try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch { /* ignore */ } }
  try { db.close(); } catch { /* ignore */ }
  db = null;
}

export function isDirty() {
  return dirty;
}

export function takePendingBackups() {
  const uploads = pendingBackupUploads;
  const deletes = pendingBackupDeletes;
  const blobs = pendingBackupBlobs;
  pendingBackupUploads = [];
  pendingBackupDeletes = [];
  pendingBackupBlobs = [];
  return { uploads, deletes, blobs };
}

if (!IS_SERVERLESS) openDatabase(DB_PATH, { initialize: true });

export const now = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

export function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}
export function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}
export function run(sql, ...params) {
  const out = db.prepare(sql).run(...params);
  // Only real changes make the serverless copy worth saving.
  if (Number(out?.changes || 0) > 0) dirty = true;
  return out;
}
export function tx(fn) {
  const wasDirty = dirty;
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    dirty = wasDirty;
    throw err;
  }
}

export function getSetting(key, fallback = null) {
  const row = get('SELECT value FROM app_settings WHERE key = ?', key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}
export function setSetting(key, value) {
  run(
    'INSERT INTO app_settings(key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    key, JSON.stringify(value), now()
  );
  return value;
}

export function logActivity(userId, type, detail = '') {
  try {
    run('INSERT INTO activity_log(user_id, type, detail, created_at) VALUES (?, ?, ?, ?)', userId, type, String(detail).slice(0, 500), now());
  } catch (err) { console.error('activity log failed', err.message); }
}

export function logError(level, source, message, stack = '') {
  try {
    run('INSERT INTO error_logs(level, source, message, stack, created_at) VALUES (?, ?, ?, ?, ?)',
      level, source, String(message).slice(0, 2000), String(stack || '').slice(0, 6000), now());
  } catch (err) { console.error('error log failed', err.message); }
}

export function listBackups() {
  if (IS_SERVERLESS) {
    try {
      return all('SELECT filename, size, modified_at AS modifiedAt FROM backups ORDER BY created_at DESC')
        .map((r) => ({ filename: r.filename, size: r.size, modifiedAt: r.modifiedAt }));
    } catch { return []; }
  }
  try {
    return fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).map((f) => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { filename: f, size: st.size, modifiedAt: st.mtime.toISOString() };
    }).sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  } catch { return []; }
}

export function backupDatabase(label = 'manual') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = String(label).replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'manual';
  const filename = `louie-${safeLabel}-${stamp}.db`;
  const createdAt = now();
  if (IS_CLOUDFLARE) {
    // No disk on Cloudflare: keep the snapshot bytes in memory for the Pages Function to
    // store in D1 after the request succeeds, and record it in the backups table.
    const bytes = db.export();
    const size = bytes.byteLength;
    run('INSERT OR REPLACE INTO backups(filename, size, created_at, modified_at) VALUES (?, ?, ?, ?)', filename, size, createdAt, createdAt);
    pendingBackupBlobs.push({ filename, bytes });
    return { filename, size, createdAt };
  }
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, filename);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const size = fs.statSync(file).size;
  if (IS_SERVERLESS) {
    // Serverless files do not persist, so keep the backup record in the database
    // and upload the file to Netlify Blobs after the request succeeds.
    run('INSERT OR REPLACE INTO backups(filename, size, created_at, modified_at) VALUES (?, ?, ?, ?)', filename, size, createdAt, createdAt);
    pendingBackupUploads.push(filename);
  }
  return { filename, size, createdAt };
}

export function pruneBackups(keep = 8) {
  if (IS_SERVERLESS) {
    try {
      const old = all('SELECT filename FROM backups ORDER BY created_at DESC').slice(keep);
      for (const row of old) {
        run('DELETE FROM backups WHERE filename = ?', row.filename);
        pendingBackupDeletes.push(row.filename);
        try { fs.unlinkSync(path.join(BACKUP_DIR, row.filename)); } catch { /* ignore */ }
      }
    } catch (err) { console.error('prune backups', err.message); }
    return;
  }
  try {
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.db')).sort().reverse();
    for (const f of files.slice(keep)) fs.unlinkSync(path.join(BACKUP_DIR, f));
  } catch (err) { console.error('prune backups', err.message); }
}

export function maybeAutoBackup() {
  try {
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('louie-auto-') && f.endsWith('.db')).sort().reverse();
    const newest = files[0] ? fs.statSync(path.join(BACKUP_DIR, files[0])).mtimeMs : 0;
    if (Date.now() - newest > 24 * 60 * 60 * 1000) {
      backupDatabase('auto');
      pruneBackups(10);
    }
  } catch (err) { logError('warn', 'backup', err.message); }
}

export function dbHealth() {
  const start = performance.now();
  try {
    const res = get('PRAGMA quick_check');
    const size = activeDbPath && fs.existsSync(activeDbPath) ? fs.statSync(activeDbPath).size : 0;
    return { ok: res?.quick_check === 'ok', latencyMs: +(performance.now() - start).toFixed(2), sizeBytes: size };
  } catch (err) {
    return { ok: false, latencyMs: +(performance.now() - start).toFixed(2), error: err.message };
  }
}
