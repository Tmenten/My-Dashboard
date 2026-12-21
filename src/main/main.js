// Main process for Electron application
const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')

// Create the main window
function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  })

  // Load the renderer
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))

  // Open DevTools
  mainWindow.webContents.openDevTools()
}

// Handle app ready event
app.whenReady().then(createWindow)

// Quit when all windows are closed
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Handle app activate event
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// IPC handlers for communication with renderer
ipcMain.handle('get-agenda', async () => {
  // In a real app, this would fetch from a real API
  return [
    { id: 1, title: 'Team Meeting', time: '10:00 AM', description: 'Weekly team sync' },
    { id: 2, title: 'Project Review', time: '2:00 PM', description: 'Review project progress' }
  ]
})

ipcMain.handle('get-news', async () => {
  // In a real app, this would fetch from a real API
  return [
    { id: 1, title: 'Latest Tech News', time: '2 hours ago', description: 'New developments in AI' },
    { id: 2, title: 'Company Update', time: '1 day ago', description: 'Quarterly results announcement' }
  ]
})

ipcMain.handle('get-emails', async () => {
  // In a real app, this would fetch from a real API
  return [
    { id: 1, sender: 'john@example.com', subject: 'Meeting Reminder', time: '1 hour ago', read: false },
    { id: 2, sender: 'sarah@example.com', subject: 'Project Update', time: '3 hours ago', read: true }
  ]
})

// Handle window-all-closed event
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Handle app activate event
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})
