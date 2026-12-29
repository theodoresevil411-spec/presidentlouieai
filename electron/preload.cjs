// Secure bridge between Electron and the President Louie AI web app.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('louieDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: process.env.LOUIE_APP_VERSION || '1.0.0',
  toggleFloating: () => ipcRenderer.invoke('louie:toggle-floating'),
  closeFloating: () => ipcRenderer.invoke('louie:close-floating'),
  minimizeFloating: () => ipcRenderer.invoke('louie:minimize-floating'),
  desktopInfo: () => ipcRenderer.invoke('louie:desktop-info'),
});
