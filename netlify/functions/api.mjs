// Netlify Function that runs the full President Louie AI API.
// Netlify has no persistent disk, so the SQLite database file lives in Netlify Blobs.
// Each request loads the latest copy, runs the normal Express app, and saves it back
// with a conditional write. If another request saved first, the request runs again
// on the fresh copy (up to a few tries) so no update is lost.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { getStore, connectLambda } from '@netlify/blobs';
import serverless from 'serverless-http';

if (!process.env.NODE_ENV) process.env.NODE_ENV = 'production';
process.env.LOUIE_SERVERLESS = '1';
process.env.LOUIE_DATA_DIR = process.env.LOUIE_DATA_DIR || path.join(os.tmpdir(), 'louie-data');

const STORE_NAME = process.env.LOUIE_BLOB_STORE || 'louie-data';
const DB_KEY = 'louie.db';
const MAX_ATTEMPTS = 5;

let runtimePromise = null;

function getRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      // Import the server after the environment above is set.
      const db = await import('../../server/db.js');
      const { seedDatabase } = await import('../../server/seed.js');
      const { CURRICULUM_VERSION } = await import('../../server/curriculum.js');
      const { createApp } = await import('../../server/app.js');
      const app = createApp();
      const handler = serverless(app);
      return { handler, db, seedDatabase, CURRICULUM_VERSION };
    })();
  }
  return runtimePromise;
}

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

// Local-only stand-in for Netlify Blobs, used when the function runs on this computer
// without a Netlify Blobs connection (for example: netlify dev --offline).
function makeLocalStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const fileFor = (key) => path.join(dir, String(key).replace(/[^a-zA-Z0-9._-]/g, '_'));
  const etagOf = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
  return {
    async getWithMetadata(key, opts = {}) {
      const file = fileFor(key);
      if (!fs.existsSync(file)) return null;
      const buf = fs.readFileSync(file);
      const etag = etagOf(buf);
      const type = opts.type || 'text';
      let data = buf;
      if (type === 'arrayBuffer') data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      else if (type === 'text') data = buf.toString('utf8');
      else if (type === 'json') data = JSON.parse(buf.toString('utf8'));
      return { data, etag, metadata: {} };
    },
    async set(key, value, opts = {}) {
      const file = fileFor(key);
      const exists = fs.existsSync(file);
      if (opts.onlyIfNew && exists) return { modified: false };
      if (opts.onlyIfMatch) {
        if (!exists || etagOf(fs.readFileSync(file)) !== opts.onlyIfMatch) return { modified: false };
      }
      const buf = typeof value === 'string' ? Buffer.from(value) : Buffer.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      return { modified: true, etag: etagOf(buf) };
    },
    async delete(key) { removeQuiet(fileFor(key)); },
  };
}

function readBlobsEvent(event) {
  try {
    const raw = Buffer.from(String(event?.blobs || ''), 'base64').toString('utf8');
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch { return null; }
}

function createStore(event) {
  try {
    // connectLambda keeps only the cached edge URL. Strong reads need the uncached URL,
    // which Netlify also sends in event.blobs as url_uncached.
    const blobsData = readBlobsEvent(event);
    const uncached = blobsData?.url_uncached || blobsData?.uncachedEdgeURL || '';
    const options = { name: STORE_NAME, consistency: 'strong' };
    if (/^https?:\/\//.test(uncached)) options.uncachedEdgeURL = uncached;
    return getStore(options);
  } catch (err) {
    const isLocalDev = process.env.NETLIFY_DEV === 'true' || process.env.NETLIFY_DEV === '1' || process.env.NETLIFY_LOCAL === 'true';
    const onNetlify = !isLocalDev && Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY_BLOBS_CONTEXT || process.env.SITE_ID);
    if (onNetlify) throw err;
    console.warn('[netlify] Netlify Blobs is not connected here. Using a local folder for testing.', JSON.stringify({ dev: process.env.NETLIFY_DEV, local: process.env.NETLIFY_LOCAL, aws: Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME), ctx: Boolean(process.env.NETLIFY_BLOBS_CONTEXT), site: Boolean(process.env.SITE_ID) }));
    return makeLocalStore(process.env.LOUIE_LOCAL_BLOB_DIR || path.join(os.tmpdir(), 'louie-local-blobs'));
  }
}

function removeQuiet(file) {
  try { fs.unlinkSync(file); } catch { /* ignore */ }
}

function clearBackupStaging(backupDir) {
  try {
    fs.mkdirSync(backupDir, { recursive: true });
    for (const name of fs.readdirSync(backupDir)) removeQuiet(path.join(backupDir, name));
  } catch { /* ignore */ }
}

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    multiValueHeaders: { 'content-type': ['application/json; charset=utf-8'], 'cache-control': ['no-store'] },
    body: JSON.stringify(body),
    isBase64Encoded: false,
  };
}

async function flushBackups(store, backupDir, pending) {
  for (const filename of pending.uploads) {
    try {
      const file = path.join(backupDir, filename);
      if (!fs.existsSync(file)) continue;
      await store.set(`backups/${filename}`, toArrayBuffer(fs.readFileSync(file)));
    } catch (err) {
      console.error('[netlify] backup upload failed:', filename, err?.message || err);
    }
  }
  for (const filename of pending.deletes) {
    try { await store.delete(`backups/${filename}`); } catch (err) {
      console.error('[netlify] backup delete failed:', filename, err?.message || err);
    }
  }
}

export const handler = async (event, context) => {
  if (context && typeof context === 'object') {
    context.callbackWaitsForEmptyEventLoop = false;
  }
  // Lambda-compatibility functions (the v1 handler style used here) must pass the
  // event to connectLambda before getStore, so Netlify Blobs connection data is set.
  try { connectLambda(event); } catch (err) { console.warn('[netlify] connectLambda failed:', err?.message || err); }
  const store = createStore(event);
  const dataDir = process.env.LOUIE_DATA_DIR;
  const backupDir = path.join(dataDir, 'backups');

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { handler: expressHandler, db, seedDatabase, CURRICULUM_VERSION } = await getRuntime();
    const snapshot = await store.getWithMetadata(DB_KEY, { type: 'arrayBuffer', consistency: 'strong' });
    const dbFile = path.join(os.tmpdir(), `louie-${crypto.randomUUID()}.db`);
    clearBackupStaging(backupDir);
    if (snapshot?.data) fs.writeFileSync(dbFile, Buffer.from(snapshot.data));
    db.openDatabase(dbFile, { initialize: true });

    let response;
    let dirty = false;
    let pending = { uploads: [], deletes: [] };
    let needsSave = false;
    try {
      // Seed new databases and upgrade older ones when the bundled curriculum changes.
      // Existing student progress and owner edits are kept by seedDatabase().
      const meta = snapshot?.data ? db.getSetting('app_meta', {}) : null;
      if (!snapshot?.data || Number(meta?.curriculumVersion || 0) < CURRICULUM_VERSION) seedDatabase();
      response = await expressHandler(event, context);
      dirty = db.isDirty();
      pending = db.takePendingBackups();
      db.closeDatabase();
      needsSave = dirty;
    } catch (err) {
      console.error('[netlify] request failed:', err?.message || err);
      try { db.closeDatabase(); } catch { /* ignore */ }
      for (const suffix of ['', '-wal', '-shm']) removeQuiet(dbFile + suffix);
      return jsonResponse(500, { error: 'Internal server error. The issue was logged.' });
    }

    try {
      if (needsSave) {
        const bytes = toArrayBuffer(fs.readFileSync(dbFile));
        const result = snapshot?.etag
          ? await store.set(DB_KEY, bytes, { onlyIfMatch: snapshot.etag })
          : await store.set(DB_KEY, bytes, { onlyIfNew: true });
        if (!result?.modified) {
          // Another request saved first. Run again on the new copy.
          for (const suffix of ['', '-wal', '-shm']) removeQuiet(dbFile + suffix);
          continue;
        }
      }
      await flushBackups(store, backupDir, pending);
      for (const suffix of ['', '-wal', '-shm']) removeQuiet(dbFile + suffix);
      clearBackupStaging(backupDir);
      return response;
    } catch (err) {
      console.error('[netlify] database save failed:', err?.message || err);
      for (const suffix of ['', '-wal', '-shm']) removeQuiet(dbFile + suffix);
      return jsonResponse(503, { error: 'The server could not save your change. Please try again.' });
    }
  }

  return jsonResponse(503, { error: 'The server is busy right now. Please try again in a moment.' });
};
