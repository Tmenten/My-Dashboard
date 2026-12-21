import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { capitalize, dayAndMonth, monthAndYear, shortWeekday, time, weekday } from '../format'
import Icon from './Icon.jsx'
import Problems from './Problems.jsx'

const COLORS = 5

function hours(event, day) {
  if (event.allDay) return ['hele dag']
  const from = dayKey(new Date(event.start)) === day ? time(event.start) : null
  const to = event.end > event.start && dayKey(new Date(event.end)) === day ? time(event.end) : null
  if (from) return to ? [from, to] : [from]
  return to ? [`tot ${to}`] : ['hele dag']
}

function Event({ event, day, past, color, onEdit }) {
  const [from, to] = hours(event, day)
  const place = [event.location, event.calendar].filter(Boolean).join(', ')
  const content = (
    <>
      <span className="event-text">
        <span className="event-title">{event.title}</span>
        {place && <span className="event-place">{place}</span>}
      </span>
      <span className="event-time">
        {from}
        {to && <span>{to}</span>}
      </span>
    </>
  )
  return (
    <li className={past ? 'event past' : 'event'} data-color={color}>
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
  const calendars = [...new Set(all.map(e => e.calendar).filter(Boolean))].sort()
  const colorOf = e => (e.calendar ? 1 + (calendars.indexOf(e.calendar) % (COLORS - 1)) : 0)
  const isPast = e => !e.allDay && Math.max(e.end, e.start) <= now.getTime()
  const nowIndex = events.findIndex(e => !e.allDay && e.start > now.getTime())

  const rows = events.map(e => (
    <Event key={e.key} event={e} day={day} past={day === today && isPast(e)} color={colorOf(e)} onEdit={onEdit} />
  ))
  if (day === today && events.length > 0) {
    rows.splice(
      nowIndex === -1 ? rows.length : nowIndex,
      0,
      <li className="now" key="now" aria-label={`Het is nu ${time(now)}`}>
        {time(now)}
      </li>
    )
  }

  return (
    <section className="panel agenda" aria-label="Agenda">
      <div className="month">
        <h2>{capitalize(monthAndYear(fromKey(day)))}</h2>
        {day !== today && (
          <button className="text" onClick={() => onDay(today)}>
            Naar vandaag
          </button>
        )}
        <button className="round" onClick={() => onDay(addDays(day, -7))} aria-label="Vorige week">
          <Icon name="left" />
        </button>
        <button className="round" onClick={() => onDay(addDays(day, 7))} aria-label="Volgende week">
          <Icon name="right" />
        </button>
      </div>

      <nav className="week" aria-label="Kies een dag">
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
      </nav>

      <Problems error={error} errors={data?.errors} onRetry={() => reload({ force: true })} />

      {rows.length > 0 ? (
        <ol className="events">{rows}</ol>
      ) : (
        <p className="quiet">{loading && !data ? 'Agenda laden' : 'Geen afspraken op deze dag.'}</p>
      )}

      <button className="add-event glass tinted" onClick={onNew}>
        <Icon name="plus" />
        Afspraak toevoegen
      </button>
    </section>
  )
}
