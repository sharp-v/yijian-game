const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('yijian', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('app:check-update'),
  downloadUpdate: (options) => ipcRenderer.invoke('app:download-update', options),
  installUpdate: (filePath) => ipcRenderer.invoke('app:install-update', filePath),
  onUpdateProgress: (callback) => {
    const listener = (_event, value) => callback(value)
    ipcRenderer.on('app:update-progress', listener)
    return () => ipcRenderer.removeListener('app:update-progress', listener)
  },
  onMaximized: (callback) => {
    const listener = (_event, value) => callback(value)
    ipcRenderer.on('window:maximized', listener)
    return () => ipcRenderer.removeListener('window:maximized', listener)
  },
  lan: {
    available: true,
    host: (options) => ipcRenderer.invoke('lan:host', options),
    join: (options) => ipcRenderer.invoke('lan:join', options),
    send: (payload) => ipcRenderer.invoke('lan:send', payload),
    sendSpectators: (payload) => ipcRenderer.invoke('lan:send-spectators', payload),
    kick: (payload) => ipcRenderer.invoke('lan:kick', payload),
    leave: () => ipcRenderer.invoke('lan:leave'),
    status: () => ipcRenderer.invoke('lan:status'),
    addresses: () => ipcRenderer.invoke('lan:addresses'),
    discoverRooms: (options) => ipcRenderer.invoke('lan:discover', options),
    onEvent: (callback) => {
      const listener = (_event, data) => callback(data)
      ipcRenderer.on('lan:event', listener)
      return () => ipcRenderer.removeListener('lan:event', listener)
    },
  },
})
