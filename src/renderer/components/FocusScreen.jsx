import { tr } from '../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import { breakAfter, clock, duration, isRunning, left, spent } from '../../shared/focus'
import { time } from '../format'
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
function Finished({ timer, task, prefs, onNext, onFinishTask }) {
  const [done, setDone] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const worked = timer.was === 'focus'
  const rest = breakAfter(timer.round, prefs)
  const choose = async next => {
    setBusy(true)
    if (worked && task && (done || note.trim()) && !(await onFinishTask(task, { done, note: note.trim() }))) return setBusy(false)
    if (!(await onNext(next, done))) setBusy(false)
  }
  return (
    <div className="finished">
      <h2>{worked ? tr('{0} gewerkt', duration(Math.round(timer.ran / 60000))) : tr('De pauze is voorbij')}</h2>
      <p>{worked ? tr('Mooi. Sta even op, drink iets en kijk in de verte.') : tr('Klaar voor ronde {0}?', timer.round + 1)}</p>
      {worked && task && (
        <div className="finished-task">
          <button type="button" className="tick" role="checkbox" aria-checked={done} aria-label={tr('{0} klaar', task.title)} onClick={() => setDone(!done)}>
            <i>{done && <Icon name="check" />}</i>
          </button>
          <span>{tr('{0} is klaar', task.title)}</span>
        </div>
      )}
      {worked && task && !done && (
        <input
          aria-label={tr('Waar ben je gebleven?')}
          placeholder={tr('Waar ben je gebleven? (hoeft niet)')}
          value={note}
          maxLength={200}
          onChange={event => setNote(event.target.value)}
        />
      )}
      <div className="focus-buttons">
        {worked ? (
          <>
            <button className="light" disabled={busy} onClick={() => choose('break')}>
              {tr('Pauze van {0} min', rest)}
            </button>
            <button disabled={busy} onClick={() => choose('focus')}>
              {done ? tr('Volgende taak') : tr('Nog een ronde')}
            </button>
          </>
        ) : (
          <button className="light" disabled={busy} onClick={() => choose('focus')}>
            {tr('Start ronde {0}', timer.round + 1)}
          </button>
        )}
        <button disabled={busy} onClick={() => choose('stop')}>
          {tr('Klaar')}
        </button>
      </div>
    </div>
  )
}

export default function FocusScreen({ focus, task, prefs, notice, onClose, onPrefs, onNext, onStep, onFinishTask, onPark, onAction, onStop }) {
  const ref = useRef(null)
  const { timer } = focus
  const now = useClock(focus)
  const running = isRunning(timer)
  const rest = left(timer, now)
  const phase = timer.phase === 'done' ? timer.was : timer.phase
  const progress = timer.phase === 'done' ? 1 : timer.length ? 1 - rest / timer.length : Math.min(0.97, spent(timer, now) / OPEN_ARC)
  const [sky, horizon, ground] = between(phase === 'break' ? REST : DAY, progress)
  const sound = running && timer.phase === 'focus' ? prefs.focusSound : 'off'

  useAwake(running)
  useEffect(() => ambient(sound), [sound])
  useEffect(() => () => ambient('off'), [])
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal()
  }, [])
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
        if (event.key !== ' ' || timer.phase === 'done' || event.target.closest('input, button, select')) return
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
      <div className="sky">
        <Arc progress={progress} />
        <div className="digits" data-long={(timer.length ? rest : spent(timer, now)) >= 3600000}>
          {timer.phase !== 'done' && (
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
        {timer.phase === 'done' ? (
          <Finished timer={timer} task={task} prefs={prefs} onNext={onNext} onFinishTask={onFinishTask} />
        ) : (
          <>
            <h2>{timer.phase === 'break' ? tr('Pauze') : timer.title || tr('Focus')}</h2>
            {timer.phase === 'break' && <p>{tr('Laat je scherm even los. Je telefoon ook.')}</p>}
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
              <button className="light" onClick={toggle}>
                {running ? tr('Pauzeren') : tr('Verder')}
              </button>
              {timer.length > 0 && timer.phase === 'focus' && <button onClick={() => onAction('extend', 5)}>{tr('+5 min')}</button>}
              <button onClick={onStop}>{timer.phase === 'break' ? tr('Pauze overslaan') : tr('Stoppen')}</button>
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
  const name = (done ? timer.was : timer.phase) === 'break' ? tr('Pauze') : timer.title || tr('Focus')
  useEffect(() => {
    document.title = `${text} ${name}`
    return () => {
      document.title = tr('Mijn Dashboard')
    }
  }, [text, name])
  return (
    <button className="focus-pill glass" aria-label={tr('Focus openen: {0}, {1}', name, text)} onClick={onOpen}>
      <i className={isRunning(timer) ? 'live' : undefined} />
      <b>{text}</b>
      <span>{!isRunning(timer) && !done ? tr('Gepauzeerd') : name}</span>
    </button>
  )
}
