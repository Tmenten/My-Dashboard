const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { exec } = require('child_process')

// Keep a global reference of the window object, if you don't, the window will
// be closed automatically when the JavaScript object is garbage collected.
let mainWindow

function createWindow () {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    }
  })

  // and load the index.html of the app.
  mainWindow.loadFile('src/renderer/index.html')

  // Open the DevTools.
  // mainWindow.webContents.openDevTools()

  // Emitted when the window is closed.
  mainWindow.on('closed', function () {
    // Dereference the window object, usually you would store windows
    // in an array if your app supports multi windows, this is the time
    // when you should delete the corresponding element.
    mainWindow = null
  })
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
app.on('ready', createWindow)

// Quit when all windows are closed.
app.on('window-all-closed', function () {
  // On OS X it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', function () {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (mainWindow === null) {
    createWindow()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here

// Handle IPC messages from renderer process
ipcMain.handle('get-dashboard-data', async () => {
  try {
    // This would normally call the API service
    // For now, we return mock data
    return {
      agenda: [
        { id: 1, title: 'Team Meeting', time: '10:00 AM', location: 'Conference Room A' },
        { id: 2, title: 'Client Call', time: '2:30 PM', location: 'Zoom' },
        { id: 3, title: 'Project Review', time: '4:00 PM', location: 'Virtual Office' }
      ],
      news: [
        { id: 1, title: 'Latest Tech News', source: 'Tech Daily', time: '2 hours ago', url: '#' },
        { id: 2, title: 'Business Updates', source: 'Finance Weekly', time: '1 day ago', url: '#' },
        { id: 3, title: 'Science Breakthrough', source: 'Science Journal', time: '3 days ago', url: '#' }
      ],
      emails: [
        { id: 1, subject: 'Project Update', sender: 'John Doe', time: '5 minutes ago', unread: true, content: 'Please review the latest project updates.' },
        { id: 2, subject: 'Meeting Reminder', sender: 'Jane Smith', time: '1 hour ago', unread: false, content: 'Just a reminder about our meeting tomorrow.' },
        { id: 3, subject: 'Weekly Report', sender: 'Marketing Team', time: '2 days ago', unread: false, content: 'Here is your weekly marketing report.' }
      ]
    }
  } catch (error) {
    console.error('Error getting dashboard data:', error)
    throw error
  }
})

// Handle authentication
ipcMain.handle('authenticate', async (event, service) => {
  try {
    // Mock authentication
    console.log(`Authenticating with ${service}`)
    return { success: true, token: 'mock-token' }
  } catch (error) {
    console.error(`Error authenticating with ${service}:`, error)
    throw error
  }
})