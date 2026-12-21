const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { app, BrowserWindow, ipcMain, net, safeStorage, shell } = require('electron')
const { Store } = require('./store')
const { UserError } = require('./errors')
const { cleanEvent } = require('./events')
const { getAgenda, findCalendar } = require('./calendar')
const { getNews, findFeed } = require('./news')
const { getMail, getMessage } = require('./mail')

app.commandLine.appendSwitch('lang', 'nl')
app.setName('Mijn Dashboard')
app.setPath('userData', process.env.DASHBOARD_DATA_DIR || path.join(app.getPath('appData'), 'Mijn Dashboard'))

let store
let window
const fetchImpl = (url, options) => net.fetch(url, options)

function openInBrowser(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url)
}

async function mailAccount() {
  const { mail } = store.data
  if (!mail) throw new UserError('Er is nog geen e-mail gekoppeld.')
  try {
    const { result } = await safeStorage.decryptStringAsync(Buffer.from(mail.secret, 'base64'))
    return { ...mail, password: result }
  } catch {
    throw new UserError('Je opgeslagen wachtwoord is niet leesbaar. Koppel je e-mail opnieuw bij Instellingen.')
  }
}

// Wat het venster mag weten: geen wachtwoord en geen geheime agenda-adressen.
function publicSettings() {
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
  return publicSettings()
}

function removeFrom(list, id) {
  store.update({ [list]: store.data[list].filter(item => item.id !== id) })
  return publicSettings()
}

const handlers = {
  settings: () => publicSettings(),
  agenda: ({ fromDay, toDay, force }) =>
    getAgenda({ localEvents: store.data.events, calendars: store.data.calendars, fromDay, toDay, force }, fetchImpl),
  news: () => getNews(store.data.feeds, fetchImpl),
  mail: async () => (store.data.mail ? getMail(await mailAccount()) : null),
  message: async uid => getMessage(await mailAccount(), uid),
  open: url => openInBrowser(String(url)),

  saveEvent: input => {
    const event = { id: input.id || randomUUID(), ...cleanEvent(input) }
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
    const pass = account.host === 'imap.gmail.com' ? String(password).replace(/\s/g, '') : String(password)
    if (!account.host || !account.user || !pass) throw new UserError('Vul alle velden in.')
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new UserError('Je computer kan het wachtwoord nu niet veilig bewaren. Start de computer opnieuw en probeer het nog eens.')
    }
    await getMail({ ...account, password: pass }, 1)
    const secret = await safeStorage.encryptStringAsync(pass)
    store.update({ mail: { ...account, secret: secret.toString('base64') } })
    return publicSettings()
  },
  disconnectMail: () => {
    store.update({ mail: null })
    return publicSettings()
  }
}

function registerHandlers() {
  for (const [name, handler] of Object.entries(handlers)) {
    ipcMain.handle(name, async (_event, input) => {
      try {
        return { ok: true, data: await handler(input) }
      } catch (error) {
        if (!(error instanceof UserError)) console.error(`[${name}]`, error)
        return {
          ok: false,
          error: error instanceof UserError ? error.message : 'Er ging iets mis. Probeer het opnieuw.'
        }
      }
    })
  }
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 480,
    title: 'Mijn Dashboard',
    backgroundColor: '#e8eef1',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  })
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => (window = null))
  window.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.webContents.session.setPermissionRequestHandler((_wc, _permission, done) => done(false))
  window.loadFile(path.join(__dirname, 'index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!window) return createWindow()
    if (window.isMinimized()) window.restore()
    window.focus()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.whenReady().then(() => {
    store = new Store(app.getPath('userData'))
    registerHandlers()
    createWindow()
    app.on('activate', () => {
      if (!window) createWindow()
    })
  })
}
