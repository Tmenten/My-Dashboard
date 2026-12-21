const path = require('node:path')
const { app, BrowserWindow, ipcMain, nativeTheme, net, safeStorage, shell } = require('electron')
const { Store } = require('../core/store')
const { createService, answer } = require('../core/service')

app.setName('Mijn Dashboard')
app.setPath('userData', process.env.DASHBOARD_DATA_DIR || path.join(app.getPath('appData'), 'Mijn Dashboard'))

const store = new Store(app.getPath('userData'))
app.commandLine.appendSwitch('lang', store.data.prefs?.language === 'en' ? 'en-GB' : 'nl')

let window
const fetchImpl = (url, options) => net.fetch(url, options)

function openInBrowser(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url)
}

// Bewaart het mailwachtwoord met een sleutel uit de sleutelhanger van de computer.
const secrets = {
  available: () => safeStorage.isAsyncEncryptionAvailable(),
  encrypt: async text => (await safeStorage.encryptStringAsync(text)).toString('base64'),
  decrypt: async secret => (await safeStorage.decryptStringAsync(Buffer.from(secret, 'base64'))).result
}

function registerHandlers() {
  const service = createService({ store, fetchImpl, secrets })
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
  app.on('second-instance', () => {
    if (!window) return createWindow()
    if (window.isMinimized()) window.restore()
    window.focus()
  })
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
