import { tr } from '../../shared/i18n'
import { dayKey, eventsOnDay } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { tasksOnDay } from '../../shared/tasks'
import { count, time } from '../format'

function until(ms) {
  return tr('over {0}', duration(Math.max(1, Math.round(ms / 60000))))
}

export const greeting = hour => (hour < 6 ? tr('Goedenacht') : hour < 12 ? tr('Goedemorgen') : hour < 18 ? tr('Goedemiddag') : tr('Goedenavond'))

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
        {total + open === 0 ? tr('Deze dag is nog vrij.') : tr('{0} en {1}.', count(total, 'afspraak', 'afspraken'), count(open, 'taak', 'taken'))}
      </p>
    )
  }

  const current = timed.find(e => e.start <= ms && e.end > ms)
  const next = timed.find(e => e.start > ms)
  const left = [open > 0 && count(open, 'taak', 'taken'), unread > 0 && count(unread, 'ongelezen mail', 'ongelezen mails')]
  const rest = left.filter(Boolean).join(tr(' en '))
  return (
    <p className="brief">
      {name && `${greeting(now.getHours())} ${name}. `}
      {current && (
        <>
          {tr('Nu')} <b>{current.title}</b> {tr('tot {0}.', time(current.end))}{' '}
        </>
      )}
      {next ? (
        <>
          {current ? tr('Daarna') : tr('Straks')} <b>{next.title}</b> {tr('om {0}, {1}.', time(next.start), until(next.start - ms))}{' '}
        </>
      ) : (
        !current && tr('Geen afspraken meer vandaag. ')
      )}
      {rest && tr('Nog {0}.', rest)}
    </p>
  )
}
