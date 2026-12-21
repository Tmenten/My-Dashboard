const { ipcRenderer } = require('electron')
const path = require('path')

// DOM Elements
const agendaList = document.getElementById('agenda-list')
const newsList = document.getElementById('news-list')
const emailsList = document.getElementById('emails-list')
const loadingIndicator = document.getElementById('loading-indicator')

// Initialize the dashboard
async function initializeDashboard() {
  try {
    // Show loading indicator
    loadingIndicator.style.display = 'block'
    
    // Get dashboard data
    const dashboardData = await ipcRenderer.invoke('get-dashboard-data')
    
    // Populate agenda
    populateAgenda(dashboardData.agenda)
    
    // Populate news
    populateNews(dashboardData.news)
    
    // Populate emails
    populateEmails(dashboardData.emails)
    
    // Hide loading indicator
    loadingIndicator.style.display = 'none'
    
  } catch (error) {
    console.error('Error initializing dashboard:', error)
    // Show error message
    loadingIndicator.innerHTML = '<p>Error loading data. Please try again.</p>'
  }
}

// Populate agenda items
function populateAgenda(agendaItems) {
  agendaList.innerHTML = ''
  agendaItems.forEach(item => {
    const li = document.createElement('li')
    li.className = 'agenda-item'
    li.innerHTML = `
      <h3>${item.title}</h3>
      <p><strong>Time:</strong> ${item.time}</p>
      <p><strong>Location:</strong> ${item.location}</p>
    `
    agendaList.appendChild(li)
  })
}

// Populate news items
function populateNews(newsItems) {
  newsList.innerHTML = ''
  newsItems.forEach(item => {
    const li = document.createElement('li')
    li.className = 'news-item'
    li.innerHTML = `
      <h3><a href="${item.url}" target="_blank">${item.title}</a></h3>
      <p><strong>Source:</strong> ${item.source}</p>
      <p><strong>Time:</strong> ${item.time}</p>
    `
    newsList.appendChild(li)
  })
}

// Populate emails
function populateEmails(emails) {
  emailsList.innerHTML = ''
  emails.forEach(email => {
    const li = document.createElement('li')
    li.className = `email-item ${email.unread ? 'unread' : 'read'}`
    li.innerHTML = `
      <h3>${email.subject}</h3>
      <p><strong>From:</strong> ${email.sender}</p>
      <p><strong>Time:</strong> ${email.time}</p>
      <p>${email.content}</p>
    `
    emailsList.appendChild(li)
  })
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeDashboard)

// Expose functions for testing
window.initializeDashboard = initializeDashboard
window.populateAgenda = populateAgenda
window.populateNews = populateNews
window.populateEmails = populateEmails