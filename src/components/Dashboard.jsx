import React, { useState, useEffect } from 'react'

const Dashboard = () => {
  const [agenda, setAgenda] = useState([])
  const [news, setNews] = useState([])
  const [emails, setEmails] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Mock data for initial display
  const mockData = {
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

  useEffect(() => {
    // Simulate API call
    const fetchData = async () => {
      try {
        setLoading(true)
        // In a real app, this would be an actual API call
        // const response = await fetch('/api/dashboard')
        // const data = await response.json()
        
        // For now, using mock data
        setTimeout(() => {
          setAgenda(mockData.agenda)
          setNews(mockData.news)
          setEmails(mockData.emails)
          setLoading(false)
        }, 500)
      } catch (err) {
        setError('Failed to fetch dashboard data')
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  if (loading) {
    return (
      <div className="dashboard">
        <h1>Loading Dashboard...</h1>
        <div className="loading">Please wait while we load your data</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="dashboard">
        <h1>Error</h1>
        <p>{error}</p>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>AI Assistant Dashboard</h1>
        <div className="user-info">
          <span>Welcome, User!</span>
        </div>
      </header>

      <main className="dashboard-content">
        <section className="agenda-section">
          <h2>Agenda</h2>
          <ul id="agenda-list" className="agenda-list">
            {agenda.map(item => (
              <li key={item.id} className="agenda-item">
                <h3>{item.title}</h3>
                <p><strong>Time:</strong> {item.time}</p>
                <p><strong>Location:</strong> {item.location}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="news-section">
          <h2>News</h2>
          <ul id="news-list" className="news-list">
            {news.map(item => (
              <li key={item.id} className="news-item">
                <h3><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a></h3>
                <p><strong>Source:</strong> {item.source}</p>
                <p><strong>Time:</strong> {item.time}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="emails-section">
          <h2>Emails</h2>
          <ul id="emails-list" className="emails-list">
            {emails.map(email => (
              <li key={email.id} className={`email-item ${email.unread ? 'unread' : 'read'}`}>
                <h3>{email.subject}</h3>
                <p><strong>From:</strong> {email.sender}</p>
                <p><strong>Time:</strong> {email.time}</p>
                <p>{email.content}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="dashboard-footer">
        <p>AI Assistant Dashboard &copy; {new Date().getFullYear()}</p>
      </footer>
    </div>
  )
}

export default Dashboard