const path = require('node:path')
const { app, BrowserWindow, ipcMain, nativeTheme, net, Notification, safeStorage, shell } = require('electron')
const { Store } = require('../core/store')
const { createNotifier } = require('../core/notices')
const { createService, answer } = require('../core/service')

app.setName('Mijn Dashboard')
app.setPath('userData', process.env.DASHBOARD_DATA_DIR || path.join(app.getPath('appData'), 'Mijn Dashboard'))

const store = new Store(app.getPath('userData'))
// De eerste keer volgt de app de taal van je computer.
const { prefs } = store.data
if (Object.keys(prefs).length > 0) app.commandLine.appendSwitch('lang', prefs.language === 'en' ? 'en-GB' : 'nl')

let window
const fetchImpl = (url, options) => net.fetch(url, options)

function openInBrowser(url) {
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) shell.openExternal(url)
}

// Bewaart het mailwachtwoord met een sleutel uit de sleutelhanger van de computer.
const secrets = {
  available: () => safeStorage.isAsyncEncryptionAvailable(),
  encrypt: async text => (await safeStorage.encryptStringAsync(text)).toString('base64'),
  decrypt: async secret => (await safeStorage.decryptStringAsync(Buffer.from(secret, 'base64'))).result
}

// Meldingen komen van de computer zelf, zolang de app open staat. Tik erop en het juiste scherm opent.
const shown = new Set() // anders ruimt JavaScript een melding op voor je erop tikt
function show(_device, { title, body, page }) {
  const notice = new Notification({ title, body })
  shown.add(notice)
  notice.on('close', () => shown.delete(notice))
  notice.on('click', () => {
    shown.delete(notice)
    showWindow()
    const go = () => window.webContents.send('go', page)
    if (window.webContents.isLoading()) window.webContents.once('did-finish-load', () => setTimeout(go, 500))
    else go()
  })
  notice.show()
  return true
}

function showWindow() {
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function registerHandlers() {
  const notifier = createNotifier({ store, send: show })
  const service = createService({ store, fetchImpl, secrets, notifier })
  notifier.start(service)
  ipcMain.handle('open', (_event, url) => openInBrowser(String(url)))
  ipcMain.handle('call', (_event, name, input) => answer(service, name, input))
}

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 480,
    title: 'Mijn Dashboard',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#101529' : '#d5e4fa',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  })
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => (window = null))
  window.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url)
    return { action: 'deny' }
  })
  // Het venster mag zichzelf opnieuw laden (bij een andere taal), maar nergens anders heen.
  const page = url => url.split('#')[0]
  window.webContents.on('will-navigate', event => {
    if (page(event.url) !== page(window.webContents.getURL())) event.preventDefault()
  })
  window.webContents.session.setPermissionRequestHandler((_wc, _permission, done) => done(false))
  window.loadFile(path.join(__dirname, 'index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.whenReady().then(() => {
    registerHandlers()
    createWindow()
    app.on('activate', () => {
      if (!window) createWindow()
    })
  })
}
