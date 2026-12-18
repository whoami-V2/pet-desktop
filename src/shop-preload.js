// Jembatan untuk jendela toko.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shopAPI', {
  get: () => ipcRenderer.invoke('shop:get'),
  onUpdate: (fn) => ipcRenderer.on('shop:update', (_e, d) => fn(d)),
  buy: (id) => ipcRenderer.send('shop:action', 'buy', id),
  wear: (id) => ipcRenderer.send('shop:action', 'wear', id),
  useToy: (id) => ipcRenderer.send('shop:action', 'useToy', id),
});
