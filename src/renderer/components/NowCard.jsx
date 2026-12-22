import { tr } from '../../shared/i18n'
import { addDays, eventsOnDay, dayKey } from '../../shared/dates'
import { isBlockOf } from '../../shared/blocks'
import { dayPhase } from '../../shared/dayplan'
import { duration } from '../../shared/focus'
import { examNear } from '../../shared/studyplan'
import { currentMoment } from '../../shared/slots'
import { groupTasks } from '../../shared/tasks'
import { count, time } from '../format'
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

const SHORTEST = 10
const together = minutes => duration(minutes).replaceAll(' ', '\u00a0') // breekt niet af tussen getal en eenheid
const LAST_HOUR = 60 // zo lang voor het einde van je dag gaat afronden voor

// Bovenaan Home: waar je nu in zit, en wat je het best eerst doet.
export default function NowCard({ agenda, tasks, exams, onExam, sessions, focus, prefs, now, onStart, onChoose, onOpen, onNewTask, onPlan, behind, onShift }) {
  const today = dayKey(now)
  const events = eventsOnDay(agenda.data?.events || [], today).filter(e => !e.allDay)
  const { busy, next } = currentMoment(events, now.getTime())
  const near = examNear(exams, now)
  // Een examen dat nog niet het eerstvolgende is, staat er apart bij.
  const isShown = [busy, next].some(e => e?.form?.exam === near.today?.id)
  const ahead = near.today ? near.today.start && !isShown && near.today : near.tomorrow
  // Voor een examen begint, stelt de app geen nieuwe leerstof meer voor.
  const open = groupTasks(tasks.data || [], today).today.filter(t => t.exam !== near.today?.id || !t.exam)
  // Staat een taak als afspraak in je agenda, dan is ze nu aan de beurt.
  const task = (busy && open.find(t => isBlockOf(busy, t))) || open[0]
  const inBlock = Boolean(busy && task && isBlockOf(busy, task))
  const free = next ? Math.round((next.start - now) / 60000) : 0
  const toEnd = (new Date(now).setHours(prefs.dayEnd, 0, 0, 0) - now) / 60000
  // Een sessie past in de tijd tot je volgende afspraak of het einde van je dag, in stappen van vijf minuten.
  const limit = inBlock ? Math.floor((busy.end - now) / 300000) * 5 : busy ? Infinity : Math.floor(Math.min(next && !(task && isBlockOf(next, task)) ? free : Infinity, toEnd > 0 ? toEnd : Infinity) / 5) * 5
  const wanted = task?.minutes || prefs.focusMinutes
  const minutes = limit >= SHORTEST ? Math.min(wanted, limit) : wanted
  const { timer } = focus
  // 's Avonds na je dag is afronden belangrijker dan nog een taak beginnen.
  const late = !timer && !busy && dayPhase(now, prefs) === 'evening' && toEnd <= LAST_HOUR

  const phase = dayPhase(now, prefs)
  // Je dag is voorbij: geen startknop meer, wel wat er morgen als eerste komt.
  const resting = !timer && !busy && (phase === 'night' || phase === 'closed')
  if (resting && agenda.data && tasks.data) {
    const night = phase === 'night'
    const day = night ? today : addDays(today, 1)
    const first = eventsOnDay(agenda.data.events, day).find(e => !e.allDay && e.start > now)
    const start = groupTasks(tasks.data, day).today[0]
    const hour = first && time(first.start)
    return (
      <section className="now-card resting" aria-label={tr('Nu')}>
        <div className="now-moment">
          <h2>{night ? tr('Slaap lekker') : tr('Je dag zit erop')}</h2>
          <p>
            {night
              ? first ? tr('Je eerste afspraak is om {0}: {1}', hour, first.title) : tr('Vandaag heb je geen afspraken.')
              : first ? tr('Morgen om {0}: {1}', hour, first.title) : tr('Morgen heb je geen afspraken.')}
          </p>
        </div>
        {start && (
          <div className="now-next">
            <div>
              <small>{night ? tr('Straks begin je met') : tr('Morgen begin je met')}</small>
              <strong>{start.title}</strong>
            </div>
          </div>
        )}
        <Icon name="moon" />
      </section>
    )
  }

  let title
  let detail
  if (near.today && !near.today.start) {
    title = near.today.title
    detail = next ? tr('Vandaag is het zover. Om {0}: {1}', time(next.start), next.title) : tr('Vandaag is het zover. Succes!')
  } else if (busy) {
    title = busy.title
    detail = tr('Nog tot {0}{1}', time(busy.end), next ? tr(', daarna {0} om {1}', next.title, time(next.start)) : '')
  } else if (next && now.getHours() < 6) {
    title = tr('Je dag begint om {0}', time(next.start))
    detail = next.title
  } else if (next) {
    title = free < 60 ? tr('Nog {0} min vrij', free) : tr('{0} vrij', duration(free))
    detail = tr('Om {0}: {1}', time(next.start), next.title)
  } else if (now.getHours() >= prefs.dayEnd) {
    title = tr('Tijd om af te ronden')
    detail = tr('Sluit je dag af, dan kun je hem loslaten.')
  } else if (events.length === 0) {
    title = tr('Geen afspraken vandaag')
    detail = tr('De dag is aan jou.')
  } else {
    title = tr('Geen afspraken meer')
    detail = tr('De rest van de dag is aan jou.')
  }

  return (
    <section className="now-card" aria-label={tr('Nu')}>
      <div className="now-moment">
        <h2>{agenda.data ? title : tr('Je dag laden')}</h2>
        {agenda.data && <p>{detail}</p>}
        {agenda.data && ahead && (
          <button className="now-exam" onClick={() => onExam(ahead)}>
            {ahead === near.today
              ? tr('Vandaag om {0}: {1}', ahead.start, ahead.title)
              : ahead.start ? tr('Morgen om {0}: {1}', ahead.start, ahead.title) : tr('Morgen: {0}', ahead.title)}
          </button>
        )}
      </div>
      <DayLine events={events} sessions={sessions.filter(s => s.day === today)} now={now} from={prefs.dayStart} to={prefs.dayEnd} />
      <div className="now-next">
        {timer ? (
          <>
            <div>
              <small>{timer.phase === 'done' ? tr('Net afgerond') : timer.phase === 'break' ? tr('Je hebt pauze') : tr('Je werkt aan')}</small>
              <strong>{timer.phase === 'break' || (timer.phase === 'done' && timer.was === 'break') ? tr('Pauze') : timer.title || tr('Focus')}</strong>
            </div>
            <button className="start" onClick={onOpen}>
              {tr('Openen')}
            </button>
          </>
        ) : late ? (
          <>
            <div>
              <small>{tr('Vandaag')}</small>
              <strong>{open.length > 0 ? tr('Nog open: {0}', count(open.length, 'taak', 'taken')) : tr('Alles is klaar. Goed gedaan.')}</strong>
            </div>
            <button className="start" onClick={() => onPlan('close')}>
              {tr('Dag afsluiten')}
            </button>
          </>
        ) : task ? (
          <>
            <button className="now-task" onClick={onChoose} title={tr('Iets anders kiezen')}>
              <small>{task.subject ? <SubjectTag id={task.subject} /> : tr('Begin met')}</small>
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
              <small>{tr('Vandaag')}</small>
              <strong>{tasks.data?.some(t => t.done === today) ? tr('Alles is klaar. Goed gedaan.') : tr('Wat wil je vandaag af krijgen?')}</strong>
            </div>
            <button className="start" onClick={onNewTask}>
              <Icon name="plus" />
              {tr('Taak')}
            </button>
          </>
        )}
      </div>
      <div className="now-foot">
        {sessions.length > 0 && (
          <p className="now-goal">
            <span style={{ '--part': Math.min(1, focus.today / prefs.dailyGoal) }} aria-hidden="true" />
            {focus.today >= prefs.dailyGoal ? tr('Dagdoel gehaald: {0} gefocust', duration(focus.today)) : tr('{0} van {1} gefocust', together(focus.today), together(prefs.dailyGoal))}
          </p>
        )}
        {late && task && (
          <button className="now-plan" onClick={() => onStart(task, minutes)}>
            {tr('Toch doorwerken')}
          </button>
        )}
        {!late && behind && (
          <button className="now-plan" onClick={() => onShift(behind)}>
            {tr('Schuif de rest op')}
          </button>
        )}
        {!late && !timer && !behind && (phase === 'morning' || phase === 'evening') && (
          <button className="now-plan" onClick={() => onPlan(phase === 'evening' ? 'close' : 'plan')}>
            {phase === 'evening' ? tr('Dag afsluiten') : tr('Plan je dag')}
          </button>
        )}
      </div>
    </section>
  )
}
