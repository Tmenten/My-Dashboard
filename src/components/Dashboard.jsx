// Dashboard component
import React, { useState, useEffect } from 'react'

const Dashboard = () => {
  const [agenda, setAgenda] = useState([])
  const [news, setNews] = useState([])
  const [emails, setEmails] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Simulate fetching data
    const fetchData = async () => {
      try {
        // In a real app, this would be actual IPC calls
        // const agendaData = await ipcRenderer.invoke('get-agenda')
        // const newsData = await ipcRenderer.invoke('get-news')
        // const emailsData = await ipcRenderer.invoke('get-emails')
        
        // For now, using mock data
        const agendaData = [
          { id: 1, title: 'Team Meeting', time: '10:00 AM', description: 'Weekly team sync' },
          { id: 2, title: 'Project Review', time: '2:00 PM', description: 'Review project progress' }
        ]
        
        const newsData = [
          { id: 1, title: 'Latest Tech News', time: '2 hours ago', description: 'New developments in AI' },
          { id: 2, title: 'Company Update', time: '1 day ago', description: 'Quarterly results announcement' }
        ]
        
        const emailsData = [
          { id: 1, sender: 'john@example.com', subject: 'Meeting Reminder', time: '1 hour ago', read: false },
          { id: 2, sender: 'sarah@example.com', subject: 'Project Update', time: '3 hours ago', read: true }
        ]
        
        setAgenda(agendaData)
        setNews(newsData)
        setEmails(emailsData)
        setLoading(false)
      } catch (error) {
        console.error('Error fetching data:', error)
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  if (loading) {
    return (
      <div className="dashboard">
        <h1>AI Assistant Dashboard</h1>
        <p>Loading...</p>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <h1>AI Assistant Dashboard</h1>
      
      <div className="section">
        <h2>Agenda</h2>
        <div className="agenda-list">
          {agenda.map(item => (
            <div key={item.id} className="agenda-item">
              <h3>{item.title}</h3>
              <p>{item.time}</p>
              <p>{item.description}</p>
            </div>
          ))}
        </div>
      </div>
      
      <div className="section">
        <h2>News</h2>
        <div className="news-list">
          {news.map(item => (
            <div key={item.id} className="news-item">
              <h3>{item.title}</h3>
              <p>{item.time}</p>
              <p>{item.description}</p>
            </div>
          ))}
        </div>
      </div>
      
      <div className="section">
        <h2>Emails</h2>
        <div className="emails-list">
          {emails.map(item => (
            <div key={item.id} className="email-item">
              <h3>{item.subject}</h3>
              <p>From: {item.sender}</p>
              <p>{item.time}</p>
              <p>{item.read ? 'Read' : 'Unread'}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Dashboard
