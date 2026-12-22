import { tr } from '../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import { MINUTE, breakAfter, clock, duration, isRunning, left, spent } from '../../shared/focus'
import { giveBack } from '../focus-place'
import { count, time } from '../format'
import { MAX_ROUND } from '../../shared/cards'
import { HINTS } from '../../shared/studyplan'
import { ambient, unlock } from '../sound'
import { useClock } from '../useFocus'
import Icon from './Icon.jsx'

// Het licht van een werkdag: van een heldere ochtend naar de schemer. [hemel, horizon, grond]
const DAY = [
  [0, '#123a63', '#3a7499', '#0b2338'],
  [0.45, '#0e4a80', '#34759c', '#0a263d'],
  [0.78, '#2b3769', '#a4553c', '#1a1a33'],
  [1, '#0d1231', '#6d3552', '#0b0d22']
]
const REST = [
  [0, '#0c3b3d', '#2f7566', '#082626'],
  [1, '#114a4b', '#3c7a5e', '#0a2d2b']
]
const SOUNDS = { off: tr('Stil'), noise: tr('Ruis'), rain: tr('Regen'), waves: tr('Golven') }
const OPEN_ARC = 90 * 60 * 1000 // een sessie zonder einde loopt in anderhalf uur langs de hemel

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
function between(stops, at) {
  const next = Math.max(1, stops.findIndex(([p]) => p >= at))
  const [a, b] = [stops[next - 1], stops[next]]
  const t = Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])))
  return [1, 2, 3].map(i => {
    const [from, to] = [channels(a[i]), channels(b[i])]
    return `rgb(${from.map((v, c) => Math.round(v + (to[c] - v) * t)).join(' ')})`
  })
}

// De zon volgt een boog van horizon tot horizon. Dat is meteen je voortgang.
const R = 180
const point = p => [200 - R * Math.cos(Math.PI * p), 200 - R * Math.sin(Math.PI * p)]
export function Arc({ progress }) {
  const [x, y] = point(Math.min(1, progress))
  return (
    <svg className="arc" viewBox="0 0 400 212" aria-hidden="true">
      <defs>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffc83d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffc83d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path className="arc-all" d={`M20 200A${R} ${R} 0 0 1 380 200`} />
      <path className="arc-done" d={`M20 200A${R} ${R} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} />
      <circle cx={x} cy={y} r="34" fill="url(#glow)" />
      <circle className="sun" cx={x} cy={y} r="9.5" />
    </svg>
  )
}

// Hoe ver je dag nu staat, onder de tijd die je net werkte.
const goal = (today, wanted) => (today >= wanted ? tr('gewerkt, je dagdoel is gehaald') : tr('gewerkt, nog {0} tot je dagdoel', duration(wanted - today).replaceAll(' ', '\u00a0')))

// Houdt het scherm aan zolang het focusscherm open is en de timer loopt.
function useAwake(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return undefined
    let lock
    let ended = false
    const ask = async () => {
      if (document.hidden) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (ended) lock.release()
      } catch {
        // mag niet of kan niet, bijvoorbeeld bij een bijna lege batterij
      }
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', ask)
      lock?.release().catch(() => {})
    }
  }, [active])
}

// Een gedachte die je afleidt, zet je hier neer. Ze wacht bij je taken onder "Ooit".
function Park({ onPark }) {
  const [text, setText] = useState('')
  const [parked, setParked] = useState(0)
  return (
    <form
      className="park"
      onSubmit={async event => {
        event.preventDefault()
        const title = text.trim()
        if (!title) return
        setText('')
        if (await onPark(title)) setParked(n => n + 1)
        else setText(title)
      }}
    >
      <input
        aria-label={tr('Gedachte parkeren')}
        placeholder={parked ? tr('{0} geparkeerd bij je taken', parked) : tr('Schiet je iets te binnen? Zet het hier.')}
        value={text}
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
        onChange={event => setText(event.target.value)}
      />
      {text.trim() && (
        <button className="round" aria-label={tr('Parkeren')}>
          <Icon name="check" />
        </button>
      )}
    </form>
  )
}

// Na een sessie: afvinken, opschrijven waar je bent gebleven, en kiezen wat er komt.
// `early`: je stopt voor het einde. Dan sluit je af, of je gaat toch verder.
function Finished({ timer, task, prefs, early, questions, onQuestions, onNext, onResume, onFinishTask }) {
  const [done, setDone] = useState(false)
  const [hard, setHard] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const worked = early || timer.was === 'focus'
  const rest = breakAfter(timer.round, prefs, timer.work)
  const head = useRef(null)
  useEffect(() => head.current.focus({ preventScroll: true }), [])
  const choose = async next => {
    setBusy(true)
    if (worked && task && (done || hard || note.trim()) && !(await onFinishTask(task, { done, hard, note: done ? '' : note.trim() }))) return setBusy(false)
    const gone = await onNext(next, done)
    if (!gone) setBusy(false)
    return gone
  }
  // Jezelf testen blijft beter hangen dan herlezen: na een blok kan dat meteen.
  const learned = task?.note.startsWith(HINTS.learn)
  const study = worked && timer.subject && (questions > 0 ? 'quiz' : learned && 'newCards')
  const tick = (checked, set, label) => (
    <button type="button" className="finished-task" role="checkbox" aria-checked={checked} onClick={() => set(!checked)}>
      <span className="tick">
        <i>{checked && <Icon name="check" />}</i>
      </span>
      <span>{label}</span>
    </button>
  )
  return (
    <div className="finished">
      <p ref={head} tabIndex={-1}>{early ? tr('Even afronden, dan pik je het later zo weer op.') : worked ? tr('Mooi. Sta even op, drink iets en kijk in de verte.') : tr('Klaar voor ronde {0}?', timer.round + 1)}</p>
      {worked && task && (
        <div className="finished-list">
          {tick(done, setDone, tr('{0} is af', task.title))}
          {task.exam && tick(hard, setHard, tr('Dit was moeilijk, laat het nog eens terugkomen'))}
        </div>
      )}
      {worked && task && (
        <input
          disabled={done} // blijft op zijn plek, zodat er niets verspringt
          aria-label={tr('Waar ben je gebleven?')}
          placeholder={tr('Waar ben je gebleven? (hoeft niet)')}
          value={note}
          maxLength={200}
          onChange={event => setNote(event.target.value)}
        />
      )}
      {study && (
        <button className="text study-next" disabled={busy} onClick={async () => (await choose('stop')) && onQuestions(study)}>
          <Icon name="cards" />
          {study === 'quiz' ? tr('Test jezelf: {0}', count(Math.min(questions, MAX_ROUND), 'vraag', 'vragen')) : tr('Maak er drie vragen over')}
        </button>
      )}
      <div className="focus-buttons">
        {early ? (
          <>
            <button className="light" disabled={busy} onClick={() => choose('stop')}>
              {tr('Sessie afsluiten')}
            </button>
            <button disabled={busy} onClick={onResume}>
              {tr('Verder werken')}
            </button>
          </>
        ) : (
          <>
            {worked && (
              <button className="light" disabled={busy} onClick={() => choose('break')}>
                {tr('Pauze van {0} min', rest)}
              </button>
            )}
            <button className={worked ? undefined : 'light'} disabled={busy} onClick={() => choose('focus')}>
              {!worked ? tr('Start ronde {0}', timer.round + 1) : done ? tr('Volgende taak') : tr('Nog een ronde')}
            </button>
            <button disabled={busy} onClick={() => choose('stop')}>
              {tr('Klaar voor nu')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default function FocusScreen({ focus, task, prefs, notice, onClose, onPrefs, onNext, onStep, onFinishTask, questions, onQuestions, onPark, onAction, onStop }) {
  const ref = useRef(null)
  const { timer } = focus
  const now = useClock(focus)
  const running = isRunning(timer)
  const [ending, setEnding] = useState(null) // je wilt stoppen voor de tijd om is: de start van die sessie
  const early = ending === timer.startedAt && timer.phase === 'focus'
  const over = timer.phase === 'done' || early
  const rest = left(timer, now)
  const phase = timer.phase === 'done' ? timer.was : timer.phase
  const hint = task?.note.split('\n').filter(Boolean).slice(-2).join(' ') // de studietip, en waar je bent gebleven
  const progress = timer.phase === 'done' ? 1 : timer.length ? 1 - rest / timer.length : Math.min(0.97, spent(timer, now) / OPEN_ARC)
  const [sky, horizon, ground] = between(phase === 'break' ? REST : DAY, progress)
  const sound = running && timer.phase === 'focus' ? prefs.focusSound : 'off'

  useAwake(running)
  useEffect(() => ambient(sound), [sound])
  useEffect(() => () => ambient('off'), [])
  useEffect(() => {
    const opener = document.activeElement
    if (!ref.current.open) ref.current.showModal()
    return () => giveBack(opener)
  }, [])
  // Minder dan een minuut telt niet mee, dan valt er ook niets af te ronden.
  const stop = async () => {
    if (spent(timer, now) < MINUTE) return onStop()
    if (!running || (await onAction('pause'))) setEnding(timer.startedAt)
  }
  const resume = async () => {
    if (await onAction('resume')) setEnding(null)
  }
  const toggle = () => {
    unlock()
    onAction(running ? 'pause' : 'resume')
  }

  return (
    <dialog
      ref={ref}
      className="focus-screen"
      aria-label={phase === 'break' ? tr('Pauze') : tr('Focus')}
      style={{ '--sky': sky, '--horizon': horizon, '--ground': ground }}
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={event => {
        if (event.key !== ' ' || over || event.target.closest('input, button, select')) return
        event.preventDefault()
        toggle()
      }}
    >
      <header>
        <button className="round" aria-label={tr('Focusscherm verkleinen')} title={tr('Verkleinen')} onClick={onClose}>
          <Icon name="chevron" />
        </button>
        <label className="focus-sound">
          <Icon name={prefs.focusSound === 'off' ? 'mute' : 'sound'} />
          <select
            aria-label={tr('Achtergrondgeluid')}
            value={prefs.focusSound}
            onChange={event => {
              unlock()
              onPrefs({ focusSound: event.target.value })
            }}
          >
            {Object.entries(SOUNDS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </header>

      {notice && (
        <p className="focus-notice" role="status">
          {notice}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {timer.phase === 'done' ? (timer.was === 'break' ? tr('Je pauze is voorbij.') : tr('Je sessie is klaar.')) : ''}
      </p>
      <div className="sky">
        <Arc progress={progress} />
        <div className={over && phase === 'focus' ? 'digits worked' : 'digits'} data-long={!over && (timer.length ? rest : spent(timer, now)) >= 3600000}>
          {over ? (
            phase === 'focus' ? (
              <>
                <strong>{duration(Math.max(1, Math.round(spent(timer, now) / MINUTE)))}</strong>
                <span>{goal(focus.today + (early ? spent(timer, now) / MINUTE : 0), prefs.dailyGoal)}</span>
              </>
            ) : (
              <strong>{tr('Uitgerust')}</strong>
            )
          ) : (
            <>
              <strong role="timer" aria-label={timer.length ? tr('Resterende tijd') : tr('Gewerkte tijd')}>
                {timer.length ? clock(rest, false) : clock(spent(timer, now), true)}
              </strong>
              <span>
                {!running ? tr('Gepauzeerd') : timer.length ? tr('tot {0}', time(now + rest)) : tr('gestart om {0}', time(timer.startedAt))}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="ground">
        {over ? (
          <Finished timer={timer} task={task} prefs={prefs} early={early} questions={questions} onQuestions={onQuestions} onNext={(next, done) => (early ? onStop() : onNext(next, done))} onResume={resume} onFinishTask={onFinishTask} />
        ) : (
          <>
            <h2>{timer.phase === 'break' ? tr('Pauze') : timer.title || tr('Focus')}</h2>
            {timer.phase === 'break' && <p>{tr('Laat je scherm even los. Je telefoon ook.')}</p>}
            {timer.phase === 'focus' && hint && <p className="focus-hint">{hint}</p>}
            {timer.phase === 'focus' && task?.steps?.length > 0 && (
              <ul className="focus-steps">
                {task.steps.map((step, index) => (
                  <li key={index}>
                    <button className="tick" role="checkbox" aria-checked={step.done} aria-label={tr('{0} klaar', step.title)} onClick={() => onStep(task, index)}>
                      <i>{step.done && <Icon name="check" />}</i>
                    </button>
                    <span className={step.done ? 'is-done' : undefined}>{step.title}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="focus-buttons">
              {timer.phase === 'break' ? (
                <>
                  <button className="light" onClick={() => onNext('focus')}>
                    {tr('Pauze overslaan')}
                  </button>
                  <button onClick={onStop}>{tr('Klaar voor nu')}</button>
                </>
              ) : (
                <>
                  <button className="light" onClick={toggle}>
                    {running ? tr('Pauzeren') : tr('Verder')}
                  </button>
                  {timer.length > 0 && <button onClick={() => onAction('extend', 5)}>{tr('+5 min')}</button>}
                  <button onClick={stop}>{tr('Stoppen')}</button>
                </>
              )}
            </div>
            {timer.phase === 'focus' && <Park onPark={onPark} />}
          </>
        )}
      </div>
    </dialog>
  )
}

// Loopt er een sessie, dan zie je dat overal. Een tik opent het focusscherm.
export function FocusPill({ focus, onOpen }) {
  const { timer } = focus
  const now = useClock(focus)
  const done = timer.phase === 'done'
  const text = done ? tr('Klaar') : timer.length ? clock(left(timer, now), false) : clock(spent(timer, now), true)
  const rest = (done ? timer.was : timer.phase) === 'break'
  const name = done ? (rest ? tr('Je pauze is voorbij') : tr('Tijd voor pauze')) : rest ? tr('Pauze') : timer.title || tr('Focus')
  useEffect(() => {
    document.title = `${text} ${name}`
  }, [text, name])
  return (
    <button className="focus-pill glass" data-done={done || undefined} aria-label={tr('Focus openen: {0}, {1}', name, text)} onClick={onOpen}>
      <i className={isRunning(timer) ? 'live' : undefined} />
      <b>{text}</b>
      <span>{!isRunning(timer) && !done ? tr('Gepauzeerd') : name}</span>
    </button>
  )
}
