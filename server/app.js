import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { DIST_DIR, VERSION, IS_PROD, PORT, IS_CLOUDFLARE } from './config.js';
import { logError, dbHealth } from './db.js';
import { registerAuthRoutes } from './auth.js';
import { registerAcademyRoutes } from './routes-academy.js';
import { registerDebateRoutes } from './routes-debate.js';
import { registerWorkspaceRoutes } from './routes-workspace.js';
import { registerOwnerRoutes } from './routes-owner.js';
import { registerDeveloperRoutes } from './routes-developer.js';
import { registerExtraRoutes } from './routes-extras.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.locals.startedAt = new Date().toISOString();
  app.locals.metrics = { requests: 0, errors: 0, totalMs: 0, byPath: {}, startedAt: app.locals.startedAt };

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // The bundled Pocket TTS tokenizer (sentencepiece.js) uses Emscripten embind, which needs eval.
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", "'unsafe-eval'", 'blob:', 'https://cdn.jsdelivr.net'],
        workerSrc: ["'self'", 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: ["'self'", 'blob:', 'data:', 'https://cdn.jsdelivr.net', 'https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  // Cloudflare compresses responses at its edge; skipping Express compression saves Worker CPU.
  if (!IS_CLOUDFLARE) app.use(compression());
  // serverless-http (Netlify Functions) puts the raw request body on req.body as a Buffer.
  // Express 5 then skips its own body parser, so decode it here.
  app.use((req, res, next) => {
    if (!Buffer.isBuffer(req.body)) return next();
    const raw = req.body.toString('utf8');
    const type = String(req.headers['content-type'] || '').toLowerCase();
    if (type.includes('application/json')) {
      try { req.body = raw.trim() ? JSON.parse(raw) : {}; } catch { return res.status(400).json({ error: 'Invalid JSON body.' }); }
    } else if (type.includes('application/x-www-form-urlencoded')) {
      req.body = Object.fromEntries(new URLSearchParams(raw));
    } else {
      req.body = {};
    }
    req._body = true;
    return next();
  });
  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  app.use((req, res, next) => {
    req.logError = (source, err) => logError('error', source, err?.message || String(err), err?.stack || '');
    if (!req.path.startsWith('/api') && !req.path.startsWith('/assets')) return next();
    const start = performance.now();
    res.on('finish', () => {
      const m = app.locals.metrics;
      const ms = performance.now() - start;
      if (req.path.startsWith('/api')) {
        m.requests++; m.totalMs += ms; if (res.statusCode >= 400) m.errors++;
        const key = `${req.method} ${req.path.replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '/:id').replace(/\/(?:lessons|users|diagrams|debates|saved|practice)\/[^/]+/g, (x) => x.replace(/\/[^/]+$/, '/:id'))}`;
        if (!m.byPath[key]) m.byPath[key] = { hits: 0, totalMs: 0, errors: 0 };
        if (Object.keys(m.byPath).length < 160 || m.byPath[key]) {
          m.byPath[key].hits++; m.byPath[key].totalMs += ms; if (res.statusCode >= 400) m.byPath[key].errors++;
        }
      }
    });
    next();
  });

  app.get('/api/health', (req, res) => {
    const db = dbHealth();
    res.json({ ok: db.ok, version: VERSION, uptimeSec: Math.round(process.uptime()), database: db.ok, serverTime: new Date().toISOString(), desktopServer: process.env.LOUIE_DESKTOP === '1' });
  });

  registerAuthRoutes(app);
  registerAcademyRoutes(app);
  registerDebateRoutes(app);
  registerWorkspaceRoutes(app);
  registerExtraRoutes(app);
  registerOwnerRoutes(app);
  registerDeveloperRoutes(app);

  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

  const indexHtml = path.join(DIST_DIR, 'index.html');
  // On Cloudflare Pages, static files are served by Pages itself. Only /api/* reaches this app.
  if (IS_CLOUDFLARE) {
    // No static file routes here.
  } else if (fs.existsSync(indexHtml)) {
    app.use(express.static(DIST_DIR, { index: false, maxAge: IS_PROD ? '1h' : 0 }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      try {
        res.setHeader('Cache-Control', 'no-cache');
        res.type('html').send(fs.readFileSync(indexHtml, 'utf8'));
      } catch (err) { next(err); }
    });
  } else {
    app.get('/', (req, res) => res.type('text/plain').send('President Louie AI API is running. Start the web client with "npm run dev" or build it with "npm run build".'));
  }

  // Central error handler. Never sends stack traces or secrets to clients.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || err.statusCode || (err.type === 'entity.too.large' ? 413 : 500);
    logError(status >= 500 ? 'error' : 'warn', 'http', `${req.method} ${req.path}: ${err.message}`, status >= 500 ? err.stack : '');
    if (req.path.startsWith('/api')) return res.status(status).json({ error: status === 413 ? 'Request is too large.' : status >= 500 ? 'Internal server error. The issue was logged.' : err.message || 'Bad request.' });
    res.status(status).send('Request failed.');
  });

  return app;
}
