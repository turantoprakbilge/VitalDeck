const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vitalDeckDesktop', {
  isDesktop: true,
  getSyncInfo: () => ipcRenderer.invoke('sync:info'),
  toggleSyncServer: (enable) => ipcRenderer.invoke('sync:toggle', Boolean(enable)),
  loadDataset: () => ipcRenderer.invoke('data:load'),
  saveDataset: (ds) => ipcRenderer.invoke('data:save', ds),
  setThemePref: (theme) => ipcRenderer.invoke('prefs:theme', theme),
  startGoogleOAuth: (clientId) => ipcRenderer.invoke('oauth:google', clientId),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onSyncReceived: (cb) => {
    const handler = (_evt, payload) => cb(payload);
    ipcRenderer.on('sync:received', handler);
    return () => ipcRenderer.removeListener('sync:received', handler);
  }
});
