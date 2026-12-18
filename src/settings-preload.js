// Jembatan untuk jendela pengaturan ngobrol (AI).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsAPI', {
  getConfig: () => ipcRenderer.invoke('ai:config'),
  save: (cfg) => ipcRenderer.invoke('ai:save', cfg),
  test: (cfg) => ipcRenderer.invoke('ai:test', cfg),
  openUrl: (url) => ipcRenderer.send('settings:open-url', url),
});
