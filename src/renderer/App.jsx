import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays, dayKey, mondayOf, placeInZone } from '../shared/dates'
import { call } from './api'
import { useLoader } from './useLoader'
import Agenda from './components/Agenda.jsx'
import EventDialog from './components/EventDialog.jsx'
import Mail from './components/Mail.jsx'
import MessageDialog from './components/MessageDialog.jsx'
import News from './components/News.jsx'
import Settings from './components/Settings.jsx'

const REFRESH_MS = 10 * 60 * 1000

export default function App() {
  const [now, setNow] = useState(() => new Date())
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [settings, setSettings] = useState(null)
  const [dialog, setDialog] = useState(null)
  const refreshedAt = useRef(Date.now())
  const today = useRef(dayKey(new Date()))

  const monday = mondayOf(day)
  const agenda = useLoader(
    useCallback(
      async options => {
        const { events, errors } = await call('agenda', {
          fromDay: monday,
          toDay: addDays(monday, 7),
          force: options?.force
        })
        return { events: events.map(placeInZone), errors }
      },
      [monday]
    )
  )
  const news = useLoader(useCallback(() => call('news'), []))
  const mail = useLoader(useCallback(() => call('mail'), []))

  const reloadAll = useRef()
  reloadAll.current = () => {
    refreshedAt.current = Date.now()
    agenda.reload({ force: true })
    news.reload()
    mail.reload()
  }

  useEffect(() => {
    call('settings').then(setSettings)
    const tick = () => {
      const next = new Date()
      setNow(next)
      // Na middernacht springt een geopende "vandaag" mee naar de nieuwe dag.
      const key = dayKey(next)
      if (key !== today.current) {
        const previous = today.current
        today.current = key
        setDay(d => (d === previous ? key : d))
      }
      if (Date.now() - refreshedAt.current > REFRESH_MS) reloadAll.current()
    }
    const timer = setInterval(tick, 15000)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick) // telefoon: app komt weer in beeld
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  const settingsChanged = (next, part) => {
    setSettings(next)
    if (part === 'all') reloadAll.current()
    else ({ agenda, news, mail })[part].reload()
  }

  const busy = agenda.loading || news.loading || mail.loading
  const close = () => setDialog(null)

  return (
    <div className="app">
      <Agenda
        {...agenda}
        now={now}
        day={day}
        onDay={setDay}
        onNew={() => setDialog({ type: 'event', event: { date: day } })}
        onEdit={event => setDialog({ type: 'event', event })}
      />

      <main className="reading">
        <div className="toolbar">
          <button onClick={() => reloadAll.current()} disabled={busy}>
            {busy ? 'Bezig met verversen' : 'Verversen'}
          </button>
          <button onClick={() => setDialog({ type: 'settings' })} disabled={!settings}>
            Instellingen
          </button>
        </div>
        <News {...news} now={now} feeds={settings?.feeds} onSettings={() => setDialog({ type: 'settings' })} />
        <Mail
          {...mail}
          now={now}
          onOpen={message => setDialog({ type: 'message', message })}
          onSettings={() => setDialog({ type: 'settings' })}
        />
      </main>

      {dialog?.type === 'event' && (
        <EventDialog
          event={dialog.event}
          onClose={close}
          onSaved={date => {
            close()
            if (date) setDay(date)
            agenda.reload()
          }}
        />
      )}
      {dialog?.type === 'message' && <MessageDialog message={dialog.message} onClose={close} />}
      {dialog?.type === 'settings' && <Settings settings={settings} onChange={settingsChanged} onClose={close} />}
    </div>
  )
}
