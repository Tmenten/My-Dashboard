import { scroller } from './scroller'
import { tr } from '../shared/i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { addDays, dayKey, fromKey, mondayOf, placeInZone } from '../shared/dates'
import { addMinutes, parseQuick } from '../shared/quick'
import { cleanPrefs } from '../shared/prefs'
import { blockId } from '../shared/blocks'
import { catchUp, isEvening } from '../shared/dayplan'
import { MINUTE, breakAfter, duration, endsAt, isRunning, spent } from '../shared/focus'
import { dueCards } from '../shared/cards'
import { groupMail, waiting, withSender } from '../shared/mail-kind'
import { findSlot } from '../shared/slots'
import { extraReview, replanAll } from '../shared/studyplan'
import { toggleTask, withChanges } from '../shared/tasks'
import { REPEATS } from '../shared/repeat'
import { Offline, call, onConnection, recall } from './api'
import { count, dayAndMonth, dayName, fullDay, shortDay, when } from './format'
import { applyLook, followDevice } from './look'
import { unlock } from './sound'
import { Subjects } from './subjects.jsx'
import { useCompact } from './useCompact'
import { useFocus } from './useFocus'
import { onNotice } from './notify'
import { speak } from './language'
import { lastSeen } from './remember'
import { useLoader } from './useLoader'
import Agenda, { move } from './components/Agenda.jsx'
import Brief, { greeting } from './components/Brief.jsx'
import Calendar from './components/Calendar.jsx'
import { DeckDialog, NewCards, Quiz } from './components/Cards.jsx'
import { Compose, ReadAll } from './components/Compose.jsx'
import DayDialog from './components/DayDialog.jsx'
import { Trouble } from './components/Dialog.jsx'
import Empty from './components/Empty.jsx'
import EventDialog from './components/EventDialog.jsx'
import { ExamDetails, NewExam } from './components/ExamDialog.jsx'
import FocusPage from './components/FocusPage.jsx'
import FocusScreen, { FocusPill } from './components/FocusScreen.jsx'
import Home from './components/Home.jsx'
import Icon from './components/Icon.jsx'
import Logo from './components/Logo.jsx'
import Mail from './components/Mail.jsx'
import MessageDialog, { Message } from './components/MessageDialog.jsx'
import News from './components/News.jsx'
import NowCard from './components/NowCard.jsx'
import Problems from './components/Problems.jsx'
import Search from './components/Search.jsx'
import Settings from './components/Settings.jsx'
import SessionDialog from './components/SessionDialog.jsx'
import Shortcuts from './components/Shortcuts.jsx'
import SubjectDialog from './components/SubjectDialog.jsx'
import TaskDialog from './components/TaskDialog.jsx'
import Tasks from './components/Tasks.jsx'
import Welcome from './components/Welcome.jsx'

const TABS = {
  agenda: { label: tr('Agenda'), icon: 'calendar' },
  tasks: { label: tr('Taken'), icon: 'tasks' },
  focus: { label: tr('Focus'), icon: 'focus' },
  news: { label: tr('Nieuws'), icon: 'news' },
  mail: { label: tr('E-mail'), icon: 'mail' }
}
const DEFAULTS = cleanPrefs({})
const NO_STUDY = { subjects: [], exams: [], sessions: [], cards: [] }
const NOTHING = []
const IN_BAR = 4 // zoveel onderdelen passen er naast Home in de balk van een telefoon
// Elk onderdeel heeft een eigen adres, zodat de terugknop en vernieuwen doen wat je verwacht.
const SPECIAL = ['plan', 'close', 'session']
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
  const [held, setHeld] = useState(false) // je wijst de melding aan: dan blijft ze staan
  const [scrolled, setScrolled] = useState(false)
  const [welcome, setWelcome] = useState(false)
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
  const { offer: offerMail } = mail
  useEffect(() => {
    call('mailKnown').then(known => known && offerMail(known), () => {}) // de vorige lijst staat er meteen
  }, [offerMail])
  const study = useLoader(useCallback(() => call('study'), []), () => recall('study'))
  const focus = useFocus({ sound: prefs.focusChime, onLogged: study.reload })
  const { subjects, exams, sessions, cards = [] } = study.data || NO_STUDY

  // Open je de app op je telefoon terwijl een sessie loopt, dan ben je meteen terug op het focusscherm.
  const returned = useRef(false)
  useEffect(() => {
    if (returned.current || !focus.timer) return
    returned.current = true
    if (compact && isRunning(focus.timer)) setFocusOpen(true)
  }, [focus.timer, compact])

  const edits = useRef(0) // een antwoord van voor je laatste wijziging telt niet meer
  const loadSettings = () => {
    const before = edits.current
    return call('settings').then(
      next => {
        if (before === edits.current) {
          setSettings(next)
          if (next.isNew) setWelcome(true) // blijft staan tot ze klaar is, ook als er intussen al taken zijn
        }
        setSettingsError(null)
      },
      error => setSettingsError(error instanceof Offline && recall('settings') ? null : error.message)
    )
  }

  const reloadAll = useRef()
  reloadAll.current = () => {
    refreshedAt.current = Date.now()
    setStamp(n => n + 1)
    loadSettings()
    agenda.reload({ force: true })
    tasks.reload()
    news.reload()
    mail.reload()
    study.reload()
    focus.reload()
  }
  // Wat je op een ander toestel wijzigde: elke minuut, en meteen als je hier terugkomt.
  const syncedAt = useRef(Date.now())
  const sync = useRef()
  sync.current = () => {
    syncedAt.current = Date.now()
    loadSettings()
    for (const loader of [agenda, tasks, study]) loader.reload({ quiet: true })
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
      else if (!document.hidden && Date.now() - syncedAt.current > 60000) sync.current()
    }
    const back = () => {
      tick()
      if (!document.hidden && !offline.current && Date.now() - syncedAt.current > 3000) sync.current()
    }
    const timer = setInterval(tick, 15000)
    const onPage = () => (SPECIAL.includes(pageFromUrl()) ? go.current(pageFromUrl()) : setPicked(pageFromUrl()))
    window.addEventListener('hashchange', onPage)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back) // telefoon: app komt weer in beeld
    window.addEventListener('online', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', onPage)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', tick)
    }
  }, [])

  useEffect(() => {
    if (!settings) return
    applyLook(settings.prefs)
    speak(settings)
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

  // Sneltoetsen: zie Shortcuts.jsx. Terwijl je typt of een venster open is, doen ze niets.
  const keys = useRef({})
  const ready = Boolean(settings)
  useEffect(() => {
    const onKey = event => {
      if (!ready) return
      if (event.defaultPrevented || event.repeat || document.querySelector('dialog[open]')) return
      const typing = event.target.matches?.('input, textarea, select, [contenteditable]')
      const key = event.key.toLowerCase()
      const command = event.metaKey || event.ctrlKey
      const run = command ? !event.altKey && !event.shiftKey && (key === 'k' || !typing) && keys.current[`cmd+${key}`] : !typing && !event.altKey && keys.current[key]
      if (!run) return
      event.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready])

  useEffect(() => {
    if (!toast || held || (toast.error && dialog)) return undefined // een fout blijft staan zolang je venster open is
    const timer = setTimeout(() => setToast(null), toast.undo ? 12000 : 7000)
    return () => clearTimeout(timer)
  }, [toast, held, dialog])
  const undoLast = () => {
    setToast(null)
    setHeld(false)
    toast.undo()
  }

  // Voert iets uit en meldt het onderaan, met een knop om het terug te draaien.
  const act = async (action, text, undo) => {
    setToast(old => (old?.error ? null : old))
    try {
      const result = await action()
      if (text) setToast({ text, undo: undo && (() => act(() => undo(result))) })
      return true
    } catch (error) {
      setToast({ text: error.message, error: true })
      return false
    }
  }

  const settingsChanged = (next, part) => {
    edits.current++
    setSettings(next)
    if (part === 'all') reloadAll.current()
    else ({ agenda, news, mail })[part].reload()
  }
  const setPrefs = (changes, sent = changes) => {
    edits.current++
    const before = prefs
    setSettings(s => ({ ...s, prefs: { ...s.prefs, ...changes } }))
    act(async () => {
      try {
        await call('savePrefs', sent)
      } catch (error) {
        // Niet bewaard: toon weer wat er echt staat, behalve wat je intussen opnieuw koos.
        setSettings(s => ({ ...s, prefs: { ...s.prefs, ...Object.fromEntries(Object.keys(changes).filter(k => s.prefs[k] === changes[k]).map(k => [k, before[k]])) } }))
        throw error
      }
      if ('mailCount' in changes) mail.reload()
    })
  }

  const saveHome = list => setPrefs({ homes: { ...prefs.homes, [device]: list } }, { homes: { [device]: list } })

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
      agenda.reload({ quiet: true }) // hun blokken in de agenda veranderen mee
    }
  }
  // `changed` zegt wat er echt wijzigde, zodat je niets overschrijft wat je op een ander toestel deed.
  const shownTasks = useRef([])
  shownTasks.current = tasks.data || []
  const saveTasks = (list, from = shownTasks.current) =>
    changeTasks('saveTasks', withChanges(list, from), all => [...all.filter(t => !list.some(x => x.id === t.id)), ...list.filter(t => t.id)])
  const deleteTasks = list => {
    const ids = list.map(t => t.id)
    return changeTasks('deleteTasks', ids, all => all.filter(t => !ids.includes(t.id)))
  }
  const removeWithUndo = list =>
    act(() => deleteTasks(list), list.length === 1 ? tr('Taak verwijderd') : tr('{0} taken gewist', list.length), () => saveTasks(list))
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
        next ? tr('Taak klaar, volgende keer {0}', shortDay(next.date, now)) : tr('Taak klaar'),
        async () => {
          await saveTasks([task])
          if (next) await deleteTasks([next])
        }
      )
    },
    onEdit: task => setDialog({ type: 'task', task }),
    onPostpone: task =>
      act(() => saveTasks([{ ...task, date: addDays(today, 1) }]), tr('Verplaatst naar morgen'), () => saveTasks([task])),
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
    if (event.task) tasks.reload()
    return saved
  }
  // Een taak heeft één blok: stond er al een, dan komt dat terug.
  const takeBack = saved => (saved.before ? saveEvent(saved.before) : deleteEvents(saved))
  // Een taak op een uur: ze krijgt een blok in je agenda en blijft zelf bestaan, om af te vinken.
  const planTask = (task, given) => {
    const block = agenda.data?.events.find(e => e.form?.task === task.id)?.form
    const event = { note: block?.note, location: block?.location, color: block?.color ?? subjects.find(s => s.id === task.subject)?.color ?? 0, ...given, id: blockId(task), task: task.id }
    const known = shownTasks.current.find(t => t.id === task.id)
    return act(
      async () => {
        const moved = { ...task, title: event.title, date: event.date, ...(!task.repeat && { since: event.date }) }
        if (!known || withChanges([moved], [known])[0].changed.length > 0) await saveTasks([moved])
        return saveEvent(event)
      },
      event.start ? tr('Ingepland: {0} om {1}', shortDay(event.date, now), event.start) : tr('Ingepland: {0}', shortDay(event.date, now)),
      async saved => {
        await takeBack(saved)
        await (known ? saveTasks([known]) : deleteTasks([task]))
      }
    )
  }
  // Loop je achter, dan schuiven de open blokken van vandaag op vanaf nu.
  const late = timer => (!timer && agenda.data && tasks.data ? catchUp(tasks.data, agenda.data.events, now.getTime(), prefs) : null)
  const shiftBlocks = ({ moves, lost }) => {
    const before = [...moves.map(m => m.event), ...lost].map(e => e.form)
    return act(
      async () => {
        for (const { event, start, end } of moves) await saveEvent({ ...event.form, start, end })
        for (const event of lost) await deleteEvents(event.form)
      },
      lost.length > 0
        ? tr('Opgeschoven. Geen plek meer voor: {0}.', lost.map(e => e.title).join(', '))
        : tr('Opgeschoven. Je volgende blok begint om {0}.', moves[0].start),
      async () => {
        for (const event of before) await saveEvent(event)
      }
    )
  }
  const often = item => (item.repeat ? tr('{0} vanaf ', REPEATS[item.repeat].toLowerCase()) : '')
  const quickAdd = item =>
    item.kind === 'event'
      ? act(
          () => Promise.all([item.date, ...(item.also || [])].map(date => saveEvent({ ...item, date }))),
          tr('Afspraak {0}{1} om {2}', often(item), [item.date, ...(item.also || [])].map(date => shortDay(date, now)).join(tr(' en ')), item.start),
          list => Promise.all(list.map(deleteEvents))
        )
      : act(
          async () => {
            const known = new Set((tasks.data || []).map(t => t.id))
            const all = await call('saveTasks', [item.date, ...(item.also || [])].map(date => ({ ...item, date })))
            tasks.reload()
            return all.filter(t => !known.has(t.id) && t.title === item.title)
          },
          item.date ? tr('Taak {0}{1}', often(item) || tr('voor '), shortDay(item.date, now)) : tr('Taak toegevoegd'),
          deleteTasks
        )

  const showRead = (message, read) =>
    mail.mutate(data => {
      const changed = data.messages.some(m => m.uid === message.uid && m.unread === read)
      return {
        unread: Math.max(0, data.unread + (changed ? (read ? -1 : 1) : 0)),
        messages: data.messages.map(m => (m.uid === message.uid ? { ...m, unread: !read } : m))
      }
    })
  // Slepen in de kalender. Een taak op een uur komt in je agenda, op een dag schuift ze gewoon mee.
  const moveItem = (kind, item, date, start, minutes) => {
    if (kind === 'task' && start) return planTask(item, { title: item.title, date, start, end: addMinutes(start, minutes) })
    if (kind === 'task') return item.date === date ? undefined : act(() => saveTasks([{ ...item, date }]), tr('Verplaatst naar {0}', shortDay(date, now)), () => saveTasks([item]))
    const { form } = item
    if (form.exam) return setToast({ text: tr('Open het examen om de dag te veranderen. Dan schuift je studieplan mee.') })
    if (form.repeat) {
      if (item.on === date && (!start || form.start === start)) return undefined
      // Van een reeks verschuift alleen deze ene keer.
      const { id, repeat, until, skip = [], ...once } = form
      const single = { ...once, date, ...(start && { start, end: form.start && !form.end ? '' : addMinutes(start, minutes) }) }
      return act(
        async () => {
          const saved = await saveEvent(single)
          await saveEvent({ ...form, skip: [...skip, item.on] })
          return saved
        },
        tr('Alleen deze keer verplaatst naar {0}', shortDay(date, now)),
        async saved => {
          await saveEvent(form)
          await deleteEvents(saved)
        }
      )
    }
    if (form.date === date && (!start || form.start === start)) return undefined
    const moved = { ...form, date, ...(start && { start, end: form.start && !form.end ? '' : addMinutes(start, minutes) }) }
    return act(() => saveEvent(moved), start || form.start ? tr('Verplaatst naar {0} om {1}', shortDay(date, now), start || form.start) : tr('Verplaatst naar {0}', shortDay(date, now)), () => saveEvent(form))
  }

  const markRead = (message, read) => {
    showRead(message, read)
    mail.reload()
  }

  // Weg uit de inbox: meteen van het scherm, en terug als je je bedenkt. Op een groot scherm opent de volgende.
  const moveMail = (message, to) => {
    const { messages: all = [] } = mail.data || {}
    const groups = prefs.mailGroups && groupMail(all, prefs.mailSenders)
    const messages = groups ? [...groups.important, ...groups.normal, ...groups.bulk] : all // zoals je ze ziet
    const at = messages.findIndex(m => m.uid === message.uid)
    if (dialog?.type === 'message') setDialog(null)
    if (reading?.uid === message.uid) setReading(at < 0 ? null : messages[at + 1] || messages[at - 1] || null)
    mail.mutate(data => data && { unread: Math.max(0, data.unread - (at >= 0 && messages[at].unread ? 1 : 0)), messages: data.messages.filter(m => m.uid !== message.uid) })
    act(
      async () => {
        try {
          return await call('moveMessage', { uid: message.uid, to })
        } finally {
          mail.reload()
        }
      },
      { trash: tr('Naar de prullenbak'), junk: tr('Naar je spammap') }[to] || tr('Gearchiveerd'),
      async ({ undo }) => {
        if (!undo) throw new Error(tr('Dit bericht staat al in de andere map. Haal het terug in je mailapp.'))
        await call('restoreMessage', { uid: undo, from: to })
        mail.reload()
      }
    )
  }
  // Vanuit de lijst op gelezen of ongelezen, zonder de mail te openen.
  const markMail = (message, read) =>
    act(async () => {
      showRead(message, read)
      try {
        await call('markMessage', { uid: message.uid, read })
      } finally {
        mail.reload()
      }
    })
  const compose = draft => setDialog({ type: 'compose', draft })
  const chooseSender = ({ address, name }, kind) => {
    const before = prefs.mailSenders
    if (dialog?.type === 'message') setDialog(null) // op een telefoon zie je zo waar de mail nu staat
    const save = async mailSenders => {
      edits.current++
      setSettings(await call('savePrefs', { mailSenders }))
    }
    act(
      () => save(withSender(before, address, kind)),
      { important: tr('{0} staat voortaan bij belangrijk', name), bulk: tr('{0} staat voortaan bij reclame', name) }[kind] || tr('{0} wordt weer automatisch ingedeeld', name),
      () => save(before)
    )
  }
  const mailActions = { onRead: markRead, onReply: compose, onMove: moveMail, senders: prefs.mailSenders, onSender: chooseSender }

  // Focus: een sessie starten, en na elke ronde kiezen wat er komt.
  const { timer } = focus
  const working = timer?.phase === 'focus' && isRunning(timer)
  const focusTask = timer?.task ? (tasks.data || []).find(t => t.id === timer.task && !t.done) : undefined
  // `work`: hoe lang een volgende ronde duurt, als deze een korte aanloop is.
  const startFocus = (task, minutes = task.minutes || prefs.focusMinutes, work = undefined) => {
    unlock()
    setDialog(null)
    const worked = working ? Math.round(spent(timer, Date.now() + focus.offset) / MINUTE) : 0
    return act(
      async () => {
        await focus.start({ minutes: Math.min(240, minutes), work, task: task.id, title: task.title, subject: task.subject })
        setFocusOpen(true)
      },
      worked > 0 ? tr('Je vorige sessie is bewaard: {0}', duration(worked)) : undefined
    )
  }
  const nextFocus = (next, taskDone) =>
    act(async () => {
      unlock()
      const same = { task: timer.task, title: timer.title, subject: timer.subject, work: timer.work }
      if (next === 'break') return focus.start({ ...same, phase: 'break', minutes: breakAfter(timer.round, prefs, timer.work), round: timer.round })
      if (next === 'focus' && !taskDone && (!timer.task || focusTask)) return focus.start({ ...same, minutes: timer.work, round: timer.round + 1 })
      await focus.act('stop')
      setFocusOpen(false)
      if (next === 'focus') selectTab(sections.includes('focus') ? 'focus' : 'home')
      return null
    })
  // Eén regel over waar je bent gebleven: de nieuwe vervangt de vorige.
  const finishTask = (task, { done, note, hard }) =>
    act(async () => {
      const mark = tr('Gebleven bij: {0}', '').trim()
      const rest = task.note.split('\n').filter(line => line && !line.startsWith(mark))
      const noted = note ? { ...task, note: [...rest, tr('Gebleven bij: {0}', note)].join('\n') } : task
      if (done) await toggle(noted, tasks.data || [])
      else if (note) await saveTasks([noted])
      const exam = hard && exams.find(e => e.id === task.exam)
      const again = exam && extraReview(task, exam, today)
      if (again) await saveTasks([again])
    })
  const stopFocus = () =>
    act(
      async () => {
        const before = timer
        await focus.act('stop')
        setFocusOpen(false)
        return before
      },
      timer?.phase === 'focus' && spent(timer, Date.now() + focus.offset) >= MINUTE ? tr('Sessie gestopt. Je tijd telt mee.') : undefined
    )
  const calm = prefs.calmFocus && working && peek !== timer.startedAt ? { until: endsAt(timer) } : null

  // Een gedachte die je opzij zet. Staat er een dag of uur in, dan komt ze meteen op de juiste plek.
  const park = text =>
    act(async () => {
      const item = parseQuick(text, { day: '', today, duration: prefs.duration })
      if (item?.kind === 'event') return saveEvent(item)
      return saveTasks([item?.date ? item : { title: text, date: '', parked: today }])
    })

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
        act(() => change('deleteSubject', subject.id), tr('{0} verwijderd', subject.name), () => change('saveSubject', subject))
      }}
    />
  )
  // `newName`: de naam van een vak dat er samen met het examen bij komt.
  const saveExam = (exam, plan, newName) =>
    act(
      async () => {
        const taken = subjects.map(s => s.color)
        const free = [0, 1, 2, 3, 4, 5].find(c => !taken.includes(c)) ?? subjects.length % 6
        const subject = newName ? (await change('saveSubject', { id: `vak-${exam.id}`, name: newName, color: free })).id : exam.subject
        await change('saveExam', { ...exam, subject })
        if (plan.length > 0) await saveTasks(plan.map(task => ({ ...task, subject, exam: exam.id })))
        agenda.reload()
        setDialog(null)
      },
      plan.length > 0 ? tr('Plan bewaard: {0} blokken staan bij je taken', plan.length) : tr('Bewaard')
    )
  // Studieblokken opnieuw verdelen, rond je afspraken en je andere examens. Zonder `only` voor elk examen.
  const spread = async (list, only, from = today) => {
    const last = list.map(e => e.date).sort().at(-1)
    const events = last > today ? await eventsBetween(today, last).catch(() => near || agenda.data?.events || []) : []
    return replanAll(shownTasks.current, list, { today: from, events, now: Date.now(), prefs, only })
  }
  const replanExams = async (list = exams, only) => {
    const moved = await spread(list, only)
    if (moved.length === 0) return setToast({ text: tr('Je studieplan klopt al.') })
    const before = shownTasks.current.filter(t => moved.some(m => m.id === t.id))
    return act(() => saveTasks(moved), tr('{0} opnieuw verdeeld', count(moved.length, 'studieblok', 'studieblokken')), () => saveTasks(before))
  }
  // Verandert de datum van een examen, dan schuiven de open blokken mee.
  const updateExam = async exam => {
    const old = exams.find(e => e.id === exam.id)
    const open = shownTasks.current.filter(t => t.exam === exam.id && !t.done)
    const shift = open.length > 0 && exam.date > today && (old.date !== exam.date || String(old.weekdays) !== String(exam.weekdays))
    const moved = shift ? await spread(exams.map(e => (e.id === exam.id ? exam : e)), [exam.id]) : []
    const before = shownTasks.current.filter(t => moved.some(m => m.id === t.id))
    return act(
      async () => {
        await change('saveExam', exam)
        if (moved.length > 0) await saveTasks(moved)
        agenda.reload()
        setDialog(null)
      },
      moved.length > 0 ? tr('Bewaard, en {0} verschoven', count(moved.length, 'studieblok', 'studieblokken')) : tr('Bewaard'),
      moved.length > 0 ? async () => {
        await change('saveExam', old)
        await saveTasks(before)
        agenda.reload()
      } : undefined
    )
  }
  const cleanStudy = open => act(() => deleteTasks(open), tr('{0} opgeruimd', count(open.length, 'studieblok', 'studieblokken')), () => saveTasks(open))
  // Vragen om jezelf te testen. Wat je tijdens een test doet, telt mee als studietijd als er geen sessie loopt.
  const cardsOf = subject => cards.filter(c => (subject ? c.subject === subject : !subjects.some(s => s.id === c.subject)))
  const endQuiz = session => {
    setDialog(null)
    if (session.minutes > 0 && !timer) act(() => change('saveSession', { ...session, day: dayKey(new Date(session.start)) }).then(focus.reload))
  }
  const deleteCard = card => act(() => change('deleteCards', [card.id]), tr('Vraag verwijderd'), () => change('saveCards', [card]))
  const deleteExam = (exam, open) => {
    setDialog(null)
    act(
      async () => {
        await change('deleteExam', exam.id)
        if (open.length > 0) await deleteTasks(open)
        agenda.reload()
      },
      tr('{0} verwijderd', exam.title),
      async () => {
        await change('saveExam', exam)
        if (open.length > 0) await saveTasks(open)
        agenda.reload()
      }
    )
  }

  // Afspraken buiten de maand die je bekijkt: voor een vrij moment, je dagplan en je studieplan.
  const eventsBetween = (fromDay, toDay) => call('agenda', { fromDay, toDay, once: true }).then(data => placed(data).events)
  const [near, setNear] = useState(null)
  const span = { day: 3, newExam: 180, exam: 180 }[dialog?.type]
  useEffect(() => {
    setNear(null)
    if (span) eventsBetween(today, addDays(today, span)).then(setNear, () => setNear(false))
  }, [span, today])

  const busy = agenda.loading || tasks.loading || news.loading || mail.loading
  const close = () => setDialog(open => open?.back || null) // na een blok ben je terug bij je examen
  const openSettings = page => setDialog({ type: 'settings', page })
  const newEvent = event => setDialog({ type: 'event', event: { date: day, ...event } })
  const planDetails = item =>
    item?.kind === 'task' ? setDialog({ type: 'task', task: { title: item.title, date: item.date, repeat: item.repeat || '' } }) : newEvent(item)
  const editEvent = event =>
    setDialog(event.form.exam ? { type: 'exam', id: event.form.exam } : { type: 'event', event: event.form, on: event.on })
  const selectTab = next => {
    setToast(old => (old?.error ? old : null)) // een melding hoort bij de pagina waar je was
    setPicked(next)
    if (pageFromUrl() !== next) window.location.hash = next
    if (next === 'home') setDay(today)
    scroller().scrollTo(0, 0)
  }
  // Waar een melding je brengt: een onderdeel, je sessie, of het plannen en afsluiten van je dag.
  const planDay = part => setDialog({ type: 'day', part })
  const go = useRef()
  go.current = page => {
    const special = SPECIAL.includes(page)
    selectTab(sections.includes(page) ? page : 'home')
    if (special) focus.reload()
    if (page === 'session') setFocusOpen(true)
    else if (special) planDay(page)
  }
  useEffect(() => {
    if (!ready) return
    if (SPECIAL.includes(pageFromUrl())) go.current(pageFromUrl())
    onNotice(page => go.current(page))
  }, [ready])
  const endWelcome = () => {
    setWelcome(false)
    setPrefs({ welcomed: true })
  }
  const savePlan = (list, days, events) => {
    const before = (tasks.data || []).filter(t => list.some(x => x.id === t.id))
    const fresh = list.filter(t => !before.some(x => x.id === t.id))
    const { plannedDay, closedDay, planBlocks } = prefs
    const placed = []
    return act(
      async () => {
        if (list.length > 0) await saveTasks(list)
        try {
          for (const event of events) placed.push(await saveEvent(event))
        } catch (error) {
          // Alles of niets: anders staat een blok er bij een nieuwe poging twee keer.
          for (const event of placed.splice(0)) await takeBack(event).catch(() => {})
          throw error
        }
        setPrefs(days)
        setDialog(null)
      },
      days.closedDay ? tr('Tot morgen. Alles staat klaar.') : tr('Je dag staat klaar'),
      async () => {
        for (const event of placed) await takeBack(event)
        if (before.length > 0) await saveTasks(before)
        if (fresh.length > 0) await deleteTasks(fresh)
        setPrefs({ plannedDay, closedDay, planBlocks })
      }
    )
  }
  keys.current = {
    'cmd+k': () => setDialog({ type: 'search' }),
    '/': () => setDialog({ type: 'search' }),
    ...(toast?.undo && { 'cmd+z': undoLast }),
    n: () => setDialog({ type: 'task', task: { date: tab === 'agenda' ? day : today } }),
    a: () => newEvent({}),
    f: () => (timer ? setFocusOpen(true) : selectTab(sections.includes('focus') ? 'focus' : 'home')),
    p: () => planDay(isEvening(now) ? 'close' : 'plan'),
    '?': () => setDialog({ type: 'shortcuts' }),
    ...Object.fromEntries(['home', ...sections].map((id, i) => [String(i + 1), () => selectTab(id)]))
  }
  useEffect(() => {
    if (!timer) document.title = tab === 'home' ? tr('Mijn Dashboard') : `${TABS[tab].label} | ${tr('Mijn Dashboard')}`
  }, [tab, !timer])
  useEffect(() => {
    const box = scroller()
    const onScroll = () => setScrolled(box.scrollTop > 12)
    // Het toetsenbord kan de hele pagina opschuiven. Zet haar terug zodra het dicht is.
    const settle = () => window.scrollY && !document.activeElement?.matches('input, textarea, select') && window.scrollTo(0, 0)
    box.addEventListener('scroll', onScroll, { passive: true })
    window.visualViewport?.addEventListener('resize', settle)
    return () => {
      box.removeEventListener('scroll', onScroll)
      window.visualViewport?.removeEventListener('resize', settle)
    }
  }, [])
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
              exams={exams}
              onExam={exam => setDialog({ type: 'exam', id: exam.id })}
              sessions={sessions}
              focus={focus}
              prefs={prefs}
              now={now}
              onStart={startFocus}
              onChoose={() => selectTab(sections.includes('focus') ? 'focus' : 'tasks')}
              onOpen={() => setFocusOpen(true)}
              onPlan={planDay}
              behind={late(focus.timer)}
              onShift={shiftBlocks}
              onNewTask={() => setDialog({ type: 'task', task: { date: today } })}
            />
          )
        }
        items={prefs.homes[device]}
        onChange={saveHome}
        onRemoved={before => act(() => {}, tr('Widget verwijderd'), () => saveHome(before))}
        agenda={agenda}
        tasks={tasks}
        study={study}
        onExam={exam => setDialog({ type: 'exam', id: exam.id })}
        onNewExam={() => setDialog({ type: 'newExam' })}
        onTest={subject => setDialog({ type: 'quiz', subject })}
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
        onPlan={planDay}
        exams={exams}
        onExam={exam => setDialog({ type: 'exam', id: exam.id })}
        onReplan={() => replanExams()}
        onClean={cleanStudy}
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
        onReplan={() => replanExams()}
        onClean={cleanStudy}
        onSession={session => setDialog({ type: 'session', session })}
        onSubject={({ id, name, color }) => setNewSubject({ subject: { id, name, color } })}
        onNewSubject={askSubject}
        onDeck={subject => setDialog({ type: 'deck', subject })}
        onTest={subject => setDialog({ type: 'quiz', subject })}
        onNewCards={subject => setDialog({ type: 'newCards', subject })}
      />
    ),
    news: () => (
      <News key="news" {...news} now={now} feeds={settings?.feeds} prefs={prefs} onSettings={() => openSettings('news')} />
    ),
    mail: () => (
      <Mail
        key="mail"
        {...mail}
        groups={prefs.mailGroups}
        senders={prefs.mailSenders}
        now={now}
        openUid={!compact && tab === 'mail' ? reading?.uid : undefined}
        onOpen={message => (!compact && tab === 'mail' ? setReading(message) : setDialog({ type: 'message', message }))}
        onSettings={() => openSettings('mail')}
        onArchive={message => moveMail(message, 'archive')}
        onMark={markMail}
        onCompose={() => compose({})}
        onReadAll={() => setDialog({ type: 'readAll' })}
      />
    )
  }
  const taskFromMail = message =>
    setDialog({ type: 'task', task: { title: message.subject, note: tr('E-mail van {0}', message.from), date: today } })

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
        onMove={moveItem}
      />
    ),
    mail: () => (
      <section className="panel reader" key="reader" aria-label={tr('Geopende e-mail')}>
        {reading ? (
          <>
            <h2>{reading.subject}</h2>
            <Message
              key={reading.uid}
              message={reading}
              images={prefs.mailImages}
              onClose={() => setReading(null)}
              {...mailActions}
              onTask={taskFromMail}
            />
          </>
        ) : (
          <Empty icon="mail">{tr('Kies links een e-mail om hem hier te lezen.')}</Empty>
        )}
      </section>
    )
  }

  // Home staat in het midden van de balk, met de onderdelen links en rechts.
  const inBar = sections.slice(0, IN_BAR)
  const half = Math.ceil(inBar.length / 2)
  const tabButton = id => {
    const n = id === 'mail' && !calm ? waiting(mail.data, prefs) : 0
    return (
      <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => selectTab(id)}>
        <Icon name={TABS[id].icon} />
        {TABS[id].label}
        {n > 0 && (
          <b className="badge" aria-label={tr('{0} ongelezen', n)}>
            {n > 99 ? '99+' : n}
          </b>
        )}
      </button>
    )
  }

  return (
    <Trouble.Provider value={toast?.error ? toast.text : null}>
    <Subjects value={subjects}>
      <div className="app" data-scrolled={scrolled || undefined}>
        <header className="top">
          <div className="top-title">
            <Logo />
            <div>
              {tab === 'home' || (tab === 'agenda' && compact) ? (
                <>
                  <h1>
                    {tab === 'home' ? `${greeting(now.getHours())} ${prefs.name}`.trim() : dayName(day, now)}{' '}
                    <span>{tab === 'home' ? fullDay(today) : [0, 1, -1].some(n => day === addDays(today, n)) ? fullDay(day) : dayAndMonth(fromKey(day))}</span>
                  </h1>
                  {agenda.data && tab !== 'home' && (
                    <Brief
                      events={agenda.data.events}
                      tasks={tasks.data || []}
                      unread={calm ? 0 : waiting(mail.data, prefs)}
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
          </div>
          {!compact && settings && (
            <nav className="topnav glass" aria-label={tr('Onderdelen')}>
              <button aria-current={tab === 'home' ? 'page' : undefined} onClick={() => selectTab('home')}>
                <Icon name="home" />
                {tr('Home')}
              </button>
              {sections.map(tabButton)}
            </nav>
          )}
          <div className="toolbar glass">
            <button className="round" aria-label={tr('Zoeken')} title={tr('Zoeken')} onClick={() => setDialog({ type: 'search' })} disabled={!settings}>
              <Icon name="search" />
            </button>
            <button
              className={busy ? 'round busy' : 'round'}
              aria-label={tr('Verversen')}
              title={tr('Verversen')}
              onClick={() => reloadAll.current()}
              disabled={busy}
            >
              <Icon name="refresh" />
            </button>
            <button
              className="round"
              aria-label={tr('Instellingen')}
              title={tr('Instellingen')}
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
              {tr('Geen verbinding. Staat Tailscale aan?')} {lastSeen() && tr('Je ziet je gegevens van {0}.', when(lastSeen(), now))}
            </span>
            <button className="text" onClick={() => reloadAll.current()}>
              {tr('Opnieuw')}
            </button>
          </p>
        )}

        <main tabIndex={-1} className={compact ? undefined : 'page'} data-page={tab}>
          {settings && calm && (tab === 'mail' || tab === 'news') ? (
            <section className="panel calm">
              <h2>{timer.title || tr('Je bent aan het focussen')}</h2>
              <p>
                {calm.until ? tr('{0} wacht tot je klaar bent, om {1}.', TABS[tab].label, when(calm.until, now)) : tr('{0} wacht tot je klaar bent.', TABS[tab].label)}
              </p>
              <button className="filled" onClick={() => setFocusOpen(true)}>
                {tr('Terug naar je sessie')}
              </button>
              <button className="text" onClick={() => setPeek(timer.startedAt)}>
                {tr('Toch openen')}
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

        <div role="status">
          {toast && (
            <div
              className="toast glass"
              onPointerEnter={event => event.pointerType === 'mouse' && setHeld(true)}
              onPointerLeave={() => setHeld(false)}
              onFocus={() => setHeld(true)}
              onBlur={() => setHeld(false)}
            >
              <span>{toast.text}</span>
              {toast.undo && (
                <button className="text" onClick={undoLast}>
                  {tr('Ongedaan maken')}
                </button>
              )}
            </div>
          )}
        </div>

        {compact && settings && (
          <nav className="tabbar glass" aria-label={tr('Onderdelen')}>
            <div>{inBar.slice(0, half).map(tabButton)}</div>
            <button className="home" aria-label={tr('Home')} title={tr('Home')} aria-current={tab === 'home' ? 'page' : undefined} onClick={() => selectTab('home')}>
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
            task={tasks.data?.find(t => t.id === dialog.event.task)}
            onSave={dialog.task && (async event => {
              if (!(await planTask(dialog.task, event))) return false
              close()
              setDay(event.date)
              return true
            })}
            onSaved={event => {
              close()
              if (!event.id) setDay(event.date)
              agenda.reload()
              if (event.task) tasks.reload()
            }}
            onToggleTask={task => {
              close()
              taskActions.onToggle(task)
            }}
            onTask={taskActions.onEdit}
            onDelete={event => {
              close()
              act(() => deleteEvents(event), tr('Afspraak verwijderd'), () => saveEvent(event))
            }}
          />
        )}
        {dialog?.type === 'task' && (
          <TaskDialog
            task={dialog.task}
            today={today}
            onClose={close}
            onSave={async task => {
              const saved = await act(() => saveTasks([task], [dialog.task]), !dialog.task.id && tr('Taak toegevoegd'))
              if (saved) close()
              return saved
            }}
            onDelete={list => {
              close()
              removeWithUndo(list)
            }}
            onNewSubject={askSubject}
            onFocus={startFocus}
            onSchedule={async task => {
              const minutes = task.minutes || prefs.duration
              const { dayEnd } = prefs
              const dayStart = Math.min(Math.max(prefs.dayStart, prefs.workStart), dayEnd - 1)
              const from = task.date > today ? task.date : today
              const events = await eventsBetween(from, addDays(from, 15))
              const block = events.find(e => e.form?.task === task.id)?.form
              const free = findSlot(events, from, { now: Date.now(), minutes, dayStart, dayEnd }) || { date: from, start: '09:00' }
              setDialog({
                type: 'event',
                event: { note: block?.note, location: block?.location, color: block?.color ?? subjects.find(s => s.id === task.subject)?.color ?? 0, title: task.title, ...free, end: addMinutes(free.start, minutes) },
                task
              })
            }}
          />
        )}
        {dialog?.type === 'day' && tasks.data && (
          <DayDialog
            key={dialog.part}
            part={dialog.part}
            now={now}
            tasks={tasks.data}
            events={near || agenda.data?.events || []}
            known={near && true}
            exams={exams}
            sessions={sessions}
            prefs={prefs}
            spread={(only, from) => spread(exams, only, from)}
            onEvent={event => act(() => saveEvent(event))}
            onSave={savePlan}
            onClose={close}
          />
        )}
        {dialog?.type === 'message' && (
          <MessageDialog
            message={dialog.message}
            images={prefs.mailImages}
            onClose={close}
            {...mailActions}
            onTask={taskFromMail}
          />
        )}
        {dialog?.type === 'compose' && (
          <Compose
            draft={dialog.draft}
            from={settings.mail?.user}
            onClose={close}
            onSent={({ saved, rejected = [] }) => {
              setDialog(open => (open === dialog ? null : open)) // je kunt intussen al iets anders geopend hebben
              setToast(
                rejected.length > 0
                  ? { text: tr('Niet afgeleverd bij {0}. De anderen kregen je mail wel.', rejected.join(', ')), error: true }
                  : { text: saved ? tr('Verstuurd') : tr('Verstuurd, maar niet bewaard bij je verzonden mail.') }
              )
              mail.reload()
            }}
            onFailed={text => setToast({ text: `${text} ${tr('Wat je schreef, staat nog klaar.')}`, error: true })}
          />
        )}
        {dialog?.type === 'readAll' && (
          <ReadAll
            onClose={close}
            onRead={days => {
              close()
              return act(
                async () => {
                  const uids = await call('markAllRead', days)
                  mail.reload()
                  return uids
                },
                tr('Alles bijgewerkt'),
                async uids => {
                  await call('markUnread', uids)
                  mail.reload()
                }
              )
            }}
          />
        )}
        {dialog?.type === 'newExam' && (
          <NewExam
            today={today}
            now={now}
            events={near || agenda.data?.events || NOTHING}
            tasks={tasks.data || NOTHING}
            exams={exams}
            prefs={prefs}
            onSave={saveExam}
            onNewSubject={askSubject}
            onClose={close}
          />
        )}
        {dialog?.type === 'session' && (
          <SessionDialog
            session={dialog.session}
            now={now}
            onSave={async session => {
              const old = dialog.session.start
              const saved = await act(async () => {
                await change('saveSession', session)
                if (old && old !== session.start) await change('deleteSession', old)
                focus.reload()
              }, old ? undefined : tr('Studietijd toegevoegd'))
              if (saved) close()
              return saved
            }}
            onDelete={session => {
              close()
              act(() => change('deleteSession', session.start).then(focus.reload), tr('Sessie verwijderd'), () => change('saveSession', session).then(focus.reload))
            }}
            onNewSubject={askSubject}
            onClose={close}
          />
        )}
        {dialog?.type === 'deck' && (
          <DeckDialog
            subject={dialog.subject}
            cards={cardsOf(dialog.subject)}
            prefs={prefs}
            onPrefs={setPrefs}
            onTest={() => setDialog({ type: 'quiz', subject: dialog.subject })}
            onNew={() => setDialog({ type: 'newCards', subject: dialog.subject })}
            onSave={card => act(() => change('saveCards', [card]))}
            onDelete={deleteCard}
            onClose={close}
          />
        )}
        {dialog?.type === 'newCards' && (
          <NewCards
            subject={dialog.subject}
            onSave={async (list, subject) => (await act(() => change('saveCards', list), tr('{0} bewaard', count(list.length, 'vraag', 'vragen')))) && (setDialog({ type: 'deck', subject }), true)}
            onNewSubject={askSubject}
            onClose={close}
          />
        )}
        {dialog?.type === 'quiz' && (
          <Quiz
            cards={cardsOf(dialog.subject)}
            subject={dialog.subject}
            today={today}
            prefs={prefs}
            onUndo={card => act(() => change('saveCards', [card]))}
            onGrade={(card, known) => act(() => change('gradeCard', { id: card.id, known }))}
            onClose={endQuiz}
          />
        )}
        {dialog?.type === 'exam' && exams.some(e => e.id === dialog.id) && (
          <ExamDetails
            exam={exams.find(e => e.id === dialog.id)}
            tasks={tasks.data || []}
            today={today}
            now={now}
            onTask={task => setDialog({ type: 'task', task, back: dialog })}
            onReplan={form => replanExams(exams.map(e => (e.id === form.id ? form : e)), [form.id])}
            onClean={cleanStudy}
            onDelete={deleteExam}
            onSave={updateExam}
            cards={dueCards(cards, today).filter(c => c.subject && c.subject === exams.find(e => e.id === dialog.id).subject).length}
            onTest={subject => setDialog({ type: 'quiz', subject })}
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
            onDeck={subject => setDialog({ type: 'deck', subject })}
            onClose={close}
          />
        )}
        {dialog?.type === 'shortcuts' && <Shortcuts sections={sections.map(id => TABS[id].label)} onClose={close} />}
        {dialog?.type === 'settings' && (
          <Settings settings={settings} start={dialog.page} onPrefs={setPrefs} onChange={settingsChanged} onShortcuts={() => setDialog({ type: 'shortcuts', back: dialog })} onClose={close} />
        )}
        {subjectDialog}
        {welcome && settings && (
          <Welcome
            prefs={prefs}
            guess={settings.guessLanguage}
            connected={{ exam: exams.length > 0, agenda: settings.calendars.length > 0, mail: Boolean(settings.mail), notices: false }}
            onPrefs={setPrefs}
            onTasks={async titles => {
              const items = titles.map(title => ({ id: crypto.randomUUID(), note: '', ...(parseQuick(title, { day: today, today, duration: prefs.duration }) || { kind: 'task', title, date: today }) }))
              const list = items.filter(item => item.kind === 'task').map((task, i) => ({ ...task, done: '', important: false, ...(task.date === today && { top: today, rank: i + 1 }) }))
              return (await act(async () => {
                if (list.length > 0) await saveTasks(list)
                for (const event of items.filter(item => item.kind === 'event')) await saveEvent(event)
                setPrefs({ plannedDay: today })
              })) && list.filter(t => t.date === today)
            }}
            onOpen={key => (key === 'exam' ? setDialog({ type: 'newExam' }) : openSettings(key))}
            onStart={task => {
              endWelcome()
              startFocus(task)
            }}
            onClose={endWelcome}
          />
        )}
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
            questions={timer.subject ? dueCards(cardsOf(timer.subject), today).length : 0}
            onQuestions={type => setDialog({ type, subject: timer.subject })}
            onPark={park}
            onAction={(action, minutes) => act(() => focus.act(action, minutes))}
            onStop={stopFocus}
          />
        )}
      </div>
    </Subjects>
    </Trouble.Provider>
  )
}
