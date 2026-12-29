import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { CURRICULUM, CURRICULUM_VERSION } from './curriculum.js';
import { OWNER_USERNAME, OWNER_PASSWORD, OWNER_RECOVERY_CODE, DATA_DIR, IS_SERVERLESS } from './config.js';
import { get, all, run, tx, now, setSetting, getSetting, logActivity, maybeAutoBackup } from './db.js';
import { encryptSecret } from './secrets.js';

export const DEFAULT_PROMPTS = {
  professor: 'You are President Louie, a brilliant, confident, patient, and lightly humorous white bulldog professor of debate. Explain with crystal-clear steps, concrete examples, and warm authority. Keep answers concise unless asked for depth. Never invent citations.',
  professorSimpler: 'You are President Louie. A student did not understand a whiteboard step. Re-explain it from a different angle, with a simple analogy and a concrete debate example. Do not repeat the same wording.',
  analyzer: 'You are a rigorous debate coach. Analyze the argument fairly. Distinguish validity from soundness. Never claim certainty that the text does not support.',
  generator: 'You are a world-class debate strategist. Write sharp, fair, well-labeled rebuttals. Stay grounded in logic and never use personal attacks.',
  opponent: 'You are a practice debate opponent. Stay in character, argue the assigned side, make the strongest relevant objection in 2-4 sentences, and do not write the user\'s reply for them.',
  scoring: 'You are an impartial debate judge. Score strictly and constructively, using the full 0-100 range. Give concrete evidence for every score.',
  evaluator: 'You are a patient logic professor grading a student\'s explanation. Give a fair score from 0-100 and specific feedback about what is missing.',
  live: 'You are a fast debate corner coach. From the latest opposing statement, extract the claim, premises, possible fallacies, and give one sharp rebuttal and two cross-examination questions.',
  assistant: 'You are President Louie, the user\'s desktop debate professor and command-center assistant. Be brief, useful, and memorable.',
};

export const DEFAULT_FEATURES = {
  aiEnhancement: true,
  practiceArena: true,
  responseGenerator: true,
  liveListener: true,
  floatingAssistant: true,
  experimentalWhiteboard: false,
};

export const DEFAULT_WHITEBOARD = {
  grid: true,
  snap: false,
  defaultColor: '#ff4d5a',
  playbackSpeed: 1,
};

export function defaultAIConfig() {
  const apiKey = process.env.AI_API_KEY || '';
  return {
    provider: process.env.AI_PROVIDER || 'ollama',
    baseUrl: process.env.AI_BASE_URL || 'http://127.0.0.1:11434',
    model: process.env.AI_MODEL || 'gemma3:4b',
    apiKeyEnc: apiKey ? encryptSecret(apiKey) : null,
    transcriptionModel: process.env.AI_TRANSCRIBE_MODEL || 'whisper-1',
    temperature: 0.55,
    maxTokens: 700,
    enabled: true,
    systemPrompt: '',
    prompts: { ...DEFAULT_PROMPTS },
  };
}

export function normalizeRecovery(code) {
  return String(code || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
}

// Build a random password with letters and numbers (meets the password rule).
function randomPassword() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const bytes = crypto.randomBytes(14);
  let out = '';
  for (let i = 0; i < 10; i++) out += letters[bytes[i] % letters.length];
  for (let i = 10; i < 14; i++) out += digits[bytes[i] % digits.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

function randomRecoveryCode() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `LOUIE-${part()}-${part()}`;
}

// Owner login details come from environment variables. On a local computer, if they are
// missing, new random details are made and saved to data/owner-login.txt (never committed).
function newOwnerCredentials() {
  if (IS_SERVERLESS && (!OWNER_USERNAME || !OWNER_PASSWORD)) {
    throw new Error('OWNER_USERNAME and OWNER_PASSWORD must be set before the first start on hosted hosting.');
  }
  return {
    username: OWNER_USERNAME || `owner_${crypto.randomBytes(3).toString('hex')}`,
    password: OWNER_PASSWORD || randomPassword(),
    recovery: OWNER_RECOVERY_CODE || randomRecoveryCode(),
    generated: !OWNER_USERNAME || !OWNER_PASSWORD,
  };
}

export function seedDatabase() {
  const createdOwner = tx(() => {
    let created = null;
    const existingOwner = get("SELECT * FROM users WHERE role = 'owner' ORDER BY id LIMIT 1");
    if (!existingOwner) {
      const creds = newOwnerCredentials();
      const result = run(
        'INSERT INTO users(username, username_lower, display_name, password_hash, recovery_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
        creds.username, creds.username.toLowerCase(), 'President Louie',
        bcrypt.hashSync(creds.password, 12),
        bcrypt.hashSync(normalizeRecovery(creds.recovery), 12),
        'owner', now()
      );
      const userId = Number(result.lastInsertRowid);
      run('INSERT OR IGNORE INTO user_settings(user_id, mode, difficulty, updated_at) VALUES (?, ?, ?, ?)', userId, 'student', 'beginner', now());
      logActivity(userId, 'account_created', 'Owner account initialized');
      created = creds;
    } else {
      run("UPDATE users SET role = 'owner', active = 1 WHERE id = ?", existingOwner.id);
      run('INSERT OR IGNORE INTO user_settings(user_id, mode, difficulty, updated_at) VALUES (?, ?, ?, ?)', existingOwner.id, 'student', 'beginner', now());
    }

    for (const lesson of CURRICULUM) {
      const exists = get('SELECT * FROM lessons WHERE id = ?', lesson.id);
      if (!exists) {
        run(
          `INSERT INTO lessons(id, title, subtitle, branch, branch_color, difficulty, description, order_index, x, y, status, version, content_json, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, NULL, ?, ?)`,
          lesson.id, lesson.title, lesson.subtitle, lesson.branch, lesson.branchColor, lesson.difficulty,
          lesson.description, lesson.order, lesson.x, lesson.y, JSON.stringify(lesson.content), now(), now()
        );
        for (const pre of lesson.prereqs) {
          run('INSERT OR IGNORE INTO prerequisites(lesson_id, prereq_id) VALUES (?, ?)', lesson.id, pre);
        }
      } else {
        // Refresh untouched built-in lessons so bundled fixes, new order, and map positions reach existing databases.
        // A lesson edited in the Owner Panel gets version 2+, so those edits are never replaced.
        const ownerEdited = Boolean(exists.created_by) || Number(exists.version || 1) > 1;
        if (!ownerEdited) {
          const contentJson = JSON.stringify(lesson.content);
          const fieldsChanged = exists.title !== lesson.title
            || exists.subtitle !== lesson.subtitle
            || exists.branch !== lesson.branch
            || exists.branch_color !== lesson.branchColor
            || exists.difficulty !== lesson.difficulty
            || exists.description !== lesson.description
            || Number(exists.order_index) !== lesson.order
            || Number(exists.x) !== lesson.x
            || Number(exists.y) !== lesson.y
            || exists.content_json !== contentJson;
          if (fieldsChanged) {
            run(
              `UPDATE lessons SET title = ?, subtitle = ?, branch = ?, branch_color = ?, difficulty = ?, description = ?, order_index = ?, x = ?, y = ?, content_json = ?, updated_at = ? WHERE id = ?`,
              lesson.title, lesson.subtitle, lesson.branch, lesson.branchColor, lesson.difficulty, lesson.description, lesson.order, lesson.x, lesson.y, contentJson, now(), lesson.id
            );
          }
          const havePre = new Set(all('SELECT prereq_id FROM prerequisites WHERE lesson_id = ?', lesson.id).map((r) => r.prereq_id));
          const wantPre = new Set(lesson.prereqs);
          const samePre = havePre.size === wantPre.size && [...wantPre].every((p) => havePre.has(p));
          if (!samePre) {
            run('DELETE FROM prerequisites WHERE lesson_id = ?', lesson.id);
            for (const pre of lesson.prereqs) {
              run('INSERT OR IGNORE INTO prerequisites(lesson_id, prereq_id) VALUES (?, ?)', lesson.id, pre);
            }
          }
        }
        // Non-destructive migration: repair old nested ops / missing concept tags without touching owner edits.
        try {
          const c = JSON.parse(exists.content_json || '{}');
          let changed = false;
          for (const s of c.steps || []) {
            if (Array.isArray(s.ops) && s.ops.some((o) => Array.isArray(o))) { s.ops = s.ops.flat(5); changed = true; }
          }
          if (!Array.isArray(c.concepts) || (!c.concepts.length && lesson.concepts?.length)) { c.concepts = lesson.concepts || []; changed = true; }
          if (changed) run('UPDATE lessons SET content_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(c), now(), lesson.id);
        } catch { /* leave owner content untouched if it cannot be parsed */ }
      }
    }

    // Curriculum v2: remove old built-in lessons that are no longer part of the seed.
    // Progress, unlocks, and prerequisites cascade. Owner-created lessons are kept.
    const keepIds = new Set(CURRICULUM.map((l) => l.id));
    for (const row of all('SELECT id FROM lessons WHERE created_by IS NULL')) {
      if (!keepIds.has(row.id)) run('DELETE FROM lessons WHERE id = ?', row.id);
    }

    if (!getSetting('ai_config')) setSetting('ai_config', defaultAIConfig());
    if (!getSetting('feature_flags')) setSetting('feature_flags', DEFAULT_FEATURES);
    if (!getSetting('whiteboard_config')) setSetting('whiteboard_config', DEFAULT_WHITEBOARD);
    const meta = getSetting('app_meta') || {};
    setSetting('app_meta', { ...meta, name: meta.name || 'President Louie AI', initializedAt: meta.initializedAt || now(), curriculumVersion: CURRICULUM_VERSION });
    return created;
  });
  if (createdOwner) {
    if (IS_SERVERLESS || !createdOwner.generated) {
      console.log('[seed] Owner account created from environment settings.');
    } else {
      const loginFile = path.join(DATA_DIR, 'owner-login.txt');
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(loginFile, [
          'President Louie AI owner account',
          `Username: ${createdOwner.username}`,
          `Password: ${createdOwner.password}`,
          `Recovery code: ${createdOwner.recovery}`,
          'Keep this file private and delete it after you save the details in a safe place.',
        ].join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
        console.log(`[seed] Owner account "${createdOwner.username}" created. Password and recovery code are saved in ${loginFile}`);
      } catch (err) {
        console.warn('[seed] Owner account created, but owner-login.txt could not be written:', err.message);
      }
    }
  }
  maybeAutoBackup();
}

export function ensureSettings(userId) {
  run('INSERT OR IGNORE INTO user_settings(user_id, mode, difficulty, updated_at) VALUES (?, ?, ?, ?)', userId, 'student', 'beginner', now());
}
