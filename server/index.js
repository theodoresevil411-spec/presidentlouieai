import http from 'node:http';
import { PORT, HOST, IS_PROD, DATA_DIR } from './config.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';
import { logError, maybeAutoBackup, closeDatabase } from './db.js';

process.on('uncaughtException', (err) => {
  console.error('[fatal] uncaught exception:', err.message);
  logError('fatal', 'process', err.message, err.stack || '');
});
process.on('unhandledRejection', (err) => {
  console.error('[error] unhandled rejection:', err?.message || err);
  logError('error', 'process', err?.message || String(err), err?.stack || '');
});

seedDatabase();
const app = createApp();
const server = http.createServer(app);
server.requestTimeout = 90_000;
server.headersTimeout = 95_000;

server.listen(PORT, HOST, () => {
  console.log(`[server] President Louie AI v1.0.0 listening on http://${HOST}:${PORT}`);
  console.log(`[server] Data: ${DATA_DIR} · Mode: ${IS_PROD ? 'production' : 'development'}`);
});

const backupTimer = setInterval(() => { maybeAutoBackup(); }, 6 * 60 * 60 * 1000);
backupTimer.unref?.();

function shutdown(signal) {
  console.log(`[server] ${signal} received, shutting down.`);
  clearInterval(backupTimer);
  server.close(() => {
    try { closeDatabase(); } catch { /* ignore */ }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 4000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
