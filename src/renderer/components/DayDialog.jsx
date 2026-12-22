import { tr } from '../../shared/i18n'
import { useEffect, useState } from 'react'
import { addDays, eventsOnDay } from '../../shared/dates'
import { MAX_PICKS, applyPlan, budget, leftovers, parkedOn, planDays, planned } from '../../shared/dayplan'
import { duration, total } from '../../shared/focus'
import { parseQuick } from '../../shared/quick'
import { studyLate } from '../../shared/studyplan'
import { count, shortDay, time } from '../format'
import { useSubject } from '../subjects.jsx'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'

const SHOWN = 6
const ROOM = 0.6 // meer dan dit deel van je vrije tijd vullen lukt zelden

function Leftover({ task, days, value, onChange }) {
  return (
    <li className="row leftover">
      <span className="grow">{task.title}</span>
      <div className="segments" role="group" aria-label={tr('{0}: wanneer?', task.title)}>
        {days
          .filter(([, date]) => date || !task.repeat)
          .map(([label, date]) => (
            <button key={label} type="button" aria-pressed={value === date} onClick={() => onChange(date)}>
              {label}
            </button>
          ))}
      </div>
    </li>
  )
}

function Pick({ task, rank, full, onToggle }) {
  const subject = useSubject(task.subject)
  return (
    <li>
      <button type="button" className="pick" aria-pressed={rank > 0} disabled={full && !rank} onClick={onToggle}>
        <i>{rank || ''}</i>
        <span className="grow">
          {task.title}
          {subject && <small>{subject.name}</small>}
        </span>
        {task.minutes > 0 && <small>{duration(task.minutes)}</small>}
      </button>
    </li>
  )
}

// Terugkijken op de dag: wat er af is, met een rustige zin als het tegenviel.
function LookBack({ tasks, sessions, from }) {
  const done = tasks.filter(t => t.done && t.done >= from)
  const minutes = total(sessions.filter(s => s.day >= from))
  const good = [done.length > 0 && tr('{0} af', count(done.length, 'taak', 'taken')), minutes > 0 && tr('{0} gefocust', duration(minutes))].filter(Boolean)
  return (
    <section className="look-back">
      <p className="big">{good.length > 0 ? good.join(tr(' en ')) : tr('Een rustige dag')}</p>
      {good.length === 0 && <p className="hint">{tr('Niet elke dag loopt zoals gepland. Zet voor morgen iets kleins vooraan.')}</p>}
      {done.length > 0 && (
        <ul>
          {done.slice(0, SHOWN).map(task => (
            <li key={task.id}>
              <Icon name="check" />
              {task.title}
            </li>
          ))}
          {done.length > SHOWN && <li>{tr('en nog {0}', done.length - SHOWN)}</li>}
        </ul>
      )}
    </section>
  )
}

// Je dag plannen ('plan') of afsluiten en morgen klaarzetten ('close').
// `spread` verdeelt studieblokken opnieuw en geeft de verschoven taken terug.
export default function DayDialog({ part, now, tasks: given, events, exams, sessions, prefs, spread, onSave, onEvent, onClose }) {
  const closing = part === 'close'
  const { from, target } = planDays(part, now)
  const [moves, setMoves] = useState({})
  const [added, setAdded] = useState([])
  const [picks, setPicks] = useState(() =>
    planned(given, target, {})
      .filter(t => t.top === target)
      .map(t => t.id)
  )
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [moved, setMoved] = useState([]) // studieblokken die je opnieuw liet verdelen
  const [later, setLater] = useState(null) // wat je net typte en een andere dag kreeg

  const { late: lateStudy, over } = studyLate(given, exams, target)
  const tasks = given.filter(t => !over.includes(t)).map(t => moved.find(m => m.id === t.id) || t)
  const all = [...tasks, ...added]
  const late = leftovers(all, target)
  const parked = closing ? parkedOn(all, from) : []
  const today = planned(all, target, moves)
  const chosen = picks.filter(id => today.some(t => t.id === id))
  const timed = eventsOnDay(events, target).filter(e => !e.allDay && e.end > now)
  const { work, free, guessed } = budget(today, events, target, now.getTime(), prefs)
  const days = [
    [closing ? tr('Morgen') : tr('Vandaag'), target],
    ...(closing ? [] : [[tr('Morgen'), addDays(target, 1)]]),
    [tr('Ooit'), '']
  ]
  const toggle = id => setPicks(chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id])
  // Wat er in het tekstvak staat, telt mee: ook als je meteen op de knop drukt.
  const withText = () => {
    const title = text.trim()
    if (!title) return { extra: added, order: chosen }
    const item = parseQuick(title, { day: target, today: from, duration: prefs.duration }) || { kind: 'task', title, date: target }
    if (item.kind === 'event') return { extra: added, order: chosen, item }
    const id = crypto.randomUUID()
    return {
      extra: [...added, { id, title: item.title, note: '', date: item.date, repeat: item.repeat, done: '', important: false }],
      order: item.date === target && chosen.length < MAX_PICKS ? [...chosen, id] : chosen,
      item
    }
  }
  const add = async () => {
    const { extra, order, item } = withText()
    if (item.kind === 'event' && !(await onEvent(item))) return
    setLater(item.kind === 'event' || item.date !== target ? item : null)
    setAdded(extra)
    setPicks(order)
    setText('')
  }

  // Bleven er meerdere studieblokken liggen, dan krijgen ze meteen een nieuwe dag in plaats van allemaal vandaag.
  useEffect(() => {
    if (lateStudy.length > 1) spread([...new Set(lateStudy.map(t => t.exam))], target).then(setMoved, () => {})
  }, []) // eslint-disable-line

  return (
    <Dialog title={closing ? tr('Je dag afsluiten') : tr('Plan je dag')} onClose={onClose} form="day-form" submit={null} wide>
      <form
        id="day-form"
        className="day-form"
        onSubmit={async event => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          const { extra, order, item } = withText()
          if (item?.kind === 'event' && !(await onEvent(item))) return setBusy(false)
          const changed = applyPlan([...tasks, ...extra], target, { moves, picks: order })
          const rest = [...extra, ...moved].filter(t => !changed.some(c => c.id === t.id))
          if (!(await onSave([...changed, ...rest], { plannedDay: target, ...(closing && { closedDay: from }) }))) setBusy(false)
        }}
      >
        {closing && <LookBack tasks={tasks} sessions={sessions} from={from} />}

        {(late.length > 0 || moved.length > 0) && (
          <section>
            <header className="section-head">
              <h3>{closing ? tr('Nog open') : tr('Bleef liggen')}</h3>
              {!closing && late.length > 2 && (
                <button type="button" className="text" onClick={() => setMoves({ ...moves, ...Object.fromEntries(late.map(t => [t.id, addDays(target, 1)])) })}>
                  {tr('Alles naar morgen')}
                </button>
              )}
            </header>
            <ul className="group">
              {moved.length > 0 && <li className="row">{tr('Opnieuw verdeeld: {0}. Zo blijft je plan haalbaar.', count(moved.length, 'studieblok', 'studieblokken'))}</li>}
              {late.map(task => (
                <Leftover key={task.id} task={task} days={days} value={moves[task.id] ?? target} onChange={date => setMoves({ ...moves, [task.id]: date })} />
              ))}
            </ul>
          </section>
        )}

        {parked.length > 0 && (
          <section>
            <h3>{tr('Vandaag geparkeerd')}</h3>
            <ul className="group">
              {parked.map(task => (
                <Leftover key={task.id} task={task} days={days} value={moves[task.id] ?? ''} onChange={date => setMoves({ ...moves, [task.id]: date })} />
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3>{closing ? tr('Waar begin je morgen mee?') : tr('Waar begin je mee?')}</h3>
          <p className="hint">{tr('Tik op hoogstens drie taken, in de volgorde waarin je ze wilt doen.')}</p>
          <ul className="group">
            {today.map(task => (
              <Pick key={task.id} task={task} rank={chosen.indexOf(task.id) + 1} full={chosen.length === MAX_PICKS} onToggle={() => toggle(task.id)} />
            ))}
            <li className="row">
              <input
                aria-label={tr('Taak toevoegen')}
                placeholder={today.length > 0 ? tr('Nog iets toevoegen') : tr('Wat wil je af krijgen?')}
                value={text}
                maxLength={200}
                enterKeyHint="done"
                onChange={e => setText(e.target.value)}
                onKeyDown={e => {
                  if (e.key !== 'Enter' || !text.trim()) return // een lege regel en Enter bewaart je plan
                  e.preventDefault()
                  add()
                }}
              />
            </li>
          </ul>
          {later && (
            <p className="hint" role="status">
              {later.kind === 'event' ? tr('{0} staat in je agenda: {1} om {2}.', later.title, shortDay(later.date, now), later.start) : tr('{0} staat klaar voor {1}.', later.title, shortDay(later.date, now))}
            </p>
          )}
        </section>

        <section className="budget">
          {timed.length > 0 && (
            <p>
              {timed.slice(0, 3).map(e => (
                <span key={e.key}>
                  <b>{time(e.start)}</b> {e.title}
                </span>
              ))}
              {timed.length > 3 && <span>{tr('en nog {0}', timed.length - 3)}</span>}
            </p>
          )}
          {today.length > 0 && (
            <>
              <span className="meter" aria-hidden="true">
                <i style={{ width: `${Math.min(100, (work / Math.max(free, 1)) * 100)}%` }} />
              </span>
              <p role="status">
                {work <= free && work > free * ROOM ? tr('{0} werk in {1} vrije tijd. Dat is veel: hou ook tijd over voor pauzes en eten.', duration(work), duration(free)) : work > free ? tr('{0} werk in {1} vrije tijd. Schuif iets door, dan blijft het haalbaar.', duration(work), duration(free)) : tr('{0} werk in {1} vrije tijd. Dat past.', duration(work), duration(free))}{' '}
                {guessed && tr('Een taak zonder duur telt als {0}.', duration(prefs.focusMinutes))}
              </p>
            </>
          )}
        </section>

        <button className="start wide" disabled={busy}>
          {closing ? tr('Klaar voor vandaag') : tr('Start je dag')}
        </button>
      </form>
    </Dialog>
  )
}
