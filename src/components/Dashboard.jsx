import React, { useState, useEffect } from 'react';

const Dashboard = () => {
  const [agenda, setAgenda] = useState([]);
  const [news, setNews] = useState([]);
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(true);

  // Mock data for demonstration
  useEffect(() => {
    // Simulate API calls
    setTimeout(() => {
      setAgenda([
        { id: 1, title: 'Team Meeting', time: '10:00 AM', location: 'Conference Room A' },
        { id: 2, title: 'Client Call', time: '2:30 PM', location: 'Zoom' }
      ]);
      
      setNews([
        { id: 1, title: 'Latest Tech News', source: 'Tech Daily', time: '2 hours ago' },
        { id: 2, title: 'Business Updates', source: 'Finance Weekly', time: '1 day ago' }
      ]);
      
      setEmails([
        { id: 1, subject: 'Project Update', sender: 'John Doe', time: '5 minutes ago', unread: true },
        { id: 2, subject: 'Meeting Reminder', sender: 'Jane Smith', time: '1 hour ago', unread: false }
      ]);
      
      setLoading(false);
    }, 1000);
  }, []);

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>AI Assistant Dashboard</h1>
      </header>
      
      <main className="dashboard-content">
        <section className="agenda-section">
          <h2>Today's Agenda</h2>
          <div className="agenda-list">
            {agenda.map(event => (
              <div key={event.id} className="agenda-item">
                <h3>{event.title}</h3>
                <p>{event.time} - {event.location}</p>
              </div>
            ))}
          </div>
        </section>
        
        <section className="news-section">
          <h2>Latest News</h2>
          <div className="news-list">
            {news.map(item => (
              <div key={item.id} className="news-item">
                <h3>{item.title}</h3>
                <p>{item.source} - {item.time}</p>
              </div>
            ))}
          </div>
        </section>
        
        <section className="emails-section">
          <h2>Recent Emails</h2>
          <div className="emails-list">
            {emails.map(email => (
              <div key={email.id} className={`email-item ${email.unread ? 'unread' : ''}`}>
                <h3>{email.subject}</h3>
                <p>{email.sender} - {email.time}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default Dashboard;