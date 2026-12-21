// Dashboard API service

class DashboardAPI {
  // Mock data for now
  static async getDashboardData() {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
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
        })
      }, 500)
    })
  }

  // Mock authentication
  static async authenticate(service) {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, token: 'mock-token' })
      }, 300)
    })
  }

  // Mock method to get agenda items
  static async getAgenda() {
    return this.getDashboardData().then(data => data.agenda)
  }

  // Mock method to get news
  static async getNews() {
    return this.getDashboardData().then(data => data.news)
  }

  // Mock method to get emails
  static async getEmails() {
    return this.getDashboardData().then(data => data.emails)
  }
}

module.exports = DashboardAPI