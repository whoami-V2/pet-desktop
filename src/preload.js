// Jembatan aman antara renderer dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petAPI', {
  focusWindow: (on) => ipcRenderer.send('window:focus', on),
  aiChat: (history, ctx) => ipcRenderer.invoke('ai:chat', history, ctx),
  aiConfig: () => ipcRenderer.invoke('ai:config'),
  openSettings: () => ipcRenderer.send('settings:open'),
  onPlatforms: (fn) => ipcRenderer.on('platforms', (_e, p) => fn(p)),
  setIgnoreMouse: (ignore) => ipcRenderer.send('mouse:ignore', ignore),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (obj) => ipcRenderer.invoke('state:save', obj),
  getManifest: () => ipcRenderer.invoke('sprites:manifest'),
  getDisplay: () => ipcRenderer.invoke('display:get'),
  moveDisplay: (dir) => ipcRenderer.invoke('display:move', dir),
  openShop: () => ipcRenderer.send('shop:open'),
  showContextMenu: () => ipcRenderer.send('menu:context'),
  updateTray: (info) => ipcRenderer.send('tray:update', info),
  notifySaved: () => ipcRenderer.send('app:saved'),
  onCommand: (fn) => ipcRenderer.on('command', (_e, cmd, arg) => fn(cmd, arg)),
  onCursor: (fn) => ipcRenderer.on('cursor', (_e, p) => fn(p)),
  onDisplay: (fn) => ipcRenderer.on('display', (_e, d) => fn(d)),
  onSaveAndQuit: (fn) => ipcRenderer.on('app:save-and-quit', () => fn()),
  // antar-kucing
  sendPos: (p) => ipcRenderer.send('pet:pos', p),
  onFriends: (fn) => ipcRenderer.on('friends', (_e, f) => fn(f)),
  socialSend: (to, msg) => ipcRenderer.send('social:send', to, msg),
  onSocial: (fn) => ipcRenderer.on('social', (_e, m) => fn(m)),
});
