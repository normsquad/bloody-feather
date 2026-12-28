// The few things the game may ask of the desktop version.
const { contextBridge, ipcRenderer } = require('electron'), first = ipcRenderer.sendSync('load');
contextBridge.exposeInMainWorld('desktop', { engine: first.engine, engines: first.engines, load: () => first.save, save: s => { first.save = s; ipcRenderer.send('save', s); }, setEngine: k => ipcRenderer.send('engine', k), nextEngine: r => ipcRenderer.send('next', r), quit: () => ipcRenderer.send('quit') });
