import { useState } from 'react'
import { call, isDesktop, openLink } from '../api'
import { dayKey } from '../../shared/dates'
import Dialog from './Dialog.jsx'

const PROVIDERS = {
  gmail: { label: 'Gmail', host: 'imap.gmail.com', help: 'https://myaccount.google.com/apppasswords' },
  icloud: { label: 'iCloud', host: 'imap.mail.me.com', help: 'https://account.apple.com' },
  other: { label: 'Anders', host: '' }
}

// Voert een actie uit en houdt bij of die bezig is of mislukte.
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async action => {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

const Failure = ({ error }) =>
  error && (
    <p className="problem" role="alert">
      {error}
    </p>
  )

const Outside = ({ href, children }) => (
  <a
    href={href}
    onClick={event => {
      event.preventDefault()
      openLink(href)
    }}
  >
    {children}
  </a>
)

function Sources({ title, items, label, placeholder, add, remove, onChange, children }) {
  const [url, setUrl] = useState('')
  const { busy, error, run } = useAction()
  return (
    <section>
      <h3>{title}</h3>
      {items.length > 0 && (
        <ul className="connected">
          {items.map(item => (
            <li key={item.id}>
              {item.name}
              <button
                aria-label={`${item.name} verwijderen`}
                disabled={busy}
                onClick={() => run(async () => onChange(await call(remove, item.id)))}
              >
                Verwijderen
              </button>
            </li>
          ))}
        </ul>
      )}
      {children}
      <form
        className="add"
        onSubmit={async event => {
          event.preventDefault()
          if (await run(async () => onChange(await call(add, url)))) setUrl('')
        }}
      >
        <label>
          {label}
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder={placeholder} required />
        </label>
        <button disabled={busy}>{busy ? 'Bezig' : 'Toevoegen'}</button>
      </form>
      <Failure error={error} />
    </section>
  )
}

function MailSettings({ mail, onChange }) {
  const [provider, setProvider] = useState('gmail')
  const [host, setHost] = useState('')
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, run } = useAction()

  if (mail) {
    return (
      <section>
        <h3>E-mail</h3>
        <ul className="connected">
          <li>
            {mail.user}
            <button disabled={busy} onClick={() => run(async () => onChange(await call('disconnectMail')))}>
              Ontkoppelen
            </button>
          </li>
        </ul>
        <Failure error={error} />
      </section>
    )
  }

  const { help, host: knownHost } = PROVIDERS[provider]
  return (
    <section>
      <h3>E-mail</h3>
      <div className="sources" role="group" aria-label="Kies je e-maildienst">
        {Object.entries(PROVIDERS).map(([key, p]) => (
          <button key={key} type="button" aria-pressed={provider === key} onClick={() => setProvider(key)}>
            {p.label}
          </button>
        ))}
      </div>
      {provider === 'gmail' && (
        <p className="hint">
          Gmail vraagt een app-wachtwoord. <Outside href={help}>Maak er een aan bij Google</Outside>. Daarvoor moet
          tweestapsverificatie aanstaan. Je gewone wachtwoord werkt hier niet.
        </p>
      )}
      {provider === 'icloud' && (
        <p className="hint">
          iCloud vraagt een app-specifiek wachtwoord. <Outside href={help}>Maak er een aan bij Apple</Outside>, onder
          Inloggen en beveiliging.
        </p>
      )}
      {provider === 'other' && (
        <p className="hint">
          Zoek bij je e-maildienst naar "IMAP-server". Outlook.com en Hotmail werken niet, omdat Microsoft deze manier
          van inloggen heeft uitgezet.
        </p>
      )}
      <form
        onSubmit={event => {
          event.preventDefault()
          run(async () => onChange(await call('connectMail', { host: knownHost || host, user, password })))
        }}
      >
        {!knownHost && (
          <label>
            IMAP-server
            <input value={host} onChange={e => setHost(e.target.value)} placeholder="imap.voorbeeld.be" required />
          </label>
        )}
        <label>
          E-mailadres
          <input type={knownHost ? 'email' : 'text'} value={user} onChange={e => setUser(e.target.value)} required />
        </label>
        <label>
          {knownHost ? 'App-wachtwoord' : 'Wachtwoord'}
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </label>
        <p className="hint">Je wachtwoord wordt versleuteld bewaard, alleen {isDesktop ? 'op deze computer' : 'op je eigen server'}.</p>
        <button className="primary" disabled={busy}>
          {busy ? 'Verbinding controleren' : 'E-mail koppelen'}
        </button>
      </form>
      <Failure error={error} />
    </section>
  )
}

function Backup({ onChange }) {
  const { busy, error, run } = useAction()
  const [done, setDone] = useState(null)

  const save = async () => {
    const data = await call('exportData')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `mijn-dashboard-${dayKey(new Date())}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  const restore = async file => {
    let data
    try {
      data = JSON.parse(await file.text())
    } catch {
      throw new Error('Dit is geen back-up van Mijn Dashboard.')
    }
    onChange(await call('importData', data))
    setDone('Back-up teruggezet.')
  }

  return (
    <section>
      <h3>Back-up</h3>
      <p className="hint">
        Een back-up bevat je afspraken, gekoppelde agenda's en nieuwssites. Gebruik hem ook om te verhuizen naar een
        andere computer of je server. Je e-mail koppel je daar opnieuw. Deel het bestand niet: je geheime
        agenda-adressen staan erin.
      </p>
      <div className="backup">
        <button disabled={busy} onClick={() => run(save)}>
          Back-up opslaan
        </button>
        <label className="file">
          Back-up terugzetten
          <input
            type="file"
            accept="application/json,.json"
            disabled={busy}
            onChange={event => {
              const [file] = event.target.files
              event.target.value = ''
              setDone(null)
              if (file) run(() => restore(file))
            }}
          />
        </label>
      </div>
      {done && <p role="status">{done}</p>}
      <Failure error={error} />
    </section>
  )
}

export default function Settings({ settings, onChange, onClose }) {
  return (
    <Dialog title="Instellingen" onClose={onClose} wide>
      <div className="settings">
        <Sources
          title="Agenda"
          items={settings.calendars}
          label="Adres van je agenda"
          placeholder="https://calendar.google.com/calendar/ical/…"
          add="addCalendar"
          remove="removeCalendar"
          onChange={next => onChange(next, 'agenda')}
        >
          <p className="hint">
            Google Agenda koppelen: open <Outside href="https://calendar.google.com/">Google Agenda</Outside>, ga naar
            Instellingen en kies links je agenda. Kopieer onder "Agenda integreren" het "Geheim adres in iCal-indeling"
            en plak dat hier. Afspraken uit Google wijzig je in Google zelf.
          </p>
        </Sources>
        <MailSettings mail={settings.mail} onChange={next => onChange(next, 'mail')} />
        <Sources
          title="Nieuws"
          items={settings.feeds}
          label="Adres van een nieuwssite of RSS-feed"
          placeholder="https://"
          add="addFeed"
          remove="removeFeed"
          onChange={next => onChange(next, 'news')}
        />
        <Backup onChange={next => onChange(next, 'all')} />
      </div>
    </Dialog>
  )
}
