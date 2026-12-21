// Start script to initialize the project
const fs = require('fs')
const path = require('path')

// Create the project structure
const projectStructure = [
  'src/main/main.js',
  'src/renderer/index.html',
  'src/renderer/renderer.js',
  'src/components/Dashboard.jsx',
  'src/api/DashboardAPI.js',
  'src/styles.css'
]

console.log('Initializing AI Assistant Dashboard project...')

// Create directories
fs.mkdirSync('src/main', { recursive: true })
fs.mkdirSync('src/renderer', { recursive: true })
fs.mkdirSync('src/components', { recursive: true })
fs.mkdirSync('src/api', { recursive: true })

// Create files with initial content
projectStructure.forEach(filePath => {
  const fullPath = path.join(__dirname, filePath)
  const dir = path.dirname(fullPath)
  
  // Ensure directory exists
  fs.mkdirSync(dir, { recursive: true })
  
  // Create file with content
  const content = getInitialContent(filePath)
  fs.writeFileSync(fullPath, content)
  console.log(`✅ Created: ${filePath}`)
})

function getInitialContent(filePath) {
  switch (filePath) {
    case 'src/main/main.js':
      return `// Main process for Electron application
const { app, BrowserWindow } = require('electron')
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
`
    
    case 'src/renderer/index.html':
      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>AI Assistant Dashboard</title>
  <link rel="stylesheet" href="../styles.css">
</head>
<body>
  <div id="root"></div>
  
  <!-- Load the renderer script -->
  <script src="renderer.js"></script>
</body>
</html>
`
    
    case 'src/renderer/renderer.js':
      return `// Renderer process for Electron application
const { ipcRenderer } = require('electron')

// Your renderer logic here
console.log('Renderer process started')
`
    
    case 'src/components/Dashboard.jsx':
      return `// Dashboard component
import React from 'react'

const Dashboard = () => {
  return (
    <div className="dashboard">
      <h1>AI Assistant Dashboard</h1>
      <p>Welcome to your personal dashboard</p>
    </div>
  )
}

export default Dashboard
`
    
    case 'src/api/DashboardAPI.js':
      return `// API service for dashboard data

class DashboardAPI {
  // Mock data for agenda
  getAgenda() {
    return [
      { id: 1, title: 'Team Meeting', time: '10:00 AM', description: 'Weekly team sync' },
      { id: 2, title: 'Project Review', time: '2:00 PM', description: 'Review project progress' }
    ]
  }

  // Mock data for news
  getNews() {
    return [
      { id: 1, title: 'Latest Tech News', time: '2 hours ago', description: 'New developments in AI' },
      { id: 2, title: 'Company Update', time: '1 day ago', description: 'Quarterly results announcement' }
    ]
  }

  // Mock data for emails
  getEmails() {
    return [
      { id: 1, sender: 'john@example.com', subject: 'Meeting Reminder', time: '1 hour ago', read: false },
      { id: 2, sender: 'sarah@example.com', subject: 'Project Update', time: '3 hours ago', read: true }
    ]
  }
}

export default DashboardAPI
`
    
    case 'src/styles.css':
      return `/* CSS styles for the dashboard */
body {
  font-family: Arial, sans-serif;
  margin: 0;
  padding: 0;
  background-color: #f5f5f5;
}

.dashboard {
  padding: 20px;
}

h1 {
  color: #333;
}

/* Add more styles as needed */
`
    
    default:
      return ''
  }
}

console.log('Project structure initialized successfully!')
