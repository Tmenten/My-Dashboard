import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { withoutBlock } from '../../shared/blocks'
import { tasksOnDay } from '../../shared/tasks'
import { capitalize, count, dayAndMonth, dayName, monthAndYear, shortWeekday, time, weekday } from '../format'
import Hours from './Hours.jsx'
import Icon from './Icon.jsx'
import Problems from './Problems.jsx'
import { useTick } from '../useTick'
import QuickAdd from './QuickAdd.jsx'
import TaskRow from './TaskRow.jsx'

const VIEWS = { list: tr('Lijst'), hours: tr('Uren'), week: tr('Week') }

function hours(event, day) {
  if (event.allDay) return [tr('hele dag')]
  const from = dayKey(new Date(event.start)) === day ? time(event.start) : null
  const to = event.end > event.start && dayKey(new Date(event.end)) === day ? time(event.end) : null
  if (from) return to ? [from, to] : [from]
  return to ? [tr('tot {0}', to)] : [tr('hele dag')]
}

// Een blok voor een taak vink je hier meteen af.
function Tick({ task, onToggle }) {
  const { checked, ticked, onClick } = useTick(task, onToggle)
  return (
    <button className="tick" role="checkbox" aria-checked={checked} aria-label={tr('{0} klaar', task.title)} data-ticked={ticked || undefined} onClick={onClick}>
      <i>{checked && <Icon name="check" />}</i>
    </button>
  )
}

function Event({ event, day, past, onEdit, task, onToggle }) {
  const [from, to] = hours(event, day)
  const place = [event.location, event.calendar, event.form?.note?.split('\n')[0]].filter(Boolean).join(' · ')
  const content = (
    <>
      <span className="event-text">
        <span className="event-title">
          {event.title}
          {event.form?.repeat && <Icon name="repeat" />}
        </span>
        {place && <span className="event-place">{place}</span>}
      </span>
      <span className="event-time">
        {from}
        {to && <span>{to}</span>}
      </span>
    </>
  )
  return (
    <li className={past ? 'event past' : 'event'} data-color={event.color} data-done={event.form?.done}>
      {task && <Tick task={task} onToggle={onToggle} />}
      {event.form ? (
        <button onClick={() => onEdit(event)} title={tr('Afspraak wijzigen')}>
          {content}
        </button>
      ) : (
        <div>{content}</div>
      )}
    </li>
  )
}

export const move = (day, months) => {
  const date = fromKey(day)
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0)
  return dayKey(new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate())))
}

export default function Agenda({
  data, error, loading, reload, now, day, prefs, tasks, showTasks, taskActions,
  onDay, onView, onNew, onEdit, onAdd, onDetails, beside
}) {
  const [month, setMonth] = useState(false)
  const today = dayKey(now)
  // Naast de grote kalender is dit alleen de gekozen dag: bladeren en de week staan daar al.
  const view = beside && prefs.agendaView === 'week' ? 'list' : prefs.agendaView
  const all = data?.events || []
  const events = eventsOnDay(all, day)
  const dayTasks = withoutBlock(tasksOnDay(tasks, day, today), events)
  const firstOfMonth = `${day.slice(0, 8)}01`
  const start = mondayOf(month ? firstOfMonth : day)
  const weeks = month ? Math.ceil((fromKey(move(firstOfMonth, 1)) - fromKey(start)) / 604800000 - 0.01) : 1
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const step = direction => onDay(month ? move(day, direction) : addDays(day, 7 * direction))
  const unit = month ? tr('maand') : tr('week')

  const list = (key, items) => {
    const rows = items.map(e => (
      <Event
        key={e.key}
        event={e}
        day={key}
        past={key === today && !e.allDay && Math.max(e.end, e.start) <= now.getTime()}
        onEdit={onEdit}
        task={e.form?.task && tasks.find(t => t.id === e.form.task)}
        onToggle={taskActions.onToggle}
      />
    ))
    if (key === today && view === 'list') {
      const next = items.findIndex(e => !e.allDay && e.start > now.getTime())
      rows.splice(
        next === -1 ? rows.length : next,
        0,
        <li className="now" key="now" aria-label={tr('Het is nu {0}', time(now))}>
          {time(now)}
        </li>
      )
    }
    return <ol className="events">{rows}</ol>
  }
  const taskList = items =>
    showTasks && items.length > 0 && (
      <ul className="tasks">
        {items.map(task => (
          <TaskRow
            key={task.id}
            task={task}
            now={now}
            today={today}
            {...taskActions}
            onPostpone={day === today && view !== 'week' ? taskActions.onPostpone : undefined}
          />
        ))}
      </ul>
    )
  const quiet = loading && !data ? tr('Agenda laden') : tr('Geen afspraken op deze dag.')

  return (
    <section className="panel agenda" aria-label={tr('Agenda')}>
      {beside ? (
        <h2>{dayName(day, now)}</h2>
      ) : (
        <>
          <div className="month">
            <h2>
              <button aria-expanded={month} title={month ? tr('Toon één week') : tr('Toon de hele maand')} onClick={() => setMonth(!month)}>
                {capitalize(monthAndYear(fromKey(day)))}
                <Icon name="chevron" />
              </button>
            </h2>
            {day !== today && (
              <button className="text" onClick={() => onDay(today)}>
                {tr('Vandaag')}
              </button>
            )}
            <button className="round" onClick={() => step(-1)} aria-label={tr('Vorige {0}', unit)}>
              <Icon name="left" />
            </button>
            <button className="round" onClick={() => step(1)} aria-label={tr('Volgende {0}', unit)}>
              <Icon name="right" />
            </button>
          </div>

          <nav className="week" aria-label={tr('Kies een dag')}>
            {days.map((key, index) => {
              const n = eventsOnDay(all, key).length
              const open = withoutBlock(tasksOnDay(tasks, key, today).filter(t => !t.done), eventsOnDay(all, key)).length
              const classes = ['day', key === today && 'today', month && key.slice(0, 7) !== day.slice(0, 7) && 'other']
              return (
                <button
                  key={key}
                  className={classes.filter(Boolean).join(' ')}
                  aria-current={key === day ? 'date' : undefined}
                  aria-label={`${weekday(fromKey(key))} ${dayAndMonth(fromKey(key))}, ${count(n, 'afspraak', 'afspraken')}, ${count(open, 'taak', 'taken')}`}
                  onClick={() => onDay(key)}
                >
                  {index < 7 && <span>{shortWeekday(fromKey(key))}</span>}
                  <b>{fromKey(key).getDate()}</b>
                  <i className="dots">
                    {n > 0 && <i />}
                    {open > 0 && <i className="ring" />}
                  </i>
                </button>
              )
            })}
          </nav>
        </>
      )}

      <QuickAdd
        label={tr('Afspraak toevoegen')}
        placeholder={tr('Bv. tandarts morgen 14u30')}
        day={day}
        today={today}
        now={now}
        duration={prefs.duration}
        onAdd={onAdd}
        onDetails={onDetails}
      />

      <div className="segments" role="group" aria-label={tr('Weergave')}>
        {Object.entries(VIEWS).filter(([key]) => !beside || key !== 'week').map(([key, label]) => (
          <button key={key} aria-pressed={view === key} onClick={() => onView(key)}>
            {label}
          </button>
        ))}
      </div>

      <Problems error={error} errors={data?.errors} onRetry={() => reload({ force: true })} />

      {view === 'list' && (
        <>
          {events.length > 0 ? list(day, events) : <p className="quiet">{quiet}</p>}
          {showTasks && dayTasks.length > 0 && <h3>{tr('Te doen')}</h3>}
          {taskList(dayTasks)}
        </>
      )}

      {view === 'hours' && (
        <>
          {events.some(e => e.allDay) && list(day, events.filter(e => e.allDay))}
          {taskList(dayTasks.filter(t => !t.done))}
          <Hours
            events={events.filter(e => !e.allDay)}
            day={day}
            now={now}
            dayStart={prefs.dayStart}
            dayEnd={prefs.dayEnd}
            onNew={start => onNew({ date: day, start })}
            onEdit={onEdit}
          />
        </>
      )}

      {view === 'week' &&
        Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i)).map(key => {
          const dayEvents = eventsOnDay(all, key)
          const openTasks = withoutBlock(tasksOnDay(tasks, key, today).filter(t => !t.done), dayEvents)
          return (
            <section className="week-day" key={key}>
              <h3>
                <button
                  onClick={() => {
                    onDay(key)
                    onView('list')
                  }}
                >
                  {dayName(key, now)} <span>{dayAndMonth(fromKey(key))}</span>
                </button>
              </h3>
              {dayEvents.length > 0 && list(key, dayEvents)}
              {taskList(openTasks)}
              {dayEvents.length + openTasks.length === 0 && <p className="free">{tr('Vrij')}</p>}
            </section>
          )
        })}
    </section>
  )
}
