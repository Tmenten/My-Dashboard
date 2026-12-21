import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays, dayKey, mondayOf, placeInZone } from '../shared/dates'
import { call } from './api'
import { dayName, fullDay } from './format'
import { useCompact } from './useCompact'
import { useLoader } from './useLoader'
import Agenda from './components/Agenda.jsx'
import EventDialog from './components/EventDialog.jsx'
import Icon from './components/Icon.jsx'
import Mail from './components/Mail.jsx'
import MessageDialog from './components/MessageDialog.jsx'
import News from './components/News.jsx'
import Settings from './components/Settings.jsx'

const REFRESH_MS = 10 * 60 * 1000
const TABS = [
  { id: 'agenda', label: 'Agenda', icon: 'calendar' },
  { id: 'news', label: 'Nieuws', icon: 'news' },
  { id: 'mail', label: 'E-mail', icon: 'mail' }
]

export default function App() {
  const [now, setNow] = useState(() => new Date())
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [settings, setSettings] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [tab, setTab] = useState('agenda')
  const compact = useCompact()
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
  const openSettings = () => setDialog({ type: 'settings' })
  const selectTab = next => {
    setTab(next)
    window.scrollTo(0, 0)
  }
  const shows = name => !compact || tab === name

  return (
    <div className="app">
      <header className="top">
        {shows('agenda') ? (
          <h1>
            {dayName(day, now)} <span>{fullDay(day)}</span>
          </h1>
        ) : (
          <h1>{TABS.find(t => t.id === tab).label}</h1>
        )}
        <div className="toolbar glass">
          <button
            className={busy ? 'round busy' : 'round'}
            aria-label="Verversen"
            title="Verversen"
            onClick={() => reloadAll.current()}
            disabled={busy}
          >
            <Icon name="refresh" />
          </button>
          <button className="round" aria-label="Instellingen" title="Instellingen" onClick={openSettings} disabled={!settings}>
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <main>
        {shows('agenda') && (
          <Agenda
            {...agenda}
            now={now}
            day={day}
            onDay={setDay}
            onNew={() => setDialog({ type: 'event', event: { date: day } })}
            onEdit={event => setDialog({ type: 'event', event })}
          />
        )}
        {shows('news') && <News {...news} now={now} feeds={settings?.feeds} onSettings={openSettings} />}
        {shows('mail') && (
          <Mail
            {...mail}
            now={now}
            onOpen={message => setDialog({ type: 'message', message })}
            onSettings={openSettings}
          />
        )}
      </main>

      {compact && (
        <nav className="tabbar glass" aria-label="Onderdelen">
          {TABS.map(({ id, label, icon }) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => selectTab(id)}>
              <Icon name={icon} />
              {label}
              {id === 'mail' && mail.data?.unread > 0 && (
                <b className="badge" aria-label={`${mail.data.unread} ongelezen`}>
                  {mail.data.unread > 99 ? '99+' : mail.data.unread}
                </b>
              )}
            </button>
          ))}
        </nav>
      )}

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
