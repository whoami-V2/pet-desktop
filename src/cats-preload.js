// Jembatan untuk jendela kelola kucing.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catsAPI', {
  get: () => ipcRenderer.invoke('cats:get'),
  onUpdate: (fn) => ipcRenderer.on('cats:update', (_e, d) => fn(d)),
  adopt: (name, color, species) => ipcRenderer.invoke('cats:adopt', name, color, species),
  release: (id) => ipcRenderer.invoke('cats:release', id),
  rename: (id, name) => ipcRenderer.send('cats:rename', id, name),
  call: (id) => ipcRenderer.send('cats:call', id),
});
