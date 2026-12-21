import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays, dayKey, eventsOnDay, mondayOf, placeInZone } from '../shared/dates'
import { addMinutes } from '../shared/quick'
import { cleanPrefs } from '../shared/prefs'
import { MINUTE, breakAfter, endsAt, isRunning, spent } from '../shared/focus'
import { findSlot } from '../shared/slots'
import { replan } from '../shared/studyplan'
import { toggleTask } from '../shared/tasks'
import { REPEATS } from '../shared/repeat'
import { Offline, call, onConnection, recall } from './api'
import { dayName, fullDay, shortDay, when } from './format'
import { applyLook, followDevice } from './look'
import { unlock } from './sound'
import { Subjects } from './subjects.jsx'
import { useCompact } from './useCompact'
import { useFocus } from './useFocus'
import { lastSeen } from './remember'
import { useLoader } from './useLoader'
import Agenda, { move } from './components/Agenda.jsx'
import Brief, { greeting } from './components/Brief.jsx'
import Calendar from './components/Calendar.jsx'
import EventDialog from './components/EventDialog.jsx'
import { ExamDetails, NewExam } from './components/ExamDialog.jsx'
import FocusPage from './components/FocusPage.jsx'
import FocusScreen, { FocusPill } from './components/FocusScreen.jsx'
import Home from './components/Home.jsx'
import Icon from './components/Icon.jsx'
import Mail from './components/Mail.jsx'
import MessageDialog, { Message } from './components/MessageDialog.jsx'
import News from './components/News.jsx'
import NowCard from './components/NowCard.jsx'
import Problems from './components/Problems.jsx'
import Search from './components/Search.jsx'
import Settings from './components/Settings.jsx'
import SubjectDialog from './components/SubjectDialog.jsx'
import TaskDialog from './components/TaskDialog.jsx'
import Tasks from './components/Tasks.jsx'

const TABS = {
  agenda: { label: 'Agenda', icon: 'calendar' },
  tasks: { label: 'Taken', icon: 'tasks' },
  focus: { label: 'Focus', icon: 'focus' },
  news: { label: 'Nieuws', icon: 'news' },
  mail: { label: 'E-mail', icon: 'mail' }
}
const DEFAULTS = cleanPrefs({})
const NO_STUDY = { subjects: [], exams: [], sessions: [] }
const IN_BAR = 4 // zoveel onderdelen passen er naast Home in de balk van een telefoon
// Elk onderdeel heeft een eigen adres, zodat de terugknop en vernieuwen doen wat je verwacht.
const pageFromUrl = () => window.location.hash.slice(1)
const placed = data => data && { ...data, events: data.events.map(placeInZone) }

// De instellingen van de vorige keer, aangevuld met wat er in een nieuwe versie bij kwam.
function knownSettings() {
  const known = recall('settings')
  return known ? { ...known, prefs: cleanPrefs(known.prefs) } : null
}

export default function App() {
  const [now, setNow] = useState(() => new Date())
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [settings, setSettings] = useState(knownSettings)
  const [settingsError, setSettingsError] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [picked, setPicked] = useState(pageFromUrl)
  const [focusOpen, setFocusOpen] = useState(false)
  const [newSubject, setNewSubject] = useState(null) // { subject, use }: ligt boven op een ander venster
  const [peek, setPeek] = useState(null) // de sessie waarin je toch even naar je mail of het nieuws kijkt
  const [reading, setReading] = useState(null)
  const [stamp, setStamp] = useState(0) // telt mee met verversen, voor widgets die zelf laden
  const [online, setOnline] = useState(true)
  const [toast, setToast] = useState(null)
  const compact = useCompact()
  const refreshedAt = useRef(Date.now())
  const todayRef = useRef(dayKey(new Date()))
  const today = dayKey(now)
  const prefs = settings?.prefs || DEFAULTS

  const sections = prefs.sections.filter(s => s.on).map(s => s.id)
  const tab = sections.includes(picked) ? picked : 'home'
  const device = compact ? 'phone' : 'desk'

  // Zes weken: genoeg voor de hele maand rond de gekozen dag.
  const from = mondayOf(`${day.slice(0, 8)}01`)
  const agenda = useLoader(
    useCallback(
      async options => placed(await call('agenda', { fromDay: from, toDay: addDays(from, 42), force: options?.force })),
      [from]
    ),
    () => placed(recall('agenda', { fromDay: from, toDay: addDays(from, 42) }))
  )
  const tasks = useLoader(useCallback(() => call('tasks'), []), () => recall('tasks'))
  const news = useLoader(useCallback(() => call('news'), []), () => recall('news'))
  const mail = useLoader(useCallback(() => call('mail'), []))
  const study = useLoader(useCallback(() => call('study'), []), () => recall('study'))
  const focus = useFocus({ sound: prefs.focusChime, onLogged: study.reload })
  const { subjects, exams, sessions } = study.data || NO_STUDY

  const edits = useRef(0) // een antwoord van voor je laatste wijziging telt niet meer
  const loadSettings = () => {
    const before = edits.current
    return call('settings').then(
      next => {
        if (before === edits.current) setSettings(next)
        setSettingsError(null)
      },
      error => setSettingsError(error instanceof Offline && recall('settings') ? null : error.message)
    )
  }

  const reloadAll = useRef()
  reloadAll.current = () => {
    refreshedAt.current = Date.now()
    setStamp(n => n + 1)
    if (!settings || !online) loadSettings()
    agenda.reload({ force: true })
    tasks.reload()
    news.reload()
    mail.reload()
    study.reload()
    focus.reload()
  }
  const refreshMs = useRef()
  refreshMs.current = prefs.refresh * 60 * 1000

  // Zonder verbinding proberen we het regelmatig opnieuw. Is ze terug, dan komt alles weer binnen.
  const offline = useRef(false)
  const reloadFocus = useRef()
  reloadFocus.current = focus.reload
  useEffect(() => {
    onConnection(connected => {
      setOnline(connected)
      const back = connected && offline.current
      offline.current = !connected
      if (back && Date.now() - refreshedAt.current > 10000) reloadAll.current()
    })
  }, [])

  useEffect(() => {
    loadSettings()
    const tick = () => {
      const next = new Date()
      setNow(next)
      // Na middernacht springt een geopende "vandaag" mee naar de nieuwe dag.
      const key = dayKey(next)
      if (key !== todayRef.current) {
        const previous = todayRef.current
        todayRef.current = key
        setDay(d => (d === previous ? key : d))
      }
      reloadFocus.current() // een ander toestel kan een sessie gestart hebben
      if (offline.current) loadSettings()
      else if (Date.now() - refreshedAt.current > refreshMs.current) reloadAll.current()
    }
    const timer = setInterval(tick, 15000)
    const onPage = () => setPicked(pageFromUrl())
    window.addEventListener('hashchange', onPage)
    window.addEventListener('focus', tick)
    document.addEventListener('visibilitychange', tick) // telefoon: app komt weer in beeld
    window.addEventListener('online', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', onPage)
      window.removeEventListener('focus', tick)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('online', tick)
    }
  }, [])

  useEffect(() => {
    if (settings) applyLook(settings.prefs)
  }, [settings])
  useEffect(followDevice, [])

  // Het laadscherm (index.html) verdwijnt zodra je eigen instellingen er zijn. De rest vult zichzelf aan.
  const started = Boolean(settings || settingsError)
  useEffect(() => {
    const splash = document.getElementById('splash')
    if (!started || !splash) return undefined
    splash.classList.add('done')
    const timer = setTimeout(() => splash.remove(), 400)
    return () => clearTimeout(timer)
  }, [started])

  // Cmd + K of / opent het zoeken
  const ready = Boolean(settings)
  useEffect(() => {
    const onKey = event => {
      if (!ready) return
      const typing = event.target.matches?.('input, textarea, select')
      const wanted = (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)
      if (!wanted || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setDialog({ type: 'search' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 7000)
    return () => clearTimeout(timer)
  }, [toast])

  // Voert iets uit en meldt het onderaan, met een knop om het terug te draaien.
  const act = async (action, text, undo) => {
    try {
      const result = await action()
      if (text) setToast({ text, undo: undo && (() => act(() => undo(result))) })
      return true
    } catch (error) {
      setToast({ text: error.message })
      return false
    }
  }

  const settingsChanged = (next, part) => {
    edits.current++
    setSettings(next)
    if (part === 'all') reloadAll.current()
    else ({ agenda, news, mail })[part].reload()
  }
  const setPrefs = changes => {
    edits.current++
    setSettings(s => ({ ...s, prefs: { ...s.prefs, ...changes } }))
    act(async () => {
      await call('savePrefs', changes)
      if ('mailCount' in changes) mail.reload()
    })
  }

  const saveHome = list => setPrefs({ homes: { ...prefs.homes, [device]: list } })

  // Taken: meteen op het scherm, daarna bewaren. Mislukt dat, dan komt de oude lijst terug.
  const changeTasks = async (name, input, change) => {
    const before = tasks.data
    tasks.mutate(change)
    try {
      return await call(name, input)
    } catch (error) {
      tasks.mutate(() => before)
      throw error
    } finally {
      tasks.reload()
    }
  }
  const saveTasks = list =>
    changeTasks('saveTasks', list, all => [...all.filter(t => !list.some(x => x.id === t.id)), ...list.filter(t => t.id)])
  const deleteTasks = list => {
    const ids = list.map(t => t.id)
    return changeTasks('deleteTasks', ids, all => all.filter(t => !ids.includes(t.id)))
  }
  const removeWithUndo = list =>
    act(() => deleteTasks(list), list.length === 1 ? 'Taak verwijderd' : `${list.length} taken gewist`, () => saveTasks(list))
  // Een taak die terugkomt, zet bij het afvinken meteen de volgende keer klaar.
  const toggle = async (task, all) => {
    const { save, remove } = toggleTask(task, all, today)
    await saveTasks(save)
    if (remove.length > 0) await deleteTasks(remove)
    return save
  }
  const taskActions = {
    onToggle: task => {
      const all = tasks.data || []
      if (task.done) return act(() => toggle(task, all))
      const next = toggleTask(task, all, today).save[1]
      return act(
        () => toggle(task, all),
        next ? `Taak klaar, volgende keer ${shortDay(next.date, now)}` : 'Taak klaar',
        async () => {
          await saveTasks([task])
          if (next) await deleteTasks([next])
        }
      )
    },
    onEdit: task => setDialog({ type: 'task', task }),
    onPostpone: task =>
      act(() => saveTasks([{ ...task, date: addDays(today, 1) }]), 'Verplaatst naar morgen', () => saveTasks([task])),
    onDelete: removeWithUndo,
    onFocus: task => startFocus(task)
  }

  const deleteEvents = async event => {
    await call('deleteEvent', event.id)
    agenda.reload()
  }
  const saveEvent = async event => {
    const saved = await call('saveEvent', event)
    agenda.reload()
    return saved
  }
  const often = item => (item.repeat ? `${REPEATS[item.repeat].toLowerCase()} vanaf ` : '')
  const quickAdd = item =>
    item.kind === 'event'
      ? act(() => saveEvent(item), `Afspraak ${often(item)}${shortDay(item.date, now)} om ${item.start}`, deleteEvents)
      : act(
          async () => {
            const known = new Set((tasks.data || []).map(t => t.id))
            const all = await call('saveTasks', [item])
            tasks.reload()
            return all.filter(t => !known.has(t.id) && t.title === item.title)
          },
          item.date ? `Taak ${often(item) || 'voor '}${shortDay(item.date, now)}` : 'Taak toegevoegd',
          deleteTasks
        )

  const markRead = (message, read) => {
    mail.mutate(data => {
      const changed = data.messages.some(m => m.uid === message.uid && m.unread === read)
      return {
        unread: Math.max(0, data.unread + (changed ? (read ? -1 : 1) : 0)),
        messages: data.messages.map(m => (m.uid === message.uid ? { ...m, unread: !read } : m))
      }
    })
    mail.reload()
  }

  // Focus: een sessie starten, en na elke ronde kiezen wat er komt.
  const { timer } = focus
  const focusTask = timer?.task ? (tasks.data || []).find(t => t.id === timer.task && !t.done) : undefined
  const startFocus = (task, minutes = task.minutes || prefs.focusMinutes) => {
    unlock()
    setDialog(null)
    return act(async () => {
      await focus.start({ minutes: Math.min(240, minutes), task: task.id, title: task.title, subject: task.subject })
      setFocusOpen(true)
    })
  }
  const nextFocus = (next, taskDone) =>
    act(async () => {
      unlock()
      const same = { task: timer.task, title: timer.title, subject: timer.subject, work: timer.work }
      if (next === 'break') return focus.start({ ...same, phase: 'break', minutes: breakAfter(timer.round, prefs), round: timer.round })
      if (next === 'focus' && !taskDone && (!timer.task || focusTask)) return focus.start({ ...same, minutes: timer.work, round: timer.round + 1 })
      await focus.act('stop')
      setFocusOpen(false)
      if (next === 'focus') selectTab(sections.includes('focus') ? 'focus' : 'home')
      return null
    })
  const finishTask = (task, { done, note }) =>
    act(async () => {
      const noted = note ? { ...task, note: `${task.note ? `${task.note}\n` : ''}Gebleven bij: ${note}` } : task
      if (done) await toggle(noted, tasks.data || [])
      else await saveTasks([noted])
    })
  const stopFocus = () =>
    act(
      async () => {
        const before = timer
        await focus.act('stop')
        setFocusOpen(false)
        return before
      },
      timer?.phase === 'focus' && spent(timer, Date.now() + focus.offset) >= MINUTE ? 'Sessie gestopt. Je tijd telt mee.' : undefined
    )
  const working = timer?.phase === 'focus' && isRunning(timer)
  const calm = prefs.calmFocus && working && peek !== timer.startedAt ? { until: endsAt(timer) } : null

  // Vakken, examens en sessies
  const change = async (name, input) => {
    const result = await call(name, input)
    await study.reload()
    return result
  }
  const askSubject = use => setNewSubject({ subject: {}, use: typeof use === 'function' ? use : undefined })
  const subjectDialog = newSubject && (
    <SubjectDialog
      subject={newSubject.subject}
      onClose={() => setNewSubject(null)}
      onSave={subject =>
        act(async () => {
          const saved = await change('saveSubject', subject)
          newSubject.use?.(saved.id)
          setNewSubject(null)
        })
      }
      onDelete={subject => {
        setNewSubject(null)
        act(() => change('deleteSubject', subject.id), `${subject.name} verwijderd`, () => change('saveSubject', subject))
      }}
    />
  )
  const saveExam = (exam, plan) =>
    act(
      async () => {
        const saved = await change('saveExam', exam)
        if (plan.length > 0) await saveTasks(plan.map(task => ({ ...task, exam: saved.id })))
        setDialog(null)
      },
      plan.length > 0 ? `Plan bewaard: ${plan.length} blokken staan bij je taken` : 'Bewaard'
    )
  const replanExam = (exam, own) => {
    const moved = replan(own, { today, examDay: exam.date, weekdays: exam.weekdays })
    if (moved.length === 0) return setToast({ text: 'Er is geen studiedag meer voor je examen.' })
    return act(() => saveTasks(moved), 'Open blokken opnieuw verdeeld', () => saveTasks(own.filter(t => !t.done)))
  }
  const deleteExam = (exam, open) => {
    setDialog(null)
    act(
      async () => {
        await change('deleteExam', exam.id)
        if (open.length > 0) await deleteTasks(open)
      },
      `${exam.title} verwijderd`,
      async () => {
        await change('saveExam', exam)
        if (open.length > 0) await saveTasks(open)
      }
    )
  }

  const busy = agenda.loading || tasks.loading || news.loading || mail.loading
  const close = () => setDialog(null)
  const openSettings = page => setDialog({ type: 'settings', page })
  const newEvent = event => setDialog({ type: 'event', event: { date: day, ...event } })
  const planDetails = item =>
    item?.kind === 'task' ? setDialog({ type: 'task', task: { title: item.title, date: item.date, repeat: item.repeat || '' } }) : newEvent(item)
  const editEvent = event => setDialog({ type: 'event', event: event.form, on: event.on })
  const selectTab = next => {
    setPicked(next)
    if (pageFromUrl() !== next) window.location.hash = next
    if (next === 'home') setDay(today)
    window.scrollTo(0, 0)
  }
  const openDay = key => {
    close()
    if (sections.includes('agenda')) selectTab('agenda')
    setDay(key)
  }

  const panels = {
    home: () => (
      <Home
        key={device}
        calm={calm}
        top={
          prefs.nowCard && (
            <NowCard
              agenda={agenda}
              tasks={tasks}
              sessions={sessions}
              focus={focus}
              prefs={prefs}
              now={now}
              onStart={startFocus}
              onChoose={() => selectTab(sections.includes('focus') ? 'focus' : 'tasks')}
              onOpen={() => setFocusOpen(true)}
              onNewTask={() => setDialog({ type: 'task', task: { date: today } })}
            />
          )
        }
        items={prefs.homes[device]}
        onChange={saveHome}
        onRemoved={before => act(() => {}, 'Widget verwijderd', () => saveHome(before))}
        agenda={agenda}
        tasks={tasks}
        news={news}
        mail={mail}
        now={now}
        stamp={stamp}
        prefs={prefs}
        feeds={settings.feeds}
        onTab={id => sections.includes(id) && selectTab(id)}
        onOpenDay={openDay}
        onEvent={editEvent}
        onNewEvent={() => newEvent({ date: today })}
        onAdd={quickAdd}
        onDetails={planDetails}
        onTask={task => setDialog({ type: 'task', task })}
        onToggle={taskActions.onToggle}
        onMessage={message => setDialog({ type: 'message', message })}
        onSettings={openSettings}
      />
    ),
    agenda: () => (
      <Agenda
        key="agenda"
        {...agenda}
        beside={!compact}
        now={now}
        day={day}
        prefs={prefs}
        tasks={tasks.data || []}
        showTasks={compact || tab === 'agenda' || !sections.includes('tasks')} // anders staan ze er al naast
        taskActions={taskActions}
        onDay={setDay}
        onView={agendaView => setPrefs({ agendaView })}
        onNew={newEvent}
        onEdit={editEvent}
        onAdd={quickAdd}
        onDetails={planDetails}
      />
    ),
    tasks: () => (
      <Tasks
        key="tasks"
        {...tasks}
        now={now}
        today={today}
        duration={prefs.duration}
        actions={taskActions}
        full={!compact && tab === 'tasks'}
        onAdd={quickAdd}
        onDetails={item =>
          item?.kind === 'event' ? newEvent(item) : setDialog({ type: 'task', task: { title: item?.title || '', date: item?.date || '', repeat: item?.repeat || '' } })
        }
      />
    ),
    focus: () => (
      <FocusPage
        key="focus"
        study={study.data || NO_STUDY}
        error={study.error}
        onRetry={study.reload}
        tasks={tasks.data || []}
        focus={focus}
        prefs={prefs}
        now={now}
        onStart={startFocus}
        onOpen={() => setFocusOpen(true)}
        onExam={exam => setDialog({ type: 'exam', id: exam.id })}
        onNewExam={() => setDialog({ type: 'newExam' })}
        onSubject={({ id, name, color }) => setNewSubject({ subject: { id, name, color } })}
        onNewSubject={askSubject}
        onDeleteSession={session =>
          act(() => change('deleteSession', session.start).then(focus.reload), 'Sessie verwijderd', () => change('saveSession', session).then(focus.reload))
        }
      />
    ),
    news: () => (
      <News key="news" {...news} now={now} feeds={settings?.feeds} prefs={prefs} onSettings={() => openSettings('news')} />
    ),
    mail: () => (
      <Mail
        key="mail"
        {...mail}
        now={now}
        openUid={!compact && tab === 'mail' ? reading?.uid : undefined}
        onOpen={message => (!compact && tab === 'mail' ? setReading(message) : setDialog({ type: 'message', message }))}
        onSettings={() => openSettings('mail')}
      />
    )
  }
  const taskFromMail = message =>
    setDialog({ type: 'task', task: { title: message.subject, note: `E-mail van ${message.from}`, date: today } })

  // Wat er op een groot scherm naast een onderdeel staat als dat de hele pagina krijgt.
  const beside = {
    agenda: () => (
      <Calendar
        key="calendar"
        events={agenda.data?.events || []}
        tasks={tasks.data || []}
        day={day}
        now={now}
        prefs={prefs}
        onDay={setDay}
        onMonth={direction => setDay(move(day, direction))}
        onView={calendarView => setPrefs({ calendarView })}
        onNew={newEvent}
        onEdit={editEvent}
        onTask={taskActions.onEdit}
      />
    ),
    mail: () => (
      <section className="panel reader" key="reader" aria-label="Geopende e-mail">
        {reading ? (
          <>
            <h2>{reading.subject}</h2>
            <Message
              key={reading.uid}
              message={reading}
              images={prefs.mailImages}
              onClose={() => setReading(null)}
              onRead={markRead}
              onTask={taskFromMail}
            />
          </>
        ) : (
          <p className="quiet">Kies links een e-mail om hem hier te lezen.</p>
        )}
      </section>
    )
  }

  // Home staat in het midden van de balk, met de onderdelen links en rechts.
  const inBar = sections.slice(0, IN_BAR)
  const half = Math.ceil(inBar.length / 2)
  const tabButton = id => {
    const n = id === 'mail' && !calm ? mail.data?.unread : 0
    return (
      <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => selectTab(id)}>
        <Icon name={TABS[id].icon} />
        {TABS[id].label}
        {n > 0 && (
          <b className="badge" aria-label={`${n} ongelezen`}>
            {n > 99 ? '99+' : n}
          </b>
        )}
      </button>
    )
  }

  return (
    <Subjects value={subjects}>
      <div className="app">
        <header className="top">
          <div>
            {tab === 'home' || (tab === 'agenda' && compact) ? (
              <>
                <h1>
                  {!compact && prefs.name && day === today ? `${greeting(now.getHours())} ${prefs.name}` : dayName(day, now)} <span>{fullDay(day)}</span>
                </h1>
                {tab === 'home' && compact && prefs.name && (
                  <p className="brief">
                    {greeting(now.getHours())} {prefs.name}.
                  </p>
                )}
                {agenda.data && tab !== 'home' && (
                  <Brief
                    events={agenda.data.events}
                    tasks={tasks.data || []}
                    unread={calm ? 0 : mail.data?.unread || 0}
                    name={prefs.name}
                    day={day}
                    now={now}
                  />
                )}
              </>
            ) : (
              <h1>{TABS[tab].label}</h1>
            )}
          </div>
          {!compact && settings && (
            <nav className="topnav glass" aria-label="Onderdelen">
              <button aria-current={tab === 'home' ? 'page' : undefined} onClick={() => selectTab('home')}>
                <Icon name="home" />
                Home
              </button>
              {sections.map(tabButton)}
            </nav>
          )}
          <div className="toolbar glass">
            <button className="round" aria-label="Zoeken" title="Zoeken" onClick={() => setDialog({ type: 'search' })} disabled={!settings}>
              <Icon name="search" />
            </button>
            <button
              className={busy ? 'round busy' : 'round'}
              aria-label="Verversen"
              title="Verversen"
              onClick={() => reloadAll.current()}
              disabled={busy}
            >
              <Icon name="refresh" />
            </button>
            <button
              className="round"
              aria-label="Instellingen"
              title="Instellingen"
              onClick={() => openSettings()}
              disabled={!settings}
            >
              <Icon name="settings" />
            </button>
          </div>
        </header>

        <Problems error={settingsError} onRetry={() => reloadAll.current()} />
        {!online && !settingsError && (
          <p className="offline" role="status">
            <span>
              Geen verbinding. {lastSeen() ? `Je ziet je gegevens van ${when(lastSeen(), now)}.` : ''} Staat Tailscale aan?
            </span>
            <button className="text" onClick={() => reloadAll.current()}>
              Opnieuw
            </button>
          </p>
        )}

        <main className={compact ? undefined : 'page'} data-page={tab}>
          {settings && calm && (tab === 'mail' || tab === 'news') ? (
            <section className="panel calm">
              <h2>{timer.title || 'Je bent aan het focussen'}</h2>
              <p>
                {TABS[tab].label} wacht tot je klaar bent{calm.until ? `, om ${when(calm.until, now)}` : ''}.
              </p>
              <button className="filled" onClick={() => setFocusOpen(true)}>
                Terug naar je sessie
              </button>
              <button className="text" onClick={() => setPeek(timer.startedAt)}>
                Toch openen
              </button>
            </section>
          ) : (
            <>
              {settings && panels[tab]()}
              {settings && !compact && beside[tab]?.()}
            </>
          )}
        </main>

        {timer && settings && <FocusPill focus={focus} onOpen={() => setFocusOpen(true)} />}

        {toast && (
          <div className="toast glass" role="status">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                className="text"
                onClick={() => {
                  setToast(null)
                  toast.undo()
                }}
              >
                Ongedaan maken
              </button>
            )}
          </div>
        )}

        {compact && settings && (
          <nav className="tabbar glass" aria-label="Onderdelen">
            <div>{inBar.slice(0, half).map(tabButton)}</div>
            <button className="home" aria-label="Home" title="Home" aria-current={tab === 'home' ? 'page' : undefined} onClick={() => selectTab('home')}>
              <Icon name="home" />
            </button>
            <div>{inBar.slice(half).map(tabButton)}</div>
          </nav>
        )}

        {dialog?.type === 'event' && (
          <EventDialog
            event={dialog.event}
            on={dialog.on}
            duration={prefs.duration}
            onClose={close}
            onSaved={event => {
              close()
              if (dialog.task?.id) act(() => deleteTasks([dialog.task]))
              if (!event.id) setDay(event.date)
              agenda.reload()
            }}
            onDelete={event => {
              close()
              act(() => deleteEvents(event), 'Afspraak verwijderd', () => saveEvent(event))
            }}
          />
        )}
        {dialog?.type === 'task' && (
          <TaskDialog
            task={dialog.task}
            today={today}
            onClose={close}
            onSave={async task => {
              if (await act(() => saveTasks([task]), !task.id && 'Taak toegevoegd')) close()
            }}
            onDelete={list => {
              close()
              removeWithUndo(list)
            }}
            onNewSubject={askSubject}
            onFocus={startFocus}
            onSchedule={task => {
              const minutes = task.minutes || prefs.duration
              const { dayStart, dayEnd } = prefs
              const from = task.date > today ? task.date : today
              const free = findSlot(agenda.data?.events || [], from, { now: Date.now(), minutes, dayStart, dayEnd }) || { date: from, start: '09:00' }
              setDialog({
                type: 'event',
                event: { title: task.title, note: task.note, repeat: task.repeat || '', ...free, end: addMinutes(free.start, minutes) },
                task
              })
            }}
          />
        )}
        {dialog?.type === 'message' && (
          <MessageDialog
            message={dialog.message}
            images={prefs.mailImages}
            onClose={close}
            onRead={markRead}
            onTask={taskFromMail}
          />
        )}
        {dialog?.type === 'newExam' && (
          <NewExam
            today={today}
            now={now}
            busyOn={key => eventsOnDay(agenda.data?.events || [], key).length}
            onSave={saveExam}
            onNewSubject={askSubject}
            onClose={close}
          />
        )}
        {dialog?.type === 'exam' && exams.some(e => e.id === dialog.id) && (
          <ExamDetails
            exam={exams.find(e => e.id === dialog.id)}
            tasks={tasks.data || []}
            today={today}
            now={now}
            onTask={taskActions.onEdit}
            onReplan={replanExam}
            onDelete={deleteExam}
            onSave={exam => saveExam(exam, [])}
            onNewSubject={askSubject}
            onClose={close}
          />
        )}
        {dialog?.type === 'search' && (
          <Search
            now={now}
            news={news.data?.items || []}
            prefs={prefs}
            hasMail={Boolean(settings.mail)}
            onEvent={editEvent}
            onDay={openDay}
            onTask={taskActions.onEdit}
            onMessage={message => setDialog({ type: 'message', message })}
            onClose={close}
          />
        )}
        {dialog?.type === 'settings' && (
          <Settings settings={settings} start={dialog.page} onPrefs={setPrefs} onChange={settingsChanged} onClose={close} />
        )}
        {subjectDialog}
        {focusOpen && timer && (
          <FocusScreen
            focus={focus}
            task={focusTask}
            prefs={prefs}
            notice={toast?.text}
            onClose={() => setFocusOpen(false)}
            onPrefs={setPrefs}
            onNext={nextFocus}
            onStep={(task, index) => act(() => saveTasks([{ ...task, steps: task.steps.map((s, i) => (i === index ? { ...s, done: !s.done } : s)) }]))}
            onFinishTask={finishTask}
            onPark={title => act(() => saveTasks([{ title, date: '' }]))}
            onAction={(action, minutes) => act(() => focus.act(action, minutes))}
          onStop={stopFocus}
          />
        )}
      </div>
    </Subjects>
  )
}
