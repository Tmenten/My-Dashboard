import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { groupTasks, isLate } from '../../shared/tasks'
import { openLink } from '../api'
import { capitalize, dayAndMonth, monthAndYear, shortDay, shortWeekday, time, when } from '../format'
import Icon from '../components/Icon.jsx'
import { visibleNews } from '../components/News.jsx'
import QuickAdd from '../components/QuickAdd.jsx'
import Loading from './Loading.jsx'
import { SmcWidget } from './smc.jsx'
import { WeatherWidget } from './weather.jsx'

const ROWS = { s: 5, m: 5, l: 12 } // wat niet past, valt weg (zie .widget ul)
const DAYS_AHEAD = 5 // zo ver vooruit is de agenda zeker geladen

// Wat elk soort widget heet en wat erin staat. `section`: het onderdeel dat opent als je op de titel tikt.
export const KINDS = {
  agenda: { title: 'Agenda', icon: 'calendar', about: 'Je volgende afspraken', section: 'agenda', Body: AgendaWidget },
  tasks: { title: 'Taken', icon: 'tasks', about: 'Je open taken, meteen af te vinken', section: 'tasks', Body: TasksWidget },
  mail: { title: 'E-mail', icon: 'mail', about: 'Je nieuwste mails, ongelezen eerst', section: 'mail', Body: MailWidget },
  news: { title: 'Nieuws', icon: 'news', about: 'De laatste koppen', section: 'news', Body: NewsWidget },
  weather: { title: 'Weer', icon: 'partly', about: 'Het weer in een plaats die je kiest', Body: WeatherWidget },
  smc: { title: 'SMC Terminal', icon: 'chart', about: 'Kansen van de scanner en je eigen totalen', Body: SmcWidget },
  link: { title: 'Link', icon: 'link', about: 'Open een site of app met één tik', Body: LinkWidget },
  plan: { title: 'Snel plannen', icon: 'plus', about: 'Typ een afspraak of taak', Body: PlanWidget },
  month: { title: 'Maand', icon: 'calendar', about: 'De hele maand in het klein', section: 'agenda', Body: MonthWidget },
  note: { title: 'Notitie', icon: 'note', about: 'Iets wat je niet wilt vergeten', Body: NoteWidget }
}

const state = (loader, empty) =>
  loader.data === undefined && !loader.error ? <Loading /> : <p>{loader.error ? 'Laden is niet gelukt.' : empty}</p>

// Wat er nu bezig is en wat er komt, vandaag eerst.
function upcoming(events, now, max) {
  const today = dayKey(now)
  const seen = new Set()
  const rows = []
  for (let i = 0; i <= DAYS_AHEAD && rows.length < max; i++) {
    const day = addDays(today, i)
    for (const event of eventsOnDay(events, day)) {
      if (seen.has(event.key) || (!event.allDay && Math.max(event.end, event.start) <= now.getTime())) continue
      seen.add(event.key)
      const hour = event.allDay ? (i === 0 ? 'hele dag' : '') : event.start < now.getTime() ? 'nu' : time(event.start)
      rows.push({ event, label: [i > 0 && shortDay(day, now), hour].filter(Boolean).join(' ') })
    }
  }
  return rows.slice(0, max)
}

function AgendaWidget({ widget, home }) {
  const rows = upcoming(home.agenda.data?.events || [], home.now, ROWS[widget.size])
  if (rows.length === 0) return state(home.agenda, 'Geen afspraken de komende dagen.')
  return (
    <ul>
      {rows.map(({ event, label }) => (
        <li key={event.key} data-color={event.color}>
          <button onClick={() => (event.form ? home.onEvent(event) : home.onTab('agenda'))}>
            <i className="bar" />
            <span>
              <b>{event.title}</b>
              {widget.size === 's' && <small>{label}</small>}
            </span>
            {widget.size !== 's' && <time>{label}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function TasksWidget({ widget, home }) {
  const today = dayKey(home.now)
  const groups = groupTasks(home.tasks.data || [], today)
  const open = [...groups.today, ...groups.soon, ...groups.someday]
  if (open.length === 0) return state(home.tasks, 'Alles is gedaan.')
  return (
    <ul>
      {open.slice(0, ROWS[widget.size]).map(task => (
        <li key={task.id} className={isLate(task, today) ? 'late' : undefined}>
          <button className="tick" role="checkbox" aria-checked={false} aria-label={`${task.title} klaar`} onClick={() => home.onToggle(task)}>
            <i />
          </button>
          <button onClick={() => home.onTask(task)}>
            <span>
              <b>{task.title}</b>
            </span>
            {widget.size !== 's' && task.date && task.date !== today && <time>{shortDay(task.date, home.now)}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}

const Calm = ({ home }) => <p>Stil tot je sessie klaar is{home.calm.until && ` om ${time(home.calm.until)}`}.</p>

function MailWidget({ widget, home }) {
  const { mail } = home
  if (home.calm) return <Calm home={home} />
  const all = mail.data?.messages || []
  const messages = [...all.filter(m => m.unread), ...all.filter(m => !m.unread)].slice(0, ROWS[widget.size])
  if (mail.data === null && !mail.error) {
    return (
      <p>
        <button className="text" onClick={() => home.onSettings('mail')}>
          E-mail koppelen
        </button>
      </p>
    )
  }
  if (messages.length === 0) return state(mail, 'Je inbox is leeg.')
  return (
    <ul>
      {messages.map(message => (
        <li key={message.uid}>
          <button className={message.unread ? 'unread' : undefined} onClick={() => home.onMessage(message)}>
            <span>
              <b>{message.from}</b>
              <small>{message.subject}</small>
            </span>
            {widget.size !== 's' && <time>{when(message.date, home.now)}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function NewsWidget({ widget, home }) {
  if (home.calm) return <Calm home={home} />
  const { news, prefs, feeds, now } = home
  const items = visibleNews(news.data?.items || [], prefs.newsHide).slice(0, ROWS[widget.size])
  if (feeds.length === 0) {
    return (
      <p>
        <button className="text" onClick={() => home.onSettings('news')}>
          Nieuwssite toevoegen
        </button>
      </p>
    )
  }
  if (items.length === 0) return state(news, 'Geen nieuws.')
  return (
    <ul>
      {items.map(item => (
        <li key={item.link}>
          <a
            href={item.link}
            draggable={false}
            onClick={event => {
              event.preventDefault()
              openLink(item.link)
            }}
          >
            {prefs.newsImages && widget.size !== 's' && item.image && (
              <img src={item.image} alt="" draggable={false} onError={e => e.currentTarget.remove()} />
            )}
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
  )
}

function LinkWidget({ widget }) {
  return (
    <a
      className="link-tile"
      href={widget.url}
      draggable={false}
      onClick={event => {
        event.preventDefault()
        openLink(widget.url)
      }}
    >
      <i>{widget.name.charAt(0).toUpperCase()}</i>
      <span>
        <b>{widget.name}</b>
        <small>{new URL(widget.url).hostname.replace(/^www\./, '')}</small>
      </span>
    </a>
  )
}

function PlanWidget({ home }) {
  const today = dayKey(home.now)
  return (
    <QuickAdd
      label="Afspraak of taak toevoegen"
      placeholder="Bv. tandarts morgen 14u30"
      day={today}
      today={today}
      now={home.now}
      duration={home.prefs.duration}
      onAdd={home.onAdd}
      onDetails={home.onDetails}
    />
  )
}

function MonthWidget({ home }) {
  const today = dayKey(home.now)
  const events = home.agenda.data?.events || []
  const start = mondayOf(`${today.slice(0, 8)}01`)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter(
    (key, i, all) => all[i - (i % 7)].slice(0, 7) <= today.slice(0, 7)
  )
  return (
    <div className="mini-month">
      {days.slice(0, 7).map(key => (
        <span key={key}>{shortWeekday(fromKey(key))}</span>
      ))}
      {days.map(key => {
        const busy = eventsOnDay(events, key).length > 0
        const classes = [key === today && 'today', key.slice(0, 7) !== today.slice(0, 7) && 'other', busy && 'busy']
        return (
          <button key={key} className={classes.filter(Boolean).join(' ')} aria-label={dayAndMonth(fromKey(key))} onClick={() => home.onOpenDay(key)}>
            {fromKey(key).getDate()}
          </button>
        )
      })}
    </div>
  )
}

function NoteWidget({ widget, home }) {
  return (
    <button className="note" onClick={() => home.onConfigure(widget)}>
      {widget.text || <span>Tik om iets te schrijven.</span>}
    </button>
  )
}

// Titel, aantal en plusknop boven een widget.
export function heading(widget, home) {
  const today = dayKey(home.now)
  switch (widget.type) {
    case 'agenda':
      return { onAdd: () => home.onNewEvent(), addLabel: 'Nieuwe afspraak' }
    case 'tasks':
      return { info: (home.tasks.data || []).filter(t => !t.done).length, onAdd: () => home.onTask({ date: today }), addLabel: 'Nieuwe taak' }
    case 'mail':
      return { info: home.calm ? 0 : home.mail.data?.unread }
    case 'month':
      return { title: capitalize(monthAndYear(home.now)) }
    case 'weather':
      return { title: widget.place || 'Weer', onOpen: () => (widget.lat === undefined ? home.onConfigure(widget) : home.onWeather(widget)) }
    case 'smc':
      return { onOpen: () => openLink(widget.url) }
    case 'note':
      return { onOpen: () => home.onConfigure(widget) }
    default:
      return {}
  }
}
