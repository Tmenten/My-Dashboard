const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('dashboard', {
  call: (name, input) => ipcRenderer.invoke('call', name, input),
  open: url => ipcRenderer.invoke('open', url),
  onGo: go => ipcRenderer.on('go', (_event, page) => go(page))
})
