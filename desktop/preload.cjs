const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dastDesktop', { signIn: (url) => ipcRenderer.invoke('sign-in', url) });
