// Jembatan untuk jendela pengingat.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('remindAPI', {
  get: () => ipcRenderer.invoke('remind:get'),
  save: (cfg) => ipcRenderer.invoke('remind:save', cfg),
  test: (text) => ipcRenderer.send('remind:test', text),
});
