import { tr } from '../../shared/i18n'
import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { withoutBlock } from '../../shared/blocks'
import { tasksOnDay } from '../../shared/tasks'
import { capitalize, dayAndMonth, monthAndYear, shortDate, shortWeekday, time, weekday } from '../format'
import { useDrag } from '../useDrag'
import { Blocks, range } from './Hours.jsx'
import Icon from './Icon.jsx'

const VIEWS = { month: tr('Maand'), week: tr('Week') }
const IN_CELL = 3
const pad = n => String(n).padStart(2, '0')

function Chip({ event, day, onEdit, grab }) {
  const starts = !event.allDay && dayKey(new Date(event.start)) === day
  const content = (
    <>
      <span>{event.title}</span>
      {starts && <time>{time(event.start)}</time>}
    </>
  )
  return event.form ? (
    <button className="chip" data-done={event.form.done} data-color={event.color} title={event.title} onClick={() => onEdit(event)} {...grab('event', event)}>
      {content}
    </button>
  ) : (
    <div className="chip" data-color={event.color} title={event.title}>
      {content}
    </div>
  )
}

const TaskChip = ({ task, onTask, grab }) => (
  <button className="chip todo-chip" title={tr('Taak: {0}', task.title)} onClick={() => onTask(task)} {...grab('task', task)}>
    <span>{task.title}</span>
  </button>
)

// De grote kalender op de volledige pagina van de agenda: een maand of een week met uren.
export default function Calendar({ events, tasks, day, now, prefs, onDay, onMonth, onView, onNew, onEdit, onTask, onMove }) {
  const { grab, target, over } = useDrag({ duration: prefs.duration, onMove })
  const today = dayKey(now)
  const view = prefs.calendarView
  // Wat bleef liggen, staat al bij vandaag.
  const openTasks = key => (key < today ? [] : withoutBlock(tasksOnDay(tasks, key, today).filter(t => !t.done), eventsOnDay(events, key)))
  const monday = mondayOf(day)
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const title =
    view === 'month' ? capitalize(monthAndYear(fromKey(day))) : tr('{0} tot {1}', shortDate(fromKey(week[0])), shortDate(fromKey(week[6])))
  const step = direction => (view === 'month' ? onMonth(direction) : onDay(addDays(day, 7 * direction)))
  const unit = view === 'month' ? tr('maand') : tr('week')
  const label = key => `${weekday(fromKey(key))} ${dayAndMonth(fromKey(key))}`

  const month = () => {
    const start = mondayOf(`${day.slice(0, 8)}01`)
    const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
    // Een laatste rij die helemaal in de volgende maand valt, is niet nodig.
    const rows = [0, 1, 2, 3, 4, 5].filter(r => r === 0 || cells[r * 7].slice(0, 7) === day.slice(0, 7))
    return (
      <div className="month-grid" style={{ gridTemplateRows: `auto repeat(${rows.length}, minmax(7.2rem, 1fr))` }}>
        {week.map(key => (
          <span className="month-head" key={key}>
            {shortWeekday(fromKey(key))}
          </span>
        ))}
        {cells.slice(0, rows.length * 7).map(key => {
          const chips = [
            ...eventsOnDay(events, key).map(e => <Chip key={e.key} event={e} day={key} onEdit={onEdit} grab={grab} />),
            ...openTasks(key).map(t => <TaskChip key={t.id} task={t} onTask={onTask} grab={grab} />)
          ]
          const shown = chips.length > IN_CELL ? IN_CELL - 1 : IN_CELL
          const classes = ['cell', key === today && 'today', key.slice(0, 7) !== day.slice(0, 7) && 'other', key === day && 'picked', over?.day === key && 'over']
          return (
            <div key={key} className={classes.filter(Boolean).join(' ')} onClick={e => e.target === e.currentTarget && onDay(key)} {...target(key)}>
              <header>
                <button aria-label={label(key)} aria-current={key === day ? 'date' : undefined} onClick={() => onDay(key)}>
                  {fromKey(key).getDate()}
                </button>
                <button className="cell-add" aria-label={tr('Afspraak op {0}', label(key))} title={tr('Nieuwe afspraak')} onClick={() => onNew({ date: key })}>
                  <Icon name="plus" />
                </button>
              </header>
              {chips.slice(0, shown)}
              {chips.length > shown && (
                <button className="more" onClick={() => onDay(key)}>
                  {tr('Nog {0}', chips.length - shown)}
                </button>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  const hours = () => {
    const timed = week.map(key => eventsOnDay(events, key).filter(e => !e.allDay))
    const [first, last] = range(timed.map((list, i) => [list, week[i]]), prefs.dayStart, prefs.dayEnd)
    const slots = Array.from({ length: last - first }, (_, i) => first + i)
    return (
      <div className="week-grid" style={{ '--rows': slots.length }}>
        <div className="week-top">
          <span />
          {week.map(key => (
            <div key={key} className={key === today ? 'today' : undefined}>
              <button aria-label={label(key)} aria-current={key === day ? 'date' : undefined} onClick={() => onDay(key)}>
                {shortWeekday(fromKey(key))} <b>{fromKey(key).getDate()}</b>
              </button>
              {eventsOnDay(events, key).filter(e => e.allDay).map(e => <Chip key={e.key} event={e} day={key} onEdit={onEdit} grab={grab} />)}
              {openTasks(key).map(t => <TaskChip key={t.id} task={t} onTask={onTask} grab={grab} />)}
            </div>
          ))}
        </div>
        <div className="week-hours">
          <div>
            {slots.map(h => (
              <span className="slot" key={h}>
                {pad(h)}:00
              </span>
            ))}
          </div>
          {week.map((key, i) => (
            <div key={key} className="week-column" {...target(key, [first, last])}>
              {slots.map(h => (
                <button
                  key={h}
                  className="slot"
                  tabIndex={-1}
                  aria-label={tr('Afspraak op {0} om {1}:00', label(key), pad(h))}
                  onClick={() => onNew({ date: key, start: `${pad(h)}:00` })}
                />
              ))}
              <Blocks events={timed[i]} day={key} now={now} first={first} last={last} onEdit={onEdit} grab={grab} over={over?.day === key ? over : null} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <section className="panel calendar" aria-label={tr('Kalender')}>
      <div className="month">
        <h2>{title}</h2>
        {day !== today && (
          <button className="text" onClick={() => onDay(today)}>
            {tr('Vandaag')}
          </button>
        )}
        <div className="segments" role="group" aria-label={tr('Kalender tonen als')}>
          {Object.entries(VIEWS).map(([key, name]) => (
            <button key={key} aria-pressed={view === key} onClick={() => onView(key)}>
              {name}
            </button>
          ))}
        </div>
        <button className="round" onClick={() => step(-1)} aria-label={tr('Kalender: vorige {0}', unit)}>
          <Icon name="left" />
        </button>
        <button className="round" onClick={() => step(1)} aria-label={tr('Kalender: volgende {0}', unit)}>
          <Icon name="right" />
        </button>
      </div>
      {view === 'month' ? month() : hours()}
    </section>
  )
}
