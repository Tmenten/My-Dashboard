import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { capitalize, dayAndMonth, dayName, shortWeekday, time, weekday } from '../format'
import Problems from './Problems.jsx'

function hours(event, day) {
  if (event.allDay) return 'Hele dag'
  const from = dayKey(new Date(event.start)) === day ? time(event.start) : null
  const to = event.end > event.start && dayKey(new Date(event.end)) === day ? time(event.end) : null
  if (from && to) return `${from} tot ${to}`
  if (from) return from
  return to ? `Tot ${to}` : 'Hele dag'
}

function Event({ event, day, past, onEdit }) {
  const content = (
    <>
      <span className="event-time">{hours(event, day)}</span>
      <span className="event-title">{event.title}</span>
      {(event.location || event.calendar) && (
        <span className="event-place">{[event.location, event.calendar].filter(Boolean).join(', ')}</span>
      )}
    </>
  )
  return (
    <li className={past ? 'event past' : 'event'}>
      {event.form ? (
        <button onClick={() => onEdit(event.form)} title="Afspraak wijzigen">
          {content}
        </button>
      ) : (
        <div>{content}</div>
      )}
    </li>
  )
}

export default function Agenda({ data, error, loading, reload, now, day, onDay, onNew, onEdit }) {
  const today = dayKey(now)
  const monday = mondayOf(day)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const all = data?.events || []
  const events = eventsOnDay(all, day)
  const isPast = e => !e.allDay && Math.max(e.end, e.start) <= now.getTime()
  const nowIndex = events.findIndex(e => !e.allDay && e.start > now.getTime())
  const nowLine = (
    <li className="now" key="now" aria-label={`Het is nu ${time(now)}`}>
      <span>{time(now)}</span>
    </li>
  )

  const rows = events.map(e => (
    <Event key={e.key} event={e} day={day} past={day === today && isPast(e)} onEdit={onEdit} />
  ))
  if (day === today && events.length > 0) rows.splice(nowIndex === -1 ? rows.length : nowIndex, 0, nowLine)

  return (
    <section className="agenda" aria-label="Agenda">
      <header>
        <h1>
          <span className="day-name">{dayName(day, now)}</span>
          <span className="day-date">
            {capitalize(`${weekday(fromKey(day))} ${dayAndMonth(fromKey(day))}`)}
          </span>
        </h1>
      </header>

      <nav className="week" aria-label="Kies een dag">
        <button className="step" onClick={() => onDay(addDays(day, -7))} aria-label="Vorige week">
          ‹
        </button>
        {week.map(key => {
          const count = eventsOnDay(all, key).length
          return (
            <button
              key={key}
              className={key === today ? 'day today' : 'day'}
              aria-current={key === day ? 'date' : undefined}
              aria-label={`${weekday(fromKey(key))} ${dayAndMonth(fromKey(key))}, ${count} ${count === 1 ? 'afspraak' : 'afspraken'}`}
              onClick={() => onDay(key)}
            >
              <span>{shortWeekday(fromKey(key))}</span>
              <b>{fromKey(key).getDate()}</b>
              <i className={count ? 'dot' : 'dot none'} />
            </button>
          )
        })}
        <button className="step" onClick={() => onDay(addDays(day, 7))} aria-label="Volgende week">
          ›
        </button>
      </nav>

      <div className="agenda-actions">
        <button className="primary" onClick={onNew}>
          Afspraak toevoegen
        </button>
        {day !== today && <button onClick={() => onDay(today)}>Naar vandaag</button>}
      </div>

      <Problems error={error} errors={data?.errors} onRetry={() => reload({ force: true })} />

      {rows.length > 0 ? (
        <ol className="events">{rows}</ol>
      ) : (
        <p className="quiet">{loading ? 'Agenda laden' : 'Geen afspraken op deze dag.'}</p>
      )}
    </section>
  )
}
