// PRESIDENT LOUIE AI — Electron desktop shell (Windows / macOS / Linux)
// Starts the local server when needed, opens the app window, enables system-audio loopback capture
// for Live Debate, and runs the always-on-top floating assistant window.
const { app, BrowserWindow, Tray, Menu, ipcMain, desktopCapturer, session, shell, globalShortcut, nativeImage, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const http = require('node:http');

const PORT = Number(process.env.PORT || 8787);
const BASE_URL = process.env.LOUIE_SERVER_URL || `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(__dirname, '..');

let mainWindow = null;
let floatingWindow = null;
let tray = null;
let serverProc = null;
let serverSpawnedByUs = false;
let quitting = false;

function log(...args) { try { console.log('[louie-desktop]', ...args); } catch {} }

function healthCheck(timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(`${BASE_URL}/api/health`, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

async function waitForServer(totalMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < totalMs) {
    if (await healthCheck()) return true;
    await new Promise((r) => setTimeout(r, 450));
  }
  return false;
}

async function ensureServer() {
  if (await healthCheck()) { log('Server already running at', BASE_URL); return true; }
  const entry = path.join(ROOT, 'server', 'index.js');
  if (!fs.existsSync(entry)) { log('Server entry not found:', entry); return false; }
  log('Starting bundled server…');
  // Keep the desktop database in the user's app data folder so it survives app updates.
  const dataDir = process.env.LOUIE_DATA_DIR || path.join(app.getPath('userData'), 'data');
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch { /* ignore */ }
  serverProc = spawn(process.execPath, [entry], {
    cwd: ROOT,
    env: {
      ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT: String(PORT),
      NODE_ENV: process.env.NODE_ENV || 'production', LOUIE_DESKTOP: '1',
      LOUIE_DATA_DIR: dataDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  serverSpawnedByUs = true;
  serverProc.stdout?.on('data', (d) => log(String(d).trim()));
  serverProc.stderr?.on('data', (d) => log('[server:err]', String(d).trim()));
  serverProc.on('exit', (code) => { log('Server exited with code', code); serverProc = null; });
  return waitForServer();
}

function iconPath() {
  for (const p of [path.join(ROOT, 'public', 'louie-icon.png'), path.join(ROOT, 'dist', 'louie-icon.png')]) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function createSessionHandlers() {
  const ses = session.defaultSession;
  // Screen + system-audio loopback capture for Live Debate (desktop only).
  ses.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], fetchWindowIcons: false, thumbnailSize: { width: 0, height: 0 } });
      const screen = sources.find((s) => s.id.startsWith('screen:')) || sources[0];
      if (!screen) { callback({}); return; }
      callback({ video: screen, audio: 'loopback' });
    } catch (err) {
      log('display media error', err);
      callback({});
    }
  }, { useSystemPicker: false });

  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ['media', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen'];
    callback(allowed.includes(permission));
  });
  ses.setPermissionCheckHandler((_wc, permission) => ['media', 'display-capture', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'fullscreen'].includes(permission));
}

function createMainWindow() {
  const icon = iconPath();
  mainWindow = new BrowserWindow({
    width: 1440, height: 940, minWidth: 980, minHeight: 660,
    backgroundColor: '#050a14',
    title: 'PRESIDENT LOUIE AI',
    icon: icon || undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  });
  Menu.setApplicationMenu(null);
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const u = new URL(url);
      if (u.origin === new URL(BASE_URL).origin) return { action: 'allow' };
      if (u.protocol === 'http:' || u.protocol === 'https:') { void shell.openExternal(url); return { action: 'deny' }; }
    } catch {}
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    try { if (new URL(url).origin !== new URL(BASE_URL).origin) { event.preventDefault(); void shell.openExternal(url); } } catch { event.preventDefault(); }
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });
  void mainWindow.loadURL(BASE_URL);
}

function toggleFloating() {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    if (floatingWindow.isVisible()) { floatingWindow.hide(); return false; }
    floatingWindow.show(); floatingWindow.focus(); return true;
  }
  floatingWindow = new BrowserWindow({
    width: 392, height: 560, minWidth: 330, minHeight: 420,
    frame: false, alwaysOnTop: true, resizable: true, skipTaskbar: false, show: false,
    backgroundColor: '#060f1e', title: 'Louie — Floating Assistant',
    icon: iconPath() || undefined,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  floatingWindow.setAlwaysOnTop(true, 'floating');
  floatingWindow.once('ready-to-show', () => floatingWindow?.show());
  floatingWindow.on('closed', () => { floatingWindow = null; });
  void floatingWindow.loadURL(`${BASE_URL}/floating`);
  return true;
}

function createTray() {
  const icon = iconPath();
  if (!icon) return;
  try {
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 22, height: 22 }));
    tray.setToolTip('PRESIDENT LOUIE AI');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Open President Louie AI', click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } else createMainWindow(); } },
      { label: 'Toggle Floating Assistant', click: () => toggleFloating() },
      { type: 'separator' },
      { label: 'Quit', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('double-click', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
  } catch (err) { log('tray unavailable', err.message); }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); }
  });

  ipcMain.handle('louie:toggle-floating', () => toggleFloating());
  ipcMain.handle('louie:close-floating', () => { if (floatingWindow) floatingWindow.close(); return false; });
  ipcMain.handle('louie:minimize-floating', () => { floatingWindow?.minimize(); return null; });
  ipcMain.handle('louie:desktop-info', () => ({ isDesktop: true, platform: process.platform, version: app.getVersion() }));

  app.whenReady().then(async () => {
    createSessionHandlers();
    const ok = await ensureServer();
    if (!ok) {
      dialog.showErrorBox('President Louie AI', `The local server did not start at ${BASE_URL}.\n\nRun "npm run build" first, then start the app again.`);
      app.quit();
      return;
    }
    createMainWindow();
    createTray();
    try { globalShortcut.register('CommandOrControl+Shift+L', () => toggleFloating()); } catch {}
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createMainWindow(); });
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('will-quit', () => {
    try { globalShortcut.unregisterAll(); } catch {}
    if (serverSpawnedByUs && serverProc) { try { serverProc.kill(); } catch {} }
  });
}
