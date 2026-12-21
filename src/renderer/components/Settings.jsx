import { LANGUAGES, tr } from '../../shared/i18n'
import { useState } from 'react'
import { call, isDesktop, openLink } from '../api'
import { dayKey } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { CHOICES } from '../../shared/prefs'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'
import Swatches from './Swatches.jsx'

const PROVIDERS = {
  gmail: { label: 'Gmail', host: 'imap.gmail.com', help: 'https://myaccount.google.com/apppasswords' },
  icloud: { label: 'iCloud', host: 'imap.mail.me.com', help: 'https://account.apple.com' },
  other: { label: tr('Anders'), host: '' }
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
      <div className="group">
        {items.map(item => (
          <div className="row" key={item.id}>
            {item.name}
            <button
              className="danger"
              aria-label={tr('{0} verwijderen', item.name)}
              disabled={busy}
              onClick={() => run(async () => onChange(await call(remove, item.id)))}
            >
              {tr('Verwijder')}
            </button>
          </div>
        ))}
        <form
          className="row"
          onSubmit={async event => {
            event.preventDefault()
            if (await run(async () => onChange(await call(add, url)))) setUrl('')
          }}
        >
          <input
            aria-label={label}
            value={url}
            onChange={e => setUrl(e.target.value)}
            placeholder={placeholder}
            autoCapitalize="none"
            autoCorrect="off"
            inputMode="url"
            required
          />
          <button className="text" disabled={busy}>
            {busy ? tr('Bezig') : tr('Toevoegen')}
          </button>
        </form>
      </div>
      <Failure error={error} />
      {children}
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
        <h3>{tr('E-mail')}</h3>
        <div className="group">
          <div className="row">
            {mail.user}
            <button
              className="danger"
              disabled={busy}
              onClick={() => run(async () => onChange(await call('disconnectMail')))}
            >
              {tr('Ontkoppelen')}
            </button>
          </div>
        </div>
        <Failure error={error} />
      </section>
    )
  }

  const { help, host: knownHost } = PROVIDERS[provider]
  return (
    <section>
      <h3>{tr('E-mail')}</h3>
      <div className="segments" role="group" aria-label={tr('Kies je e-maildienst')}>
        {Object.entries(PROVIDERS).map(([key, p]) => (
          <button key={key} type="button" aria-pressed={provider === key} onClick={() => setProvider(key)}>
            {p.label}
          </button>
        ))}
      </div>
      {provider === 'gmail' && (
        <p className="hint">
          {tr('Gmail vraagt een app-wachtwoord.')} <Outside href={help}>{tr('Maak er een aan bij Google')}</Outside>{tr('. Daarvoor moet tweestapsverificatie aanstaan. Je gewone wachtwoord werkt hier niet.')}
        </p>
      )}
      {provider === 'icloud' && (
        <p className="hint">
          {tr('iCloud vraagt een app-specifiek wachtwoord.')} <Outside href={help}>{tr('Maak er een aan bij Apple')}</Outside>{tr(', onder Inloggen en beveiliging.')}
        </p>
      )}
      {provider === 'other' && (
        <p className="hint">
          {tr('Zoek bij je e-maildienst naar "IMAP-server". Outlook.com en Hotmail werken niet, omdat Microsoft deze manier van inloggen heeft uitgezet.')}
        </p>
      )}
      <form
        onSubmit={event => {
          event.preventDefault()
          run(async () => onChange(await call('connectMail', { host: knownHost || host, user, password })))
        }}
      >
        <div className="group">
          {!knownHost && (
            <label>
              {tr('IMAP-server')}
              <input
                value={host}
                onChange={e => setHost(e.target.value)}
                placeholder="imap.voorbeeld.be"
                autoCapitalize="none"
                required
              />
            </label>
          )}
          <label>
            {tr('E-mailadres')}
            <input
              type={knownHost ? 'email' : 'text'}
              value={user}
              onChange={e => setUser(e.target.value)}
              placeholder="naam@voorbeeld.be"
              autoCapitalize="none"
              required
            />
          </label>
          <label>
            {knownHost ? tr('App-wachtwoord') : tr('Wachtwoord')}
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={tr('Vereist')}
              required
            />
          </label>
        </div>
        <p className="hint">
          {tr('Je wachtwoord wordt versleuteld bewaard, alleen {0}.', isDesktop ? tr('op deze computer') : tr('op je eigen server'))}
        </p>
        <button className="filled wide" disabled={busy}>
          {busy ? tr('Verbinding controleren') : tr('E-mail koppelen')}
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
      throw new Error(tr('Dit is geen back-up van Mijn Dashboard.'))
    }
    onChange(await call('importData', data))
    setDone(tr('Back-up teruggezet.'))
  }

  return (
    <section>
      <h3>{tr('Back-up')}</h3>
      <div className="group">
        <button className="text" disabled={busy} onClick={() => run(save)}>
          {tr('Back-up opslaan')}
        </button>
        <label className="file">
          {tr('Back-up terugzetten')}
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
      <p className="hint">
        {tr('Een back-up bevat je afspraken, taken, instellingen, gekoppelde agenda\'s en nieuwssites. Gebruik hem ook om te verhuizen naar een andere computer of je server. Je e-mail koppel je daar opnieuw. Deel het bestand niet: je geheime agenda-adressen staan erin.')}
      </p>
      {done && <p className="hint" role="status">{done}</p>}
      <Failure error={error} />
    </section>
  )
}

const SECTIONS = { agenda: tr('Agenda'), tasks: tr('Taken'), focus: tr('Focus'), news: tr('Nieuws'), mail: tr('E-mail') }
const THEMES = { auto: tr('Zoals je toestel'), light: tr('Licht'), dark: tr('Donker') }
const BACKGROUNDS = { color: tr('Kleurrijk'), sunset: tr('Zonsondergang'), ocean: tr('Oceaan'), forest: tr('Bos'), calm: tr('Rustig') }
const SOUNDS = { off: tr('Stil'), noise: tr('Ruis'), rain: tr('Regen'), waves: tr('Golven') }
const SIZES = { small: tr('Klein'), normal: tr('Normaal'), large: tr('Groot') }
const VIEWS = { list: tr('Lijst'), hours: tr('Uren'), week: tr('Week') }
const options = (values, label) => values.map(value => [value, label(value)])
const ascending = values => [...values].sort((a, b) => a - b)

function Select({ label, value, values, onChange }) {
  const entries = Array.isArray(values) ? values : Object.entries(values)
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={event => onChange(entries.find(([key]) => String(key) === event.target.value)[0])}
      >
        {entries.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

const Switch = ({ label, checked, onChange }) => (
  <label>
    {label}
    <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)} />
  </label>
)

// Bewaart tekst pas als je klaar bent met typen.
function TextRow({ label, value, placeholder, maxLength, onSave }) {
  const [text, setText] = useState(value)
  const save = () => text.trim() !== value && onSave(text.trim())
  return (
    <label>
      {label}
      <input
        value={text}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={event => setText(event.target.value)}
        onBlur={save}
        onKeyDown={event => event.key === 'Enter' && save()}
      />
    </label>
  )
}

function Look({ prefs, onPrefs }) {
  return (
    <>
      <div className="group">
        <Select label={tr('Taal')} value={prefs.language} values={options(CHOICES.language, key => LANGUAGES[key].name)} onChange={language => onPrefs({ language })} />
        <Select label={tr('Licht of donker')} value={prefs.theme} values={THEMES} onChange={theme => onPrefs({ theme })} />
        <div className="row">
          {tr('Kleur')}
          <Swatches values={CHOICES.accent} value={prefs.accent} onChange={accent => onPrefs({ accent })} />
        </div>
        <Select label={tr('Achtergrond')} value={prefs.background} values={BACKGROUNDS} onChange={background => onPrefs({ background })} />
        <Select label={tr('Tekstgrootte')} value={prefs.textSize} values={SIZES} onChange={textSize => onPrefs({ textSize })} />
        <Switch label={tr('Minder doorzichtig')} checked={prefs.solid} onChange={solid => onPrefs({ solid })} />
      </div>
      <div className="group">
        <TextRow label={tr('Je naam')} value={prefs.name} placeholder={tr('Voor de begroeting')} maxLength={40} onSave={name => onPrefs({ name })} />
        <Select
          label={tr('Verversen')}
          value={prefs.refresh}
          values={options(ascending(CHOICES.refresh), n => tr('Elke {0} minuten', n))}
          onChange={refresh => onPrefs({ refresh })}
        />
      </div>
    </>
  )
}

function Layout({ prefs, onPrefs }) {
  const { sections } = prefs
  const swap = (a, b) => {
    const next = [...sections]
    ;[next[a], next[b]] = [next[b], next[a]]
    onPrefs({ sections: next })
  }
  const visible = sections.filter(s => s.on)
  return (
    <>
      <div className="group">
        {sections.map((section, i) => {
          const name = SECTIONS[section.id]
          return (
            <div className="row" key={section.id}>
              <span className="grow">{name}</span>
              <button className="move" aria-label={tr('{0} omhoog', name)} disabled={i === 0} onClick={() => swap(i, i - 1)}>
                <Icon name="up" />
              </button>
              <button className="move" aria-label={tr('{0} omlaag', name)} disabled={i === sections.length - 1} onClick={() => swap(i, i + 1)}>
                <Icon name="down" />
              </button>
              <input
                type="checkbox"
                role="switch"
                aria-label={tr('{0} tonen', name)}
                checked={section.on}
                disabled={section.on && visible.length === 1}
                onChange={() => onPrefs({ sections: sections.map(s => (s === section ? { ...s, on: !s.on } : s)) })}
              />
            </div>
          )
        })}
      </div>
      <div className="group">
        <Switch label={tr('Toon bovenaan Home wat er nu is')} checked={prefs.nowCard} onChange={nowCard => onPrefs({ nowCard })} />
      </div>
      <p className="hint">{tr('Dit zijn de onderdelen in de balk. Op je telefoon staan de eerste vier erin; de rest open je vanaf Home. De widgets pas je aan op Home zelf: houd een widget lang ingedrukt.')}</p>
    </>
  )
}

function AgendaPage({ settings, onPrefs, onChange }) {
  const { prefs, calendars } = settings
  const { error, run } = useAction()
  const update = changes => run(async () => onChange(await call('updateCalendar', changes), 'agenda'))
  return (
    <>
      <div className="group">
        <Select label={tr('Weergave')} value={prefs.agendaView} values={VIEWS} onChange={agendaView => onPrefs({ agendaView })} />
        <Select
          label={tr('Nieuwe afspraak duurt')}
          value={prefs.duration}
          values={options(ascending(CHOICES.duration), n => tr('{0} minuten', n))}
          onChange={duration => onPrefs({ duration })}
        />
        <Select
          label={tr('Uren vanaf')}
          value={prefs.dayStart}
          values={options(ascending(CHOICES.dayStart), n => tr('{0} uur', n))}
          onChange={dayStart => onPrefs({ dayStart })}
        />
        <Select
          label={tr('Uren tot')}
          value={prefs.dayEnd}
          values={options(ascending(CHOICES.dayEnd), n => tr('{0} uur', n))}
          onChange={dayEnd => onPrefs({ dayEnd })}
        />
      </div>
      <Sources
        title={tr('Gekoppelde agenda\'s')}
        items={calendars}
        label={tr('Adres van je agenda')}
        placeholder={tr('iCal-adres')}
        add="addCalendar"
        remove="removeCalendar"
        onChange={next => onChange(next, 'agenda')}
      >
        <p className="hint">
          {tr('Google Agenda koppelen: open')} <Outside href="https://calendar.google.com/">Google Agenda</Outside>{tr(', ga naar Instellingen en kies links je agenda. Kopieer onder "Agenda integreren" het "Geheim adres in iCal-indeling" en plak dat hier. Afspraken uit Google wijzig je in Google zelf.')}
        </p>
      </Sources>
      {calendars.map(calendar => (
        <section key={calendar.id}>
          <h3>{calendar.name}</h3>
          <div className="group">
            <div className="row">
              {tr('Kleur')}
              <Swatches
                label={tr('Kleur van {0}', calendar.name)}
                value={calendar.color}
                onChange={color => update({ ...calendar, color })}
              />
            </div>
            <Switch label={tr('Tonen in je agenda')} checked={!calendar.hidden} onChange={on => update({ ...calendar, hidden: !on })} />
          </div>
        </section>
      ))}
      <Failure error={error} />
    </>
  )
}

const minutes = values => options(ascending(values), n => tr('{0} minuten', n))
function FocusSettings({ prefs, onPrefs }) {
  const pick = (label, name, values) => <Select label={label} value={prefs[name]} values={values} onChange={value => onPrefs({ [name]: value })} />
  return (
    <>
      <div className="group">
        {pick(tr('Een sessie duurt'), 'focusMinutes', minutes(CHOICES.focusMinutes))}
        {pick(tr('Korte pauze'), 'breakMinutes', minutes(CHOICES.breakMinutes))}
        {pick(tr('Lange pauze'), 'longBreakMinutes', minutes(CHOICES.longBreakMinutes))}
        {pick(tr('Lange pauze na'), 'focusRounds', options(ascending(CHOICES.focusRounds), n => tr('{0} rondes', n)))}
      </div>
      <div className="group">{pick(tr('Dagdoel'), 'dailyGoal', options(ascending(CHOICES.dailyGoal), duration))}</div>
      <div className="group">
        {pick(tr('Achtergrondgeluid'), 'focusSound', SOUNDS)}
        <Switch label={tr('Zachte bel aan het einde')} checked={prefs.focusChime} onChange={focusChime => onPrefs({ focusChime })} />
        <Switch label={tr('Verberg e-mail en nieuws tijdens een sessie')} checked={prefs.calmFocus} onChange={calmFocus => onPrefs({ calmFocus })} />
      </div>
      <p className="hint">{tr('Op je telefoon stopt het geluid als je het scherm vergrendelt. De timer loopt gewoon door.')}</p>
    </>
  )
}

function MailPage({ settings, onPrefs, onChange }) {
  const { prefs, mail } = settings
  return (
    <>
      <MailSettings mail={mail} onChange={next => onChange(next, 'mail')} />
      <div className="group">
        <Switch label={tr('Op gelezen zetten bij openen')} checked={prefs.markRead} onChange={markRead => onPrefs({ markRead })} />
        <Switch label={tr('Afbeeldingen in e-mails laden')} checked={prefs.mailImages} onChange={mailImages => onPrefs({ mailImages })} />
        <Select
          label={tr('Toon de laatste')}
          value={prefs.mailCount}
          values={options(ascending(CHOICES.mailCount), n => `${n} e-mails`)}
          onChange={mailCount => onPrefs({ mailCount })}
        />
      </div>
      <p className="hint">{tr('Gelezen geldt voor je echte mailbox, dus ook in de mailapp op je telefoon. Een afzender kan aan het laden van afbeeldingen soms zien dat je de mail opende. Zet je dat uit, dan staat er een knop bij de mail zelf.')}</p>
    </>
  )
}

function NewsPage({ settings, onPrefs, onChange }) {
  const { prefs, feeds } = settings
  return (
    <>
      <Sources
        title={tr('Nieuwssites')}
        items={feeds}
        label={tr('Adres van een nieuwssite of RSS-feed')}
        placeholder={tr('Site of RSS-adres')}
        add="addFeed"
        remove="removeFeed"
        onChange={next => onChange(next, 'news')}
      />
      <div className="group">
        <Switch label={tr('Foto\'s tonen')} checked={prefs.newsImages} onChange={newsImages => onPrefs({ newsImages })} />
        <Switch label={tr('Korte inhoud tonen')} checked={prefs.newsSummaries} onChange={newsSummaries => onPrefs({ newsSummaries })} />
        <TextRow label={tr('Verberg nieuws over')} value={prefs.newsHide} placeholder={tr('voetbal, royals')} maxLength={300} onSave={newsHide => onPrefs({ newsHide })} />
      </div>
      <p className="hint">{tr('Zet komma\'s tussen de woorden. Berichten met zo\'n woord zie je dan niet.')}</p>
    </>
  )
}

const PAGES = {
  look: { title: tr('Uiterlijk'), icon: 'look', Page: Look },
  layout: { title: tr('Indeling'), icon: 'layout', Page: Layout },
  focus: { title: tr('Focus'), icon: 'focus', Page: FocusSettings },
  agenda: { title: tr('Agenda'), icon: 'calendar', Page: AgendaPage },
  mail: { title: tr('E-mail'), icon: 'mail', Page: MailPage },
  news: { title: tr('Nieuws'), icon: 'news', Page: NewsPage },
  backup: { title: tr('Back-up'), icon: 'backup', Page: ({ onChange }) => <Backup onChange={next => onChange(next, 'all')} /> }
}

export default function Settings({ settings, start, onPrefs, onChange, onClose }) {
  const [page, setPage] = useState(start)
  const { title, Page } = PAGES[page] || {}
  return (
    <Dialog title={title || tr('Instellingen')} onClose={onClose} onBack={page && (() => setPage(null))} wide>
      <div className="settings">
        {Page ? (
          <Page key={page} settings={settings} prefs={settings.prefs} onPrefs={onPrefs} onChange={onChange} />
        ) : (
          <nav className="group">
            {Object.entries(PAGES).map(([key, item]) => (
              <button key={key} className="link" onClick={() => setPage(key)}>
                <Icon name={item.icon} />
                <span className="grow">{item.title}</span>
                <Icon name="right" />
              </button>
            ))}
          </nav>
        )}
      </div>
    </Dialog>
  )
}
