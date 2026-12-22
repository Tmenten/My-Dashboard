import { tr } from '../../shared/i18n'
import { useEffect, useRef } from 'react'
import { dayKey } from '../../shared/dates'
import { time } from '../format'

const pad = n => String(n).padStart(2, '0')

// Verdeelt overlappende afspraken over kolommen naast elkaar.
function columns(items) {
  const placed = []
  let cluster = []
  let clusterEnd = 0
  const close = () => {
    const width = Math.max(0, ...cluster.map(i => i.column + 1))
    cluster.forEach(i => placed.push({ ...i, width }))
    cluster = []
  }
  for (const item of [...items].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (item.from >= clusterEnd) close()
    let column = 0
    while (cluster.some(i => i.column === column && i.to > item.from)) column++
    cluster.push({ ...item, column })
    clusterEnd = Math.max(clusterEnd, item.to)
  }
  close()
  return placed
}

// Het uur op de klok. Zo klopt het ook op de dag dat de klok verspringt.
export function hourOf(ms, day) {
  const at = new Date(ms)
  const key = dayKey(at)
  if (key !== day) return key < day ? 0 : 24
  return at.getHours() + at.getMinutes() / 60
}
const place = (events, day) =>
  events.map(event => {
    const from = hourOf(event.start, day)
    return { event, from, to: Math.max(hourOf(event.end, day), from + 0.5) } // een halfuur blijft leesbaar
  })

// Van welk tot welk uur er getoond wordt, voor een lijst van [afspraken, dag].
export function range(days, dayStart, dayEnd) {
  const items = days.flatMap(([events, day]) => place(events, day))
  const first = Math.floor(Math.min(dayStart, ...items.map(i => i.from)))
  return [first, Math.min(24, Math.ceil(Math.max(dayEnd, first + 1, ...items.map(i => i.to))))]
}

// De afspraken van één dag als blokken, met een streep op het huidige uur.
export function Blocks({ events, day, now, first, last, onEdit, grab = () => ({}), over }) {
  const current = hourOf(now.getTime(), day)
  const line = useRef(null)
  useEffect(() => {
    line.current?.scrollIntoView({ block: 'nearest' })
  }, [day])
  return (
    <div className="hours-events">
      {columns(place(events, day)).map(({ event, from, to, column, width }) => {
        const Tag = event.form ? 'button' : 'div'
        return (
          <Tag
            key={event.key}
            className={to - from < 1 ? 'block short' : 'block'}
            data-color={event.color}
            data-done={event.form?.done}
            style={{
              '--from': from - first,
              '--length': Math.min(to, last) - from,
              left: `${(column / width) * 100}%`,
              width: `${100 / width}%`
            }}
            onClick={event.form ? () => onEdit(event) : undefined}
            {...grab('event', event)}
          >
            <b>{event.title}</b>
            <span>
              {time(event.start)}
              {event.location && ` · ${event.location}`}
            </span>
          </Tag>
        )
      })}
      {over && (
        <div className="drop" style={{ '--from': over.from, '--length': over.length }}>
          {over.start}
        </div>
      )}
      {dayKey(now) === day && current >= first && current <= last && (
        <i ref={line} className="hours-now" style={{ '--from': current - first }} />
      )}
    </div>
  )
}

export default function Hours({ events, day, now, dayStart, dayEnd, onNew, onEdit }) {
  const [first, last] = range([[events, day]], dayStart, dayEnd)
  return (
    <div className="hours" style={{ '--rows': last - first }}>
      {Array.from({ length: last - first }, (_, i) => first + i).map(h => (
        <button key={h} className="hour" tabIndex={-1} aria-label={tr('Afspraak om {0}:00', pad(h))} onClick={() => onNew(`${pad(h)}:00`)}>
          <span>{pad(h)}:00</span>
        </button>
      ))}
      <Blocks events={events} day={day} now={now} first={first} last={last} onEdit={onEdit} />
    </div>
  )
}
