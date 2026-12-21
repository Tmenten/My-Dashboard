import { dayKey, eventsOnDay } from '../../shared/dates'
import { tasksOnDay } from '../../shared/tasks'
import { count, time } from '../format'

function until(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000))
  if (minutes < 60) return `over ${minutes} min`
  const hours = Math.floor(minutes / 60)
  return `over ${hours} u${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}

export const greeting = hour => (hour < 6 ? 'Goedenacht' : hour < 12 ? 'Goedemorgen' : hour < 18 ? 'Goedemiddag' : 'Goedenavond')

// De dag in twee zinnen: wat er nu of straks is, en wat er nog openstaat.
export default function Brief({ events, tasks, unread, name, day, now }) {
  const today = dayKey(now)
  const ms = now.getTime()
  const timed = eventsOnDay(events, day).filter(e => !e.allDay)
  const open = tasksOnDay(tasks, day, today).filter(t => !t.done).length

  if (day !== today) {
    const total = eventsOnDay(events, day).length
    return (
      <p className="brief">
        {total + open === 0 ? 'Deze dag is nog vrij.' : `${count(total, 'afspraak', 'afspraken')} en ${count(open, 'taak', 'taken')}.`}
      </p>
    )
  }

  const current = timed.find(e => e.start <= ms && e.end > ms)
  const next = timed.find(e => e.start > ms)
  const left = [open > 0 && count(open, 'taak', 'taken'), unread > 0 && count(unread, 'ongelezen mail', 'ongelezen mails')]
  const rest = left.filter(Boolean).join(' en ')
  return (
    <p className="brief">
      {name && `${greeting(now.getHours())} ${name}. `}
      {current && (
        <>
          Nu <b>{current.title}</b> tot {time(current.end)}.{' '}
        </>
      )}
      {next ? (
        <>
          {current ? 'Daarna' : 'Straks'} <b>{next.title}</b> om {time(next.start)}, {until(next.start - ms)}.{' '}
        </>
      ) : (
        !current && 'Geen afspraken meer vandaag. '
      )}
      {rest && `Nog ${rest}.`}
    </p>
  )
}
