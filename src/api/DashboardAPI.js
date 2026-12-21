// API service for dashboard data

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
