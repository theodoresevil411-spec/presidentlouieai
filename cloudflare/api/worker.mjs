// Cloudflare Worker that runs the President Louie AI Express API. The presidentlouie-ai
// Pages project calls this Worker through a service binding (see functions/api/[[path]].js).
//
// Cloudflare has no disk and node:sqlite is only a stub there. So SQLite runs in memory
// with sql.js, and the database bytes are kept in D1 (as chunks in two small tables).
// Read requests load the saved copy once per isolate and reuse it. Write requests save a
// new copy at the end of the request. If two requests save at the same time, the second
// one sees the version changed, reloads the newest copy, and runs again.
import { handleAsNodeRequest } from 'cloudflare:node';
import http from 'node:http';
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import sqlWasmModule from '../sql-wasm.wasm';

process.env.LOUIE_SERVERLESS = '1';
process.env.LOUIE_RUNTIME = 'cloudflare';
// sql.js checks self.location.href when it sees WorkerGlobalScope. Workers have self but no
// location, so give it a stand-in before sql.js loads its WASM from the bundled bytes.
if (!globalThis.location) {
  try { globalThis.location = { href: 'https://presidentlouie-ai.pages.dev/' }; } catch { /* ignore */ }
}
// Workers report process.versions.node, so sql.js also takes its Node path and reads __dirname.
if (typeof globalThis.__dirname === 'undefined') {
  try { globalThis.__dirname = '/'; } catch { /* ignore */ }
}

const PORT = 8787;
const META_ID = 'louie.db';
const CHUNK_SIZE = 700 * 1024;
const MAX_ATTEMPTS = 6;
const ENV_KEYS = [
  'APP_SECRET', 'OWNER_USERNAME', 'OWNER_PASSWORD', 'OWNER_RECOVERY_CODE', 'COOKIE_SECURE',
  'AI_PROVIDER', 'AI_BASE_URL', 'AI_MODEL', 'AI_API_KEY', 'AI_TRANSCRIBE_MODEL',
];

let runtimePromise = null;
let serial = Promise.resolve();
let cache = null; // { storeVersion }

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function toBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (Array.isArray(value)) return Uint8Array.from(value);
  throw new Error('Unknown database value type.');
}

// sql.js handle with the small part of the node:sqlite API that server/db.js uses.
function normalizeValue(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'bigint') return Number(value);
  return value;
}

function normalizeParams(params) {
  if (params.length === 1 && Array.isArray(params[0])) return params[0].map(normalizeValue);
  return params.map(normalizeValue);
}

class SqlJsDatabase {
  constructor(SQL, bytes) {
    this.isSqlJs = true;
    this.db = bytes && bytes.length ? new SQL.Database(bytes) : new SQL.Database();
  }

  prepare(sql) {
    const self = this;
    return {
      all(...params) {
        const stmt = self.db.prepare(sql);
        try {
          if (params.length) stmt.bind(normalizeParams(params));
          const rows = [];
          while (stmt.step()) rows.push(stmt.getAsObject());
          return rows;
        } finally {
          stmt.free();
        }
      },
      get(...params) {
        const stmt = self.db.prepare(sql);
        try {
          if (params.length) stmt.bind(normalizeParams(params));
          if (stmt.step()) return stmt.getAsObject();
          return undefined;
        } finally {
          stmt.free();
        }
      },
      run(...params) {
        if (params.length) self.db.run(sql, normalizeParams(params));
        else self.db.run(sql);
        const changes = self.db.getRowsModified();
        const res = self.db.exec('SELECT last_insert_rowid() AS id');
        const lastInsertRowid = res.length && res[0].values.length ? res[0].values[0][0] : 0;
        return { changes, lastInsertRowid };
      },
    };
  }

  exec(sql) {
    this.db.exec(sql);
  }

  close() {
    try { this.db.close(); } catch { /* ignore */ }
  }

  export() {
    return this.db.export();
  }
}

async function getRuntime(env) {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      // Environment variables and secrets from Cloudflare become process.env values
      // before the server modules read their configuration.
      for (const key of ENV_KEYS) {
        if (env[key] !== undefined && env[key] !== null) process.env[key] = String(env[key]);
      }
      if (env.COOKIE_SECURE === undefined) process.env.COOKIE_SECURE = '1';
      // Workers cannot compile WASM from bytes at runtime, so use the WASM module that was
      // compiled at deploy time. instantiateWasm hands back the imports-only instance.
      const SQL = await initSqlJs({
        instantiateWasm(imports, successCallback) {
          WebAssembly.instantiate(sqlWasmModule, imports).then((instance) => successCallback(instance));
          return {};
        },
      });
      const db = await import('../../server/db.js');
      const { seedDatabase } = await import('../../server/seed.js');
      const { CURRICULUM_VERSION } = await import('../../server/curriculum.js');
      const { createApp } = await import('../../server/app.js');
      const app = createApp();
      const server = http.createServer(app);
      server.listen(PORT);
      return { SQL, db, seedDatabase, CURRICULUM_VERSION };
    })();
    runtimePromise.catch(() => { runtimePromise = null; });
  }
  return runtimePromise;
}

let storeReady = null;
function ensureStore(D1) {
  if (!storeReady) {
    storeReady = D1.batch([
      D1.prepare('CREATE TABLE IF NOT EXISTS louie_store_meta (id TEXT PRIMARY KEY, version INTEGER NOT NULL, upload_id TEXT NOT NULL, prev_upload_id TEXT, chunks INTEGER NOT NULL)'),
      D1.prepare('CREATE TABLE IF NOT EXISTS louie_store_chunks (upload_id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (upload_id, idx))'),
    ]).catch((err) => { storeReady = null; throw err; });
  }
  return storeReady;
}

async function loadSnapshot(D1) {
  await ensureStore(D1);
  const meta = await D1.prepare('SELECT version, upload_id, chunks FROM louie_store_meta WHERE id = ?').bind(META_ID).first();
  if (!meta) return null;
  const { results } = await D1.prepare('SELECT idx, data FROM louie_store_chunks WHERE upload_id = ? ORDER BY idx').bind(meta.upload_id).all();
  if (!results || results.length !== Number(meta.chunks)) throw new Error('The saved database is incomplete.');
  let total = 0;
  const parts = results.map((row) => { const b = toBytes(row.data); total += b.length; return b; });
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.length; }
  return { version: Number(meta.version), bytes };
}

async function putBlob(D1, uploadId, bytes) {
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));
  const statements = [];
  for (let i = 0; i < chunks; i++) {
    statements.push(D1.prepare('INSERT OR REPLACE INTO louie_store_chunks (upload_id, idx, data) VALUES (?, ?, ?)').bind(uploadId, i, bytes.slice(i * CHUNK_SIZE, Math.min(bytes.length, (i + 1) * CHUNK_SIZE))));
  }
  await D1.batch(statements);
}

async function saveSnapshot(D1, prevVersion, bytes) {
  const uploadId = crypto.randomUUID();
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));
  await putBlob(D1, uploadId, bytes);
  let result;
  if (prevVersion == null) {
    result = await D1.prepare('INSERT OR IGNORE INTO louie_store_meta (id, version, upload_id, prev_upload_id, chunks) VALUES (?, 1, ?, NULL, ?)').bind(META_ID, uploadId, chunks).run();
  } else {
    result = await D1.prepare('UPDATE louie_store_meta SET version = version + 1, prev_upload_id = upload_id, upload_id = ?, chunks = ? WHERE id = ? AND version = ?').bind(uploadId, chunks, META_ID, prevVersion).run();
  }
  const changed = Number(result?.meta?.changes ?? result?.changes ?? 0);
  if (!changed) {
    // Another request saved first. Remove this upload and let the caller try again.
    await D1.prepare('DELETE FROM louie_store_chunks WHERE upload_id = ?').bind(uploadId).run().catch(() => {});
    return null;
  }
  // Remove database copies older than the previous one.
  await D1.prepare('DELETE FROM louie_store_chunks WHERE upload_id NOT IN (SELECT upload_id FROM louie_store_meta WHERE id = ? UNION SELECT prev_upload_id FROM louie_store_meta WHERE id = ? AND prev_upload_id IS NOT NULL)').bind(META_ID, META_ID).run().catch(() => {});
  return prevVersion == null ? 1 : prevVersion + 1;
}

async function flushBackups(D1, pending) {
  for (const item of pending.blobs || []) {
    try { await putBlob(D1, `backup:${item.filename}`, toBytes(item.bytes)); } catch (err) {
      console.error('[cloudflare] backup save failed:', item.filename, err?.message || err);
    }
  }
  for (const filename of pending.deletes || []) {
    try { await D1.prepare('DELETE FROM louie_store_chunks WHERE upload_id = ?').bind(`backup:${filename}`).run(); } catch (err) {
      console.error('[cloudflare] backup delete failed:', filename, err?.message || err);
    }
  }
}

function dropDatabase(rt) {
  cache = null;
  try { rt.db.closeDatabase(); } catch { /* ignore */ }
}

async function processRequest(info) {
  const env = info.env;
  const D1 = env.DB;
  if (!D1) return jsonResponse(500, { error: 'Database is not connected.' });
  const rt = await getRuntime(env);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const snapshot = await loadSnapshot(D1);
    const needsLoad = !cache || !snapshot || cache.storeVersion !== snapshot.version;
    if (needsLoad) {
      dropDatabase(rt);
      const bytes = snapshot ? snapshot.bytes : null;
      rt.db.openDatabaseHandle(new SqlJsDatabase(rt.SQL, bytes), { initialize: true });
      const meta = bytes && bytes.length ? rt.db.getSetting('app_meta', {}) : null;
      if (!bytes || !bytes.length || Number(meta?.curriculumVersion || 0) < rt.CURRICULUM_VERSION) rt.seedDatabase();
      cache = { storeVersion: snapshot ? snapshot.version : 0 };
    }

    let response;
    try {
      const req = new Request(info.url, {
        method: info.method,
        headers: info.headers,
        body: info.hasBody ? info.bodyBytes : undefined,
        redirect: 'manual',
      });
      response = await handleAsNodeRequest(PORT, req);
    } catch (err) {
      console.error('[cloudflare] request failed:', err?.message || err);
      dropDatabase(rt);
      return jsonResponse(500, { error: 'Internal server error. The issue was logged.' });
    }

    if (!rt.db.isDirty()) return response;

    let savedVersion = null;
    try {
      const exported = rt.db.exportDatabaseBytes();
      savedVersion = await saveSnapshot(D1, snapshot ? snapshot.version : null, toBytes(exported));
    } catch (err) {
      console.error('[cloudflare] database save failed:', err?.message || err);
      dropDatabase(rt);
      return jsonResponse(503, { error: 'The server could not save your change. Please try again.' });
    }
    if (savedVersion == null) {
      // Another request saved first. Reload the newest copy and run this request again.
      dropDatabase(rt);
      continue;
    }
    rt.db.markClean();
    cache = { storeVersion: savedVersion };
    const pending = rt.db.takePendingBackups();
    await flushBackups(D1, pending);
    return response;
  }

  return jsonResponse(503, { error: 'The server is busy right now. Please try again in a moment.' });
}

function enqueue(task) {
  const next = serial.then(task, task);
  serial = next.then(() => {}, () => {});
  return next;
}

export default {
  async fetch(request, env) {
    const method = request.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const bodyBytes = hasBody ? new Uint8Array(await request.arrayBuffer()) : null;
    const info = {
      env,
      url: request.url,
      method,
      headers: new Headers(request.headers),
      hasBody,
      bodyBytes,
    };
    return enqueue(() => processRequest(info)).catch((err) => {
      console.error('[cloudflare] worker failed:', err?.message || err, err?.stack || '');
      return jsonResponse(500, { error: 'Internal server error. The issue was logged.' });
    });
  },
};
