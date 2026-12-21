const { randomUUID } = require('node:crypto')
const { UserError } = require('./errors')
const { cleanEvent } = require('./events')
const { parseUrl } = require('./fetch-text')
const { getAgenda, findCalendar } = require('./calendar')
const { getNews, findFeed } = require('./news')
const { getMail, getMessage } = require('./mail')

const BACKUP_TYPE = 'mijn-dashboard'

// Alles wat het venster kan vragen. De Mac-app en de server gebruiken dezelfde lijst;
// ze verschillen alleen in hoe ze het mailwachtwoord versleutelen (secrets).
function createService({ store, fetchImpl, secrets }) {
  async function mailAccount() {
    const { mail } = store.data
    if (!mail) throw new UserError('Er is nog geen e-mail gekoppeld.')
    try {
      return { ...mail, password: await secrets.decrypt(mail.secret) }
    } catch {
      throw new UserError('Je opgeslagen wachtwoord is niet leesbaar. Koppel je e-mail opnieuw bij Instellingen.')
    }
  }

  // Wat het venster mag weten: geen wachtwoord en geen geheime agenda-adressen.
  function settings() {
    const { feeds, calendars, mail } = store.data
    return {
      feeds,
      calendars: calendars.map(({ id, name }) => ({ id, name })),
      mail: mail && { user: mail.user, host: mail.host }
    }
  }

  function addTo(list, found) {
    if (store.data[list].some(item => item.url === found.url)) throw new UserError('Deze staat er al bij.')
    store.update({ [list]: [...store.data[list], { id: randomUUID(), ...found }] })
    return settings()
  }

  function removeFrom(list, id) {
    store.update({ [list]: store.data[list].filter(item => item.id !== id) })
    return settings()
  }

  function importData(input) {
    if (input?.type !== BACKUP_TYPE) throw new UserError('Dit is geen back-up van Mijn Dashboard.')
    const sources = list =>
      (Array.isArray(input[list]) ? input[list] : []).map(item => ({
        id: randomUUID(),
        name: String(item.name || '').slice(0, 200) || 'Zonder naam',
        url: parseUrl(item.url)
      }))
    const events = (Array.isArray(input.events) ? input.events : []).map(e => ({
      id: String(e.id || randomUUID()),
      ...cleanEvent(e)
    }))
    const restored = new Set(events.map(e => e.id))
    const known = new Set(store.data.calendars.map(c => c.url))
    store.update({
      events: [...store.data.events.filter(e => !restored.has(e.id)), ...events],
      calendars: [...store.data.calendars, ...sources('calendars').filter(c => !known.has(c.url))],
      feeds: sources('feeds')
    })
    return settings()
  }

  return {
    settings,
    agenda: ({ fromDay, toDay, force }) => {
      if (![fromDay, toDay].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new UserError('Kies een geldige dag.')
      const { events, calendars } = store.data
      return getAgenda({ localEvents: events, calendars, fromDay, toDay, force }, fetchImpl)
    },
    news: () => getNews(store.data.feeds, fetchImpl),
    mail: async () => (store.data.mail ? getMail(await mailAccount()) : null),
    message: async uid => getMessage(await mailAccount(), uid),

    saveEvent: input => {
      const event = { id: String(input.id || randomUUID()), ...cleanEvent(input) }
      store.update({ events: [...store.data.events.filter(e => e.id !== event.id), event] })
    },
    deleteEvent: id => store.update({ events: store.data.events.filter(e => e.id !== id) }),

    addFeed: async url => addTo('feeds', await findFeed(url, fetchImpl)),
    removeFeed: id => removeFrom('feeds', id),
    addCalendar: async url => addTo('calendars', await findCalendar(url, fetchImpl)),
    removeCalendar: id => removeFrom('calendars', id),

    connectMail: async ({ host, user, password }) => {
      const account = { host: String(host || '').trim(), port: 993, user: String(user || '').trim() }
      // Google toont het app-wachtwoord in groepjes met spaties; die horen er niet bij.
      const pass =
        account.host === 'imap.gmail.com' ? String(password || '').replace(/\s/g, '') : String(password || '')
      if (!account.host || !account.user || !pass) throw new UserError('Vul alle velden in.')
      if (!(await secrets.available())) {
        throw new UserError('Je computer kan het wachtwoord nu niet veilig bewaren. Start de computer opnieuw en probeer het nog eens.')
      }
      await getMail({ ...account, password: pass }, 1)
      store.update({ mail: { ...account, secret: await secrets.encrypt(pass) } })
      return settings()
    },
    disconnectMail: () => {
      store.update({ mail: null })
      return settings()
    },

    exportData: () => {
      const { events, calendars, feeds } = store.data
      return { type: BACKUP_TYPE, version: 1, events, calendars, feeds }
    },
    importData
  }
}

// Voert een opdracht uit en maakt van elke fout een nette melding.
async function answer(service, name, input) {
  try {
    if (!Object.hasOwn(service, name)) throw new UserError('Deze opdracht bestaat niet.')
    return { ok: true, data: await service[name](input) }
  } catch (error) {
    if (!(error instanceof UserError)) console.error(`[${name}]`, error)
    return { ok: false, error: error instanceof UserError ? error.message : 'Er ging iets mis. Probeer het opnieuw.' }
  }
}

module.exports = { createService, answer }
