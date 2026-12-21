const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('dashboard', {
  call: (name, input) => ipcRenderer.invoke('call', name, input),
  open: url => ipcRenderer.invoke('open', url)
})
