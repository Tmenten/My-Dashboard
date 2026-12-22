const { tr } = require('../shared/i18n')
const { randomUUID } = require('node:crypto')
const { UserError } = require('./errors')
const { cleanEvent, cleanTask, cleanColor, cleanSubject, cleanExam, cleanCard } = require('./events')
const { focusMethods, mergeSessions } = require('./focus')
const { parseUrl } = require('./fetch-text')
const { getAgenda, findCalendar, pickEvents } = require('./calendar')
const { getNews, findFeed } = require('./news')
const { countUnread, forgetMail, getAttachment, getMail, getMessage, knownMail, loadMail, markAllRead, markMessage, markUnread, moveMessage, restoreMessage, searchMail, sendMessage } = require('./mail')
const { findPlace, getWeather } = require('./weather')
const { getSmc } = require('./smc')
const { cleanPrefs } = require('../shared/prefs')
const { addDays, dayKey } = require('../shared/dates')
const { mergeChanges } = require('../shared/tasks')
const { examEvents } = require('../shared/studyplan')
const { finder } = require('../shared/search')
const { shownBlocks, syncBlocks } = require('../shared/blocks')
const { setLanguage } = require('../shared/i18n')

const BACKUP_TYPE = 'mijn-dashboard'
const MAX_SENT = 50

// Alles wat het venster kan vragen. De Mac-app en de server gebruiken dezelfde lijst;
// ze verschillen alleen in hoe ze het mailwachtwoord versleutelen (secrets).
// Kan de computer meldingen tonen of sturen, dan komen die erbij (notifier).
function createService({ store, fetchImpl, secrets, notifier }) {
  async function mailAccount() {
    const { mail } = store.data
    if (!mail) throw new UserError(tr('Er is nog geen e-mail gekoppeld.'))
    try {
      return { ...mail, password: await secrets.decrypt(mail.secret) }
    } catch {
      throw new UserError(tr('Je opgeslagen wachtwoord is niet leesbaar. Koppel je e-mail opnieuw bij Instellingen.'))
    }
  }

  // Elke agenda heeft een kleur: zelf gekozen, of de volgende uit de rij.
  const coloured = calendars => calendars.map((c, i) => ({ ...c, color: c.color ?? 1 + (i % 5) }))

  // Je eigen afspraken, met je examens erbij.
  const localEvents = () => [...shownBlocks(store.data.events, store.data.tasks), ...examEvents(store.data.exams, store.data.subjects)]

  // Wat het venster mag weten: geen wachtwoord en geen geheime agenda-adressen.
  function settings() {
    const { feeds, calendars, mail, events, tasks, sessions, exams } = store.data
    const prefs = cleanPrefs(store.data.prefs)
    setLanguage(prefs.language) // ook de meldingen van de server zijn in jouw taal
    return {
      prefs,
      // De eerste keer, nog zonder gegevens: dan volgt de kennismaking.
      isNew: !prefs.welcomed && !mail && [events, tasks, sessions, exams, calendars].every(list => list.length === 0),
      guessLanguage: !store.data.prefs.language,
      feeds,
      calendars: coloured(calendars).map(({ id, name, color, hidden }) => ({ id, name, color, hidden: hidden === true })),
      mail: mail && { user: mail.user, host: mail.host }
    }
  }

  function addTo(list, found) {
    if (store.data[list].some(item => item.url === found.url)) throw new UserError(tr('Deze staat er al bij.'))
    store.update({ [list]: [...store.data[list], { id: randomUUID(), ...found }] })
    return settings()
  }

  function removeFrom(list, id) {
    store.update({ [list]: store.data[list].filter(item => item.id !== id) })
    return settings()
  }

  function importData(input) {
    if (input?.type !== BACKUP_TYPE) throw new UserError(tr('Dit is geen back-up van Mijn Dashboard.'))
    const sources = list =>
      (Array.isArray(input[list]) ? input[list] : []).map(item => ({
        id: randomUUID(),
        name: String(item.name || '').slice(0, 200) || tr('Zonder naam'),
        url: parseUrl(item.url),
        ...(cleanColor(item.color) !== null && { color: item.color }),
        ...(item.hidden === true && { hidden: true })
      }))
    const events = (Array.isArray(input.events) ? input.events : []).map(e => ({
      id: String(e.id || randomUUID()),
      ...cleanEvent(e)
    }))
    const tasks = (Array.isArray(input.tasks) ? input.tasks : []).map(t => ({
      id: String(t.id || randomUUID()),
      ...cleanTask(t)
    }))
    const restoredTasks = new Set(tasks.map(t => t.id))
    // Vakken en examens houden hun nummer, want taken en sessies verwijzen ernaar.
    const merge = (list, clean) => {
      const given = (Array.isArray(input[list]) ? input[list] : []).map(item => ({ id: String(item.id || randomUUID()), ...clean(item) }))
      const ids = new Set(given.map(item => item.id))
      return [...store.data[list].filter(item => !ids.has(item.id)), ...given]
    }
    const restored = new Set(events.map(e => e.id))
    const known = new Set(store.data.calendars.map(c => c.url))
    const allTasks = [...store.data.tasks.filter(t => !restoredTasks.has(t.id)), ...tasks]
    store.update({
      events: syncBlocks([...store.data.events.filter(e => !restored.has(e.id)), ...events], allTasks, [...restoredTasks], Date.now()),
      calendars: [...store.data.calendars, ...sources('calendars').filter(c => !known.has(c.url))],
      feeds: sources('feeds'),
      subjects: merge('subjects', cleanSubject),
      exams: merge('exams', cleanExam),
      cards: merge('cards', card => cleanCard(card, dayKey(new Date()))),
      sessions: mergeSessions(store.data.sessions, input.sessions),
      tasks: allTasks,
      ...(input.prefs && { prefs: cleanPrefs(input.prefs) })
    })
    return settings()
  }

  // Veranderen taken, dan veranderen hun blokken in de agenda mee.
  const saveAll = (tasks, ids) => {
    const events = syncBlocks(store.data.events, tasks, ids, Date.now())
    store.update({ tasks, ...(events !== store.data.events && { events }) })
  }

  const sent = new Map()
  setLanguage(cleanPrefs(store.data.prefs).language)

  return {
    settings,
    agenda: ({ fromDay, toDay, force }) => {
      if (![fromDay, toDay].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new UserError(tr('Kies een geldige dag.'))
      const { calendars } = store.data
      return getAgenda({ localEvents: localEvents(), calendars: coloured(calendars).filter(c => !c.hidden), fromDay, toDay, force }, fetchImpl)
    },
    // Afspraken van een jaar terug tot een jaar vooruit, en alle taken.
    search: async query => {
      const matches = finder(String(query || '').slice(0, 200))
      const now = Date.now()
      const today = dayKey(new Date(now))
      const { tasks, calendars, subjects, cards } = store.data
      const about = id => subjects.find(s => s.id === id)?.name
      const agenda = await getAgenda(
        { localEvents: localEvents(), calendars: coloured(calendars).filter(c => !c.hidden), fromDay: addDays(today, -366), toDay: addDays(today, 366) },
        fetchImpl
      )
      return {
        events: pickEvents(agenda.events, matches, now),
        tasks: tasks
          .filter(t => matches(t.title, t.note, about(t.subject), ...(t.steps || []).map(s => s.title)))
          .sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.done ? b.done.localeCompare(a.done) : (a.date || '9').localeCompare(b.date || '9')))
          .slice(0, 40),
        cards: cards.filter(c => matches(c.front, c.back, about(c.subject))).slice(0, 20),
        errors: agenda.errors
      }
    },
    searchMail: async query => {
      const text = String(query || '').trim().slice(0, 200)
      return store.data.mail && text ? searchMail(await mailAccount(), text) : []
    },
    news: () => getNews(store.data.feeds, fetchImpl),
    weather: place => getWeather(place, fetchImpl),
    smc: widget => getSmc(widget, fetchImpl),
    findPlace: name => findPlace(name, fetchImpl),
    mail: async () => (store.data.mail ? loadMail(await mailAccount(), cleanPrefs(store.data.prefs).mailCount) : null),
    // Wat er de vorige keer stond, meteen: de verse lijst komt erachteraan.
    mailKnown: () => (store.data.mail ? knownMail(store.data.mail) : null),
    message: async uid =>
      getMessage(await mailAccount(), uid, { markRead: cleanPrefs(store.data.prefs).markRead }),
    attachment: async ({ uid, part }) => getAttachment(await mailAccount(), uid, part),
    markMessage: async ({ uid, read }) => markMessage(await mailAccount(), uid, read === true),
    moveMessage: async ({ uid, to }) => moveMessage(await mailAccount(), uid, to),
    restoreMessage: async ({ uid, from }) => restoreMessage(await mailAccount(), uid, from),
    countUnread: async () => countUnread(await mailAccount()),
    markAllRead: async days => markAllRead(await mailAccount(), days),
    markUnread: async uids => markUnread(await mailAccount(), Array.isArray(uids) ? uids : []),
    // Vraagt het toestel hetzelfde bericht nog eens aan (het antwoord kwam niet door), dan gaat het niet dubbel weg.
    sendMessage: input => {
      const { id } = input || {}
      if (id && sent.has(id)) return sent.get(id)
      const sending = mailAccount().then(account => sendMessage(account, input || {}, cleanPrefs(store.data.prefs).name))
      if (!id) return sending
      sent.set(id, sending)
      sending.catch(() => sent.delete(id))
      if (sent.size > MAX_SENT) sent.delete(sent.keys().next().value)
      return sending
    },

    savePrefs: changes => {
      const { prefs } = store.data
      // Elk toestel bewaart alleen zijn eigen indeling van Home.
      const homes = changes.homes && { homes: { ...prefs.homes, ...changes.homes } }
      store.update({ prefs: cleanPrefs({ ...prefs, ...changes, ...homes }) })
      return settings()
    },

    saveEvent: input => {
      const { off, ...event } = { id: String(input.id || randomUUID()), ...cleanEvent(input) }
      const { events, tasks } = store.data
      const old = events.find(e => e.id === event.id)
      // Verschuif of hernoem je een blok, dan gaat de taak mee.
      const moved = event.task && old && { ...(old.date !== event.date && { date: event.date, parked: undefined }), ...(old.title !== event.title && { title: event.title }) }
      const follow = t => moved && t.id === event.task && !t.done
      store.update({
        events: [...events.filter(e => e.id !== event.id), event],
        ...(tasks.some(follow) && { tasks: tasks.map(t => (follow(t) ? { ...t, ...moved } : t)) })
      })
      return { ...event, ...(event.task && old && { before: old }) } // om het vorige blok terug te zetten
    },
    deleteEvent: id => store.update({ events: store.data.events.filter(e => e.id !== id) }),

    tasks: () => store.data.tasks,
    saveTasks: list => {
      const saved = list.map(t => ({ id: String(t.id || randomUUID()), ...cleanTask(mergeChanges(t, store.data.tasks.find(x => x.id === t.id))) }))
      const ids = new Set(saved.map(t => t.id))
      saveAll([...store.data.tasks.filter(t => !ids.has(t.id)), ...saved], [...ids])
      return store.data.tasks
    },
    deleteTasks: ids => {
      saveAll(store.data.tasks.filter(t => !ids.includes(t.id)), ids)
      return store.data.tasks
    },

    ...focusMethods(store),
    ...notifier?.methods,

    addFeed: async url => addTo('feeds', await findFeed(url, fetchImpl)),
    removeFeed: id => removeFrom('feeds', id),
    addCalendar: async url => addTo('calendars', await findCalendar(url, fetchImpl)),
    removeCalendar: id => removeFrom('calendars', id),

    updateCalendar: ({ id, color, hidden }) => {
      store.update({
        calendars: store.data.calendars.map(c =>
          c.id === id ? { ...c, color: cleanColor(color) ?? c.color, hidden: hidden === true } : c
        )
      })
      return settings()
    },

    connectMail: async ({ host, user, password }) => {
      const account = { host: String(host || '').trim(), port: 993, user: String(user || '').trim() }
      // Google toont het app-wachtwoord in groepjes met spaties; die horen er niet bij.
      const pass =
        account.host === 'imap.gmail.com' ? String(password || '').replace(/\s/g, '') : String(password || '')
      if (!account.host || !account.user || !pass) throw new UserError(tr('Vul alle velden in.'))
      if (!(await secrets.available())) {
        throw new UserError(tr('Je computer kan het wachtwoord nu niet veilig bewaren. Start de computer opnieuw en probeer het nog eens.'))
      }
      await getMail({ ...account, password: pass }, 1)
      forgetMail()
      store.update({ mail: { ...account, secret: await secrets.encrypt(pass) } })
      return settings()
    },
    disconnectMail: () => {
      forgetMail()
      store.update({ mail: null })
      return settings()
    },

    exportData: () => {
      const { events, tasks, subjects, exams, cards, sessions, calendars, feeds, prefs } = store.data
      return { type: BACKUP_TYPE, version: 3, events, tasks, subjects, exams, cards, sessions, calendars, feeds, prefs: cleanPrefs(prefs) }
    },
    importData
  }
}

// Voert een opdracht uit en maakt van elke fout een nette melding.
async function answer(service, name, input) {
  try {
    if (!Object.hasOwn(service, name)) throw new UserError(tr('Deze opdracht bestaat niet.'))
    return { ok: true, data: await service[name](input) }
  } catch (error) {
    if (!(error instanceof UserError)) console.error(`[${name}]`, error)
    return { ok: false, error: error instanceof UserError ? error.message : tr('Er ging iets mis. Probeer het opnieuw.') }
  }
}

module.exports = { createService, answer }
