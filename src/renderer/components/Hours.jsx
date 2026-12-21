import { useEffect, useRef } from 'react'
import { dayKey, fromKey } from '../../shared/dates'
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

export default function Hours({ events, day, now, dayStart, dayEnd, onNew, onEdit }) {
  const midnight = fromKey(day).getTime()
  const hour = ms => Math.min(24, Math.max(0, (ms - midnight) / 3600000))
  const items = events.map(event => {
    const from = hour(event.start)
    return { event, from, to: Math.max(hour(event.end), from + 0.5) } // een halfuur blijft leesbaar
  })
  const first = Math.floor(Math.min(dayStart, ...items.map(i => i.from)))
  const last = Math.min(24, Math.ceil(Math.max(dayEnd, first + 1, ...items.map(i => i.to))))
  const isToday = dayKey(now) === day
  const current = hour(now.getTime())

  const line = useRef(null)
  useEffect(() => {
    line.current?.scrollIntoView({ block: 'nearest' })
  }, [day])

  return (
    <div className="hours" style={{ '--rows': last - first }}>
      {Array.from({ length: last - first }, (_, i) => first + i).map(h => (
        <button key={h} className="hour" aria-label={`Afspraak om ${pad(h)}:00`} onClick={() => onNew(`${pad(h)}:00`)}>
          <span>{pad(h)}:00</span>
        </button>
      ))}
      <div className="hours-events">
        {columns(items).map(({ event, from, to, column, width }) => {
          const Tag = event.form ? 'button' : 'div'
          return (
            <Tag
              key={event.key}
              className={to - from < 0.75 ? 'block short' : 'block'}
              data-color={event.color}
              style={{
                '--from': from - first,
                '--length': Math.min(to, last) - from,
                left: `${(column / width) * 100}%`,
                width: `${100 / width}%`
              }}
              onClick={event.form ? () => onEdit(event) : undefined}
            >
              <b>{event.title}</b>
              <span>
                {time(event.start)}
                {event.location && ` · ${event.location}`}
              </span>
            </Tag>
          )
        })}
        {isToday && current >= first && current <= last && (
          <i ref={line} className="hours-now" style={{ '--from': current - first }} />
        )}
      </div>
    </div>
  )
}
