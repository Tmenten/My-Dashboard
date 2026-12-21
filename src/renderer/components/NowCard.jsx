import { eventsOnDay, dayKey } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { currentMoment } from '../../shared/slots'
import { groupTasks } from '../../shared/tasks'
import { time } from '../format'
import { SubjectTag } from '../subjects.jsx'
import Icon from './Icon.jsx'

// Je dag als één lijn: afspraken en focustijd erop, en een stip op het uur dat het nu is.
function DayLine({ events, sessions, now, from, to }) {
  const start = new Date(now).setHours(from, 0, 0, 0)
  const length = (to - from) * 3600000
  const at = ms => Math.min(100, Math.max(0, ((ms - start) / length) * 100))
  const bar = (key, a, b, props) => {
    const [left, right] = [at(a), at(b)]
    return right > left ? <i key={key} style={{ left: `${left}%`, width: `${right - left}%` }} {...props} /> : null
  }
  return (
    <div className="day-line" aria-hidden="true">
      <span className="day-track">
        {events.map(e => bar(e.key, e.start, e.end, { className: 'day-event', 'data-color': e.color }))}
        {sessions.map(s => bar(s.start, s.start, s.start + s.minutes * 60000, { className: 'day-focus' }))}
        <b style={{ left: `${at(now.getTime())}%` }} />
      </span>
      <small>{from}:00</small>
      <small>{to}:00</small>
    </div>
  )
}

// Bovenaan Home: waar je nu in zit, en wat je het best eerst doet.
export default function NowCard({ agenda, tasks, sessions, focus, prefs, now, onStart, onChoose, onOpen, onNewTask }) {
  const today = dayKey(now)
  const events = eventsOnDay(agenda.data?.events || [], today).filter(e => !e.allDay)
  const { busy, next } = currentMoment(events, now.getTime())
  const task = groupTasks(tasks.data || [], today).today[0]
  const free = next ? Math.round((next.start - now) / 60000) : 0
  const minutes = task?.minutes || prefs.focusMinutes
  const { timer } = focus

  let title
  let detail
  if (busy) {
    title = busy.title
    detail = `Nog tot ${time(busy.end)}${next ? `, daarna ${next.title} om ${time(next.start)}` : ''}`
  } else if (next && now.getHours() < 6) {
    title = `Je dag begint om ${time(next.start)}`
    detail = next.title
  } else if (next) {
    title = free < 60 ? `Nog ${free} min vrij` : `${duration(free)} vrij`
    detail = `Om ${time(next.start)}: ${next.title}`
  } else {
    title = 'Geen afspraken meer'
    detail = 'De rest van de dag is aan jou.'
  }

  return (
    <section className="now-card" aria-label="Nu">
      <div className="now-moment">
        <h2>{agenda.data ? title : 'Je dag laden'}</h2>
        {agenda.data && <p>{detail}</p>}
      </div>
      <DayLine events={events} sessions={sessions.filter(s => s.day === today)} now={now} from={prefs.dayStart} to={prefs.dayEnd} />
      <div className="now-next">
        {timer ? (
          <>
            <div>
              <small>{timer.phase === 'done' ? 'Net afgerond' : timer.phase === 'break' ? 'Je hebt pauze' : 'Je werkt aan'}</small>
              <strong>{timer.phase === 'break' || (timer.phase === 'done' && timer.was === 'break') ? 'Pauze' : timer.title || 'Focus'}</strong>
            </div>
            <button className="start" onClick={onOpen}>
              Openen
            </button>
          </>
        ) : task ? (
          <>
            <button className="now-task" onClick={onChoose} title="Iets anders kiezen">
              <small>{task.subject ? <SubjectTag id={task.subject} /> : 'Begin met'}</small>
              <strong>{task.title}</strong>
            </button>
            <button className="start" onClick={() => onStart(task, minutes)}>
              <Icon name="play" />
              {duration(minutes)}
            </button>
          </>
        ) : (
          <>
            <div>
              <small>Vandaag</small>
              <strong>{tasks.data?.some(t => t.done === today) ? 'Alles is klaar. Goed gedaan.' : 'Wat wil je vandaag af krijgen?'}</strong>
            </div>
            <button className="start" onClick={onNewTask}>
              <Icon name="plus" />
              Taak
            </button>
          </>
        )}
      </div>
      <p className="now-goal">
        <span style={{ '--part': Math.min(1, focus.today / prefs.dailyGoal) }} aria-hidden="true" />
        {focus.today >= prefs.dailyGoal ? `Dagdoel gehaald: ${duration(focus.today)} gefocust` : `${duration(focus.today)} van ${duration(prefs.dailyGoal)} gefocust`}
      </p>
    </section>
  )
}
