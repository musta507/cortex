const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cortexApp', {
  isApp: true,
  readDatos: () => ipcRenderer.invoke('cx:readDatos'),
  info: () => ipcRenderer.invoke('cx:info'),
  openFolder: p => ipcRenderer.invoke('cx:openFolder', p),
  radar: q => ipcRenderer.invoke('cx:radar', q),
  radarShow: u => ipcRenderer.invoke('cx:radarShow', u),
  onUpdate: cb => ipcRenderer.on('cx:update', (e, d) => { try { cb(d); } catch {} }),
});
