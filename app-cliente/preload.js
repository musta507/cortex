// Lo que la página de Cortex puede pedirle a la app. Nada más cruza de un lado a otro.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cortexApp', {
  isApp: true,
  cliente: true,   // es la app de los clientes: la página viene del servidor y el grabador va dentro de la app
  readDatos: () => Promise.resolve(null),
  info: () => ipcRenderer.invoke('cx:info'),
  openFolder: p => ipcRenderer.invoke('cx:openFolder', p),
  carpeta: () => ipcRenderer.invoke('cx:carpeta'),     // la app le entrega a la página la carpeta del grabador (sin elegir nada)
  permiso: () => ipcRenderer.invoke('cx:permiso'),     // …y el permiso para escribir en ella
  reintentar: () => ipcRenderer.invoke('cx:reintentar'),
  radar: q => ipcRenderer.invoke('cx:radar', q),
  radarShow: u => ipcRenderer.invoke('cx:radarShow', u),
  xcom: q => ipcRenderer.invoke('cx:xcom', q),
  xShow: u => ipcRenderer.invoke('cx:xShow', u),
  onUpdate: () => {},
});
