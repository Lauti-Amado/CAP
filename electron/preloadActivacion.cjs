//electron/preloadActivacion.cjs
//Lo único que la ventana de activación puede pedirle a Electron. Es CommonJS porque los preload con sandbox no admiten ESM
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('activacion', {
  activar: (email, password) => ipcRenderer.invoke('activacion:activar', email, password),
  usarArchivo: () => ipcRenderer.invoke('activacion:archivo'),
  salir: () => ipcRenderer.send('activacion:salir'),
});