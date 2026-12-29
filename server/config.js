import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Cloudflare Pages Functions set LOUIE_RUNTIME=cloudflare before this module loads.
const cloudflareRuntime = process.env.LOUIE_RUNTIME === 'cloudflare';
if (!cloudflareRuntime) dotenv.config();

function moduleDir() {
  try { return path.dirname(fileURLToPath(import.meta.url)); } catch { return process.cwd(); }
}
export const ROOT = path.resolve(moduleDir(), '..');
export const VERSION = '1.0.0';
const requestedPort = Number(process.env.LOUIE_PORT || process.env.PORT);
export const PORT = Number.isInteger(requestedPort) && requestedPort > 0 ? requestedPort : 8787;
export const IS_PROD = process.env.NODE_ENV === 'production' || process.env.LOUIE_IS_PACKAGED === '1';
export const IS_DESKTOP_SERVER = process.env.LOUIE_DESKTOP === '1';
// Serverless hosting (Netlify Functions): the database is loaded from storage for each request.
export const IS_SERVERLESS = process.env.LOUIE_SERVERLESS === '1';
// Cloudflare Pages Functions: SQLite runs in memory (sql.js) and is saved to D1.
export const IS_CLOUDFLARE = cloudflareRuntime;
// Local use stays on 127.0.0.1. A hosted production server listens on all interfaces so the host can reach it.
export const HOST = IS_DESKTOP_SERVER ? '127.0.0.1' : (process.env.HOST || (IS_PROD ? '0.0.0.0' : '127.0.0.1'));
export const DATA_DIR = path.resolve(process.env.LOUIE_DATA_DIR || path.join(ROOT, 'data'));
export const DB_PATH = path.join(DATA_DIR, 'louie.db');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const DIST_DIR = path.join(ROOT, 'dist');
export const PUBLIC_DIR = path.join(ROOT, 'public');

if (!IS_CLOUDFLARE) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function loadOrCreateSecret() {
  if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 24) return process.env.APP_SECRET;
  if (IS_SERVERLESS) throw new Error('APP_SECRET must be set to a stable value of at least 24 characters on serverless hosting.');
  const secretFile = path.join(DATA_DIR, '.app_secret');
  if (fs.existsSync(secretFile)) return fs.readFileSync(secretFile, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, secret, { encoding: 'utf8', mode: 0o600 });
  return secret;
}

export const APP_SECRET = loadOrCreateSecret();
// Owner sign-in details come only from environment variables. No password, recovery
// code, or owner login name is stored in this repository.
export const OWNER_USERNAME = String(process.env.OWNER_USERNAME || '').trim();
export const OWNER_PASSWORD = process.env.OWNER_PASSWORD || '';
export const OWNER_RECOVERY_CODE = process.env.OWNER_RECOVERY_CODE || '';
export const COOKIE_NAME = 'louie_session';
