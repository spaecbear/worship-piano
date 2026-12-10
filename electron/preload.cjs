const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('storeApi', {
  load: (name) => ipcRenderer.invoke('store:load', name),
  save: (name, data) => ipcRenderer.invoke('store:save', name, data),
});
