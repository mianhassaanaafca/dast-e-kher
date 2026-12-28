const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dastDesktop', {
  signIn: (url) => ipcRenderer.invoke('sign-in', url),
  mac: process.platform === 'darwin',
  readVersion: (url) => ipcRenderer.invoke('read-version', url),
});
