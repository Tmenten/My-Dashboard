import { LANGUAGES, tr } from '../../shared/i18n'
import { useContext, useEffect, useRef, useState } from 'react'
import { CHOICES } from '../../shared/prefs'
import { Trouble } from './Dialog.jsx'
import { Arc } from './FocusScreen.jsx'
import Icon from './Icon.jsx'
import Logo from './Logo.jsx'

const LAST = 2

// De eerste keer: naam en taal, je drie dingen van vandaag, en wat je wilt koppelen. De zon komt intussen op.
export default function Welcome({ prefs, guess, connected, onPrefs, onTasks, onOpen, onStart, onClose }) {
  const ref = useRef(null)
  const title = useRef(null)
  const [step, setStep] = useState(0)
  const [name, setName] = useState(prefs.name)
  const [wishes, setWishes] = useState(['', '', ''])
  const [first, setFirst] = useState(null)
  const [busy, setBusy] = useState(false)
  const trouble = useContext(Trouble)
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal()
    // Nog nooit een taal gekozen: neem die van het toestel.
    if (guess && !/^nl/i.test(navigator.language)) onPrefs({ language: 'en' })
  }, [])
  useEffect(() => title.current.focus(), [step])

  const filled = wishes.filter(w => w.trim())
  const next = async event => {
    event.preventDefault()
    if (step === 0) onPrefs({ name: name.trim() })
    if (step === 1 && filled.length > 0) {
      setBusy(true)
      const saved = await onTasks(filled.map(w => w.trim()))
      setBusy(false)
      if (!saved) return
      setFirst(saved[0])
    }
    if (step === LAST) return first ? onStart(first) : onClose()
    setStep(step + 1)
  }

  const steps = [
    {
      title: tr('Welkom'),
      text: tr('Een rustige plek om te studeren en te werken. Drie korte vragen en je kunt beginnen.'),
      body: (
        <>
          <input
            aria-label={tr('Je naam')}
            placeholder={tr('Hoe heet je?')}
            value={name}
            maxLength={40}
            autoComplete="given-name"
            onChange={e => setName(e.target.value)}
          />
          <div className="segments" role="group" aria-label={tr('Taal')}>
            {CHOICES.language.map(key => (
              <button key={key} type="button" lang={key} aria-pressed={prefs.language === key} onClick={() => onPrefs({ language: key, name: name.trim() })}>
                {LANGUAGES[key].name}
              </button>
            ))}
          </div>
        </>
      ),
      go: tr('Volgende')
    },
    {
      title: tr('Wat wil je vandaag af krijgen?'),
      text: tr('Drie dingen is genoeg. Zet het belangrijkste bovenaan.'),
      body: wishes.map((wish, i) => (
        <input
          key={i}
          aria-label={tr('Taak {0}', i + 1)}
          placeholder={[tr('Bv. hoofdstuk 3 lezen'), tr('Bv. mail naar de prof'), tr('Bv. boodschappen')][i]}
          value={wish}
          maxLength={200}
          onChange={e => setWishes(wishes.map((w, x) => (x === i ? e.target.value : w)))}
        />
      )),
      go: filled.length > 0 ? tr('Volgende') : tr('Later invullen')
    },
    {
      title: tr('Maak het compleet'),
      text: tr('Kan nu, en ook altijd later bij Instellingen.'),
      body: (
        <ul>
          {[
            ['exam', 'focus', tr('Examen of deadline'), tr('Je krijgt meteen een studieplan')],
            ['agenda', 'calendar', tr('Google Agenda'), tr('Al je afspraken op één plek')],
            ['mail', 'mail', tr('E-mail'), tr('Gmail, iCloud en andere')],
            ['notices', 'bell', tr('Meldingen'), tr('Een seintje als het tijd is')]
          ].map(([key, icon, label, detail]) => (
            <li key={key}>
              <button type="button" onClick={() => onOpen(key)}>
                <Icon name={icon} />
                <span className="grow">
                  <b>{label}</b>
                  <small>{detail}</small>
                </span>
                <Icon name={connected[key] ? 'check' : 'right'} />
              </button>
            </li>
          ))}
        </ul>
      ),
      go: first ? tr('Begin met {0}', first.title) : tr('Naar mijn dashboard')
    }
  ]
  const page = steps[step]

  return (
    <dialog ref={ref} className="focus-screen welcome" style={{ '--sky': '#123a63', '--horizon': '#3a7499', '--ground': '#0b2338' }} aria-labelledby="welcome-title" onCancel={event => event.preventDefault()}>
      <header>
        {step > 0 ? (
          <button className="round" aria-label={tr('Terug')} title={tr('Terug')} onClick={() => setStep(step - 1)}>
            <Icon name="left" />
          </button>
        ) : (
          <span />
        )}
        <button className="skip" onClick={onClose}>
          {step === LAST && first ? tr('Naar mijn dashboard') : tr('Overslaan')}
        </button>
      </header>
      <div className="sky">
        <div className="welcome-title">
          {step === 0 && <Logo />}
          <h2 id="welcome-title" ref={title} tabIndex={-1}>
            {page.title}
          </h2>
          <p>{page.text}</p>
        </div>
        <Arc progress={[0.06, 0.24, 0.5][step]} />
      </div>
      <form className="ground" onSubmit={next}>
        <div className="welcome-body" key={step}>
          {page.body}
          {trouble && <p role="alert">{trouble}</p>}
        </div>
        <button className="start wide" disabled={busy}>
          <span>{page.go}</span>
        </button>
      </form>
    </dialog>
  )
}
