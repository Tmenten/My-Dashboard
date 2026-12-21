// Renderer process for Electron application
const { ipcRenderer } = require('electron')

// Your renderer logic here
console.log('Renderer process started')

// Example of how to communicate with the main process
async function fetchData() {
  try {
    const agenda = await ipcRenderer.invoke('get-agenda')
    const news = await ipcRenderer.invoke('get-news')
    const emails = await ipcRenderer.invoke('get-emails')
    
    console.log('Agenda:', agenda)
    console.log('News:', news)
    console.log('Emails:', emails)
  } catch (error) {
    console.error('Error fetching data:', error)
  }
}

// Fetch data when the page loads
window.addEventListener('DOMContentLoaded', () => {
  fetchData()
})
