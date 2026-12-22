const { count, tr } = require('../shared/i18n')
const { randomUUID } = require('node:crypto')
const { UserError } = require('./errors')
const { addDays, dayKey, eventsOnDay, fromKey } = require('../shared/dates')
const { MINUTE, duration, total } = require('../shared/focus')
const { cleanPrefs } = require('../shared/prefs')
const { groupTasks } = require('../shared/tasks')

const EVERY = 5 * 1000
const AGENDA_EVERY = MINUTE
const LATE = 10 * MINUTE // stond de computer uit, dan heeft een oude melding geen zin meer
const EXAM_SOON = 7
const MAX_DEVICES = 20

const clockTime = ms => new Date(ms).toTimeString().slice(0, 5)

function morning({ events, tasks, exams, today, now, details }) {
  if (!details) return tr('Je dag staat klaar.')
  const timed = eventsOnDay(events, today).filter(e => !e.allDay && e.start > now && !e.form?.exam && !e.form?.task)
  const open = groupTasks(tasks, today).today
  const exam = [...exams].filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
  const days = exam && Math.round((fromKey(exam.date) - fromKey(today)) / 86400000)
  const lines = [
    timed.length === 1 && tr('Om {0}: {1}.', clockTime(timed[0].start), timed[0].title),
    timed.length > 1 && tr('{0}, eerst {1} om {2}.', count(timed.length, 'afspraak', 'afspraken'), timed[0].title, clockTime(timed[0].start)),
    open.length > 0 && tr('{0}. Begin met {1}.', count(open.length, 'taak', 'taken'), open[0].title),
    exam && days === 0 && (exam.start ? tr('Vandaag om {0}: {1}. Succes!', exam.start, exam.title) : tr('Vandaag: {0}. Succes!', exam.title)),
    exam && days > 0 && days <= EXAM_SOON && tr('Nog {0} tot {1}.', count(days, 'dag', 'dagen'), exam.title)
  ].filter(Boolean)
  return lines.join(' ') || tr('Je dag is nog leeg. Wat wil je af krijgen?')
}

function evening({ tasks, sessions, today, details }) {
  if (!details) return tr('Kijk terug en zet morgen klaar.')
  const done = tasks.filter(t => t.done === today).length
  const minutes = total(sessions.filter(s => s.day === today))
  const open = groupTasks(tasks, today).today.length
  const good = [done > 0 && tr('{0} af', count(done, 'taak', 'taken')), minutes > 0 && tr('{0} gefocust', duration(minutes))].filter(Boolean)
  return [good.length > 0 && `${good.join(tr(' en '))}.`, open > 0 ? tr('Nog {0} open. Zet ze klaar voor morgen.', count(open, 'taak', 'taken')) : tr('Zet morgen klaar.')]
    .filter(Boolean)
    .join(' ')
}

// Wat er na `since` tot en met `now` gemeld moet worden: { tag, title, body, page }.
function dueNotices({ events, tasks, exams, sessions, timer, prefs, since, now }) {
  const due = at => at > since && at <= now
  const today = dayKey(new Date(now))
  const details = prefs.noticeDetails
  const list = []

  if (prefs.noticeEvents) {
    for (const event of events) {
      if (event.allDay || !due(event.start - prefs.noticeEvents * MINUTE)) continue
      const soon = tr('Over {0}', duration(prefs.noticeEvents))
      list.push({
        tag: `event-${event.key}`,
        title: details ? event.title : tr('Afspraak om {0}', clockTime(event.start)),
        body: details ? [tr('{0}, om {1}', soon, clockTime(event.start)), event.location].filter(Boolean).join('\n') : soon,
        page: 'agenda'
      })
    }
  }
  if (prefs.noticeFocus && timer?.phase === 'done' && due(timer.endedAt)) {
    const work = timer.was === 'focus'
    const about = details && timer.title
    list.push({
      tag: 'focus',
      title: work ? tr('Tijd voor pauze') : tr('Je pauze is voorbij'),
      body: work
        ? about ? tr('Je werkte {0} aan {1}.', duration(timer.ran / MINUTE), about) : tr('Je werkte {0}.', duration(timer.ran / MINUTE))
        : about ? tr('Verder met {0}?', about) : tr('Klaar voor de volgende ronde?'),
      page: 'session'
    })
  }
  const daily = time => time && due(+fromKey(today, time))
  if (daily(prefs.noticeMorning)) {
    list.push({ tag: 'day', title: tr('Goedemorgen'), body: morning({ events, tasks, exams, today, now, details }), page: 'plan' })
  }
  if (daily(prefs.noticeEvening) && prefs.closedDay !== today) {
    list.push({ tag: 'day', title: tr('Je dag afsluiten'), body: evening({ tasks, sessions, today, details }), page: 'close' })
  }
  return list
}

// Houdt in de gaten wat er gemeld moet worden, en stuurt het naar elk toestel dat meldingen wil.
// `send(toestel, melding)` geeft false als dat toestel er niet meer is.
function createNotifier({ store, send, publicKey = () => null, clock = Date.now }) {
  const save = changes => store.update({ push: { ...store.data.push, ...changes } })
  const listed = () => ({ key: publicKey(), devices: store.data.push.devices.map(({ id, name }) => ({ id, name })) })
  const drop = ids => save({ devices: store.data.push.devices.filter(d => !ids.includes(d.id)) })

  async function sendAll(devices, notices) {
    const gone = []
    await Promise.all(
      devices.map(async device => {
        for (const notice of notices) {
          try {
            if ((await send(device, notice)) === false) return gone.push(device.id)
          } catch (error) {
            console.error('[melding]', error.statusCode || error.code || error.message)
          }
        }
      })
    )
    if (gone.length > 0) drop(gone)
    return gone.length
  }

  let since = Math.max(clock() - LATE, store.data.push.last || 0)
  let agenda = { at: 0, events: [], own: [] }
  let busy = false
  async function tick(service) {
    if (busy) return
    busy = true
    try {
      const now = clock()
      const { devices } = store.data.push
      if (devices.length > 0) {
        // Wijzigde je zelf iets, dan telt dat meteen.
        const own = [store.data.events, store.data.calendars, store.data.exams]
        if (Math.abs(now - agenda.at) >= AGENDA_EVERY || own.some((list, i) => list !== agenda.own[i])) {
          const today = dayKey(new Date(now))
          const { events } = await service.agenda({ fromDay: today, toDay: addDays(today, 2) })
          agenda = { at: now, events, own }
        }
        const { tasks, exams, sessions } = store.data
        const { timer } = service.focus()
        const prefs = cleanPrefs(store.data.prefs)
        const notices = dueNotices({ events: agenda.events, tasks, exams, sessions, timer, prefs, since: Math.max(since, now - LATE), now })
        if (notices.length > 0) {
          save({ last: now }) // eerst onthouden: liever één melding te weinig dan twee keer dezelfde
          await sendAll(devices, notices)
        }
      }
      since = now
    } catch (error) {
      console.error('[melding]', error)
    } finally {
      busy = false
    }
  }

  return {
    tick,
    start: service => setInterval(() => tick(service), EVERY).unref(),
    methods: {
      notices: listed,
      addDevice: ({ name, subscription }) => {
        const { endpoint, keys } = subscription || {}
        // De Mac-app meldt zelf en heeft geen adres bij een pushdienst nodig.
        const own = publicKey() === null
        if (!own && !(String(endpoint).startsWith('https://') && keys?.p256dh && keys?.auth)) throw new UserError(tr('Dit toestel kan geen meldingen ontvangen.'))
        const others = store.data.push.devices.filter(d => !own && d.subscription.endpoint !== endpoint)
        const device = {
          id: randomUUID(),
          name: String(name || '').trim().slice(0, 60) || tr('Toestel'),
          ...(!own && { subscription: { endpoint, keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) } } })
        }
        save({ devices: [...others, device].slice(-MAX_DEVICES) })
        return { ...listed(), id: device.id }
      },
      removeDevice: id => {
        drop([id])
        return listed()
      },
      testNotice: async id => {
        const device = store.data.push.devices.find(d => d.id === id)
        const test = { tag: 'test', title: tr('Meldingen staan aan'), body: tr('Zo ziet een melding van je dashboard eruit.'), page: 'home' }
        let known = Boolean(device)
        try {
          if (device) known = (await send(device, test)) !== false
        } catch (error) {
          console.error('[melding]', error.statusCode || error.code || error.message)
          throw new UserError(tr('De melding kon niet weg. Heeft je server verbinding met het internet?'))
        }
        if (device && !known) drop([id])
        if (!known) throw new UserError(tr('Dit toestel krijgt geen meldingen meer. Zet ze uit en weer aan.'))
        return true
      }
    }
  }
}

module.exports = { createNotifier, dueNotices }
