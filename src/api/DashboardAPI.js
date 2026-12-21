// Mock API service for dashboard data

class DashboardAPI {
  // Mock method to get agenda data
  static async getAgenda() {
    // In a real implementation, this would call a backend service
    // or directly access Google Calendar API
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          { id: 1, title: 'Team Meeting', time: '10:00 AM', location: 'Conference Room A' },
          { id: 2, title: 'Client Call', time: '2:30 PM', location: 'Zoom' },
          { id: 3, title: 'Project Review', time: '4:00 PM', location: 'Virtual Office' }
        ]);
      }, 500);
    });
  }

  // Mock method to get news data
  static async getNews() {
    // In a real implementation, this would fetch from RSS feeds
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          { id: 1, title: 'Latest Tech News', source: 'Tech Daily', time: '2 hours ago', url: '#' },
          { id: 2, title: 'Business Updates', source: 'Finance Weekly', time: '1 day ago', url: '#' },
          { id: 3, title: 'Science Breakthrough', source: 'Science Journal', time: '3 days ago', url: '#' }
        ]);
      }, 500);
    });
  }

  // Mock method to get emails
  static async getEmails() {
    // In a real implementation, this would call Gmail API
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve([
          { id: 1, subject: 'Project Update', sender: 'John Doe', time: '5 minutes ago', unread: true, content: 'Please review the latest project updates.' },
          { id: 2, subject: 'Meeting Reminder', sender: 'Jane Smith', time: '1 hour ago', unread: false, content: 'Just a reminder about our meeting tomorrow.' },
          { id: 3, subject: 'Weekly Report', sender: 'Marketing Team', time: '2 days ago', unread: false, content: 'Here is your weekly marketing report.' }
        ]);
      }, 500);
    });
  }

  // Method to fetch all data
  static async fetchAllData() {
    try {
      const [agenda, news, emails] = await Promise.all([
        this.getAgenda(),
        this.getNews(),
        this.getEmails()
      ]);
      
      return { agenda, news, emails };
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      throw error;
    }
  }
}

export default DashboardAPI;