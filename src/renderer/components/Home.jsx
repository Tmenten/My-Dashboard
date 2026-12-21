import { addDays, dayKey, eventsOnDay } from '../../shared/dates'
import { groupTasks, isLate } from '../../shared/tasks'
import { openLink } from '../api'
import { shortDay, time, when } from '../format'
import Icon from './Icon.jsx'
import { visibleNews } from './News.jsx'

const ROWS = 3
const DAYS_AHEAD = 5 // zo ver vooruit is de agenda zeker geladen

function Widget({ kind, icon, title, info, wide, onOpen, onAdd, addLabel, children }) {
  return (
    <section className={wide ? 'widget wide' : 'widget'} data-kind={kind}>
      <header>
        <h2>
          <button onClick={onOpen}>
            <Icon name={icon} />
            {title}
            {info && <span>{info}</span>}
          </button>
        </h2>
        {onAdd && (
          <button className="round" aria-label={addLabel} title={addLabel} onClick={onAdd}>
            <Icon name="plus" />
          </button>
        )}
      </header>
      {children}
    </section>
  )
}

// Wat er nu bezig is en wat er komt, vandaag eerst.
function upcoming(events, now) {
  const today = dayKey(now)
  const seen = new Set()
  const rows = []
  for (let i = 0; i <= DAYS_AHEAD && rows.length < ROWS; i++) {
    const day = addDays(today, i)
    for (const event of eventsOnDay(events, day)) {
      if (seen.has(event.key) || (!event.allDay && Math.max(event.end, event.start) <= now.getTime())) continue
      seen.add(event.key)
      const hour = event.allDay ? (i === 0 ? 'hele dag' : '') : event.start < now.getTime() ? 'nu' : time(event.start)
      rows.push({ event, when: [i > 0 && shortDay(day, now), hour].filter(Boolean).join(' ') })
    }
  }
  return rows.slice(0, ROWS)
}

// Alles op één scherm: van elk onderdeel het belangrijkste. Tik op de titel voor de rest.
export default function Home({
  sections, agenda, tasks, news, mail, now, prefs, feeds,
  onTab, onEvent, onNewEvent, onTask, onToggle, onMessage, onSettings
}) {
  const today = dayKey(now)
  const pair = sections.includes('tasks') && sections.includes('mail')
  const state = (loader, empty) => (
    <p>{loader.error ? 'Laden is niet gelukt.' : loader.data === undefined ? 'Laden' : empty}</p>
  )

  const widgets = {
    agenda: () => {
      const rows = upcoming(agenda.data?.events || [], now)
      return (
        <Widget key="agenda" kind="agenda" icon="calendar" title="Agenda" wide onOpen={() => onTab('agenda')} onAdd={onNewEvent} addLabel="Nieuwe afspraak">
          {rows.length > 0 ? (
            <ul>
              {rows.map(({ event, when: label }) => (
                <li key={event.key} data-color={event.color}>
                  <button onClick={() => (event.form ? onEvent(event) : onTab('agenda'))}>
                    <i className="bar" />
                    <span>
                      <b>{event.title}</b>
                    </span>
                    <time>{label}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            state(agenda, 'Geen afspraken de komende dagen.')
          )}
        </Widget>
      )
    },
    tasks: () => {
      const groups = groupTasks(tasks.data || [], today)
      const open = [...groups.today, ...groups.soon, ...groups.someday]
      return (
        <Widget key="tasks" kind="tasks" icon="tasks" title="Taken" info={open.length || ''} wide={!pair} onOpen={() => onTab('tasks')} onAdd={() => onTask({ date: today })} addLabel="Nieuwe taak">
          {open.length > 0 ? (
            <ul>
              {open.slice(0, ROWS).map(task => (
                <li key={task.id} className={isLate(task, today) ? 'late' : undefined}>
                  <button className="tick" role="checkbox" aria-checked={false} aria-label={`${task.title} klaar`} onClick={() => onToggle(task)}>
                    <i />
                  </button>
                  <button onClick={() => onTask(task)}>
                    <span>
                      <b>{task.title}</b>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            state(tasks, 'Alles is gedaan.')
          )}
        </Widget>
      )
    },
    mail: () => {
      const all = mail.data?.messages || []
      const messages = [...all.filter(m => m.unread), ...all.filter(m => !m.unread)].slice(0, ROWS)
      return (
        <Widget key="mail" kind="mail" icon="mail" title="E-mail" info={mail.data?.unread || ''} wide={!pair} onOpen={() => onTab('mail')}>
          {messages.length > 0 ? (
            <ul>
              {messages.map(message => (
                <li key={message.uid}>
                  <button className={message.unread ? 'unread' : undefined} onClick={() => onMessage(message)}>
                    <span>
                      <b>{message.from}</b>
                      <small>{message.subject}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : mail.data === null && !mail.error ? (
            <p>
              <button className="text" onClick={() => onSettings('mail')}>
                E-mail koppelen
              </button>
            </p>
          ) : (
            state(mail, 'Je inbox is leeg.')
          )}
        </Widget>
      )
    },
    news: () => {
      const items = visibleNews(news.data?.items || [], prefs.newsHide).slice(0, ROWS)
      return (
        <Widget key="news" kind="news" icon="news" title="Nieuws" wide onOpen={() => onTab('news')}>
          {items.length > 0 ? (
            <ul>
              {items.map(item => (
                <li key={item.link}>
                  <a
                    href={item.link}
                    onClick={event => {
                      event.preventDefault()
                      openLink(item.link)
                    }}
                  >
                    {prefs.newsImages && item.image && <img src={item.image} alt="" onError={e => e.currentTarget.remove()} />}
                    <span>
                      <b>{item.title}</b>
                      <small>
                        {item.source} {when(item.date, now)}
                      </small>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : feeds.length === 0 ? (
            <p>
              <button className="text" onClick={() => onSettings('news')}>
                Nieuwssite toevoegen
              </button>
            </p>
          ) : (
            state(news, 'Geen nieuws.')
          )}
        </Widget>
      )
    }
  }
  return <div className="widgets">{sections.map(id => widgets[id]())}</div>
}
