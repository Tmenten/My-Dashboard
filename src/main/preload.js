const { contextBridge, ipcRenderer } = require('electron')

const channels = [
  'settings', 'agenda', 'news', 'mail', 'message', 'open',
  'saveEvent', 'deleteEvent',
  'addFeed', 'removeFeed', 'addCalendar', 'removeCalendar',
  'connectMail', 'disconnectMail'
]

contextBridge.exposeInMainWorld(
  'dashboard',
  Object.fromEntries(channels.map(name => [name, input => ipcRenderer.invoke(name, input)]))
)
