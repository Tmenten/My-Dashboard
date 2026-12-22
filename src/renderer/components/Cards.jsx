import { tr } from '../../shared/i18n'
import { useContext, useEffect, useRef, useState } from 'react'
import { MAX_ROUND, dueCards, readCards, round } from '../../shared/cards'
import { giveBack } from '../focus-place'
import { count, shortDay } from '../format'
import { SubjectSelect, useSubject } from '../subjects.jsx'
import Dialog, { Trouble } from './Dialog.jsx'
import Empty from './Empty.jsx'
import { Arc } from './FocusScreen.jsx'
import Icon from './Icon.jsx'

const LONG = 120
const PAUSE = 2 * 60000 // langer over één vraag telt niet als studeren

// De vragen per vak, met hoeveel er vandaag aan de beurt zijn.
export function Decks({ cards, subjects, today, onOpen, onTest, onNew }) {
  const decks = [...subjects, { id: '', name: tr('Zonder vak') }]
    .map(subject => ({ ...subject, cards: cards.filter(c => (subject.id ? c.subject === subject.id : !subjects.some(s => s.id === c.subject))) }))
    .filter(deck => deck.cards.length > 0)
  return (
    <section aria-labelledby="cards-title">
      <header className="section-head">
        <h3 id="cards-title">{tr('Test jezelf')}</h3>
        <button className="round" aria-label={tr('Vragen toevoegen')} title={tr('Toevoegen')} onClick={() => onNew('')}>
          <Icon name="plus" />
        </button>
      </header>
      {decks.length === 0 && (
        <Empty icon="cards" action={tr('Vragen toevoegen')} onAction={() => onNew('')}>
          {tr('Jezelf vragen stellen werkt beter dan herlezen. Wat je weet, komt later terug. Wat je niet weet, morgen weer.')}
        </Empty>
      )}
      <ul className="decks">
        {decks.map(deck => {
          const due = dueCards(deck.cards, today).length
          return (
            <li key={deck.id || 'none'}>
              <button className="grow" onClick={() => onOpen(deck.id)}>
                <strong className="subject" data-color={deck.color ?? 5}>
                  {deck.name}
                </strong>
                <small>{count(deck.cards.length, 'vraag', 'vragen')}</small>
              </button>
              {due > 0 ? (
                <button className="test" onClick={() => onTest(deck.id)} aria-label={tr('{0}: test {1}', deck.name, count(due, 'vraag', 'vragen'))}>
                  {tr('Test {0}', Math.min(due, MAX_ROUND))}
                </button>
              ) : (
                <small>{shortDay(deck.cards.reduce((first, c) => (c.due < first ? c.due : first), '9999-12-31'), new Date())}</small>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Vragen van één vak bekijken, verbeteren en wissen.
export function DeckDialog({ subject, cards, onTest, onNew, onSave, onDelete, onClose }) {
  const about = useSubject(subject)
  const [open, setOpen] = useState(null)
  return (
    <Dialog title={about?.name || tr('Zonder vak')} onClose={onClose} wide>
      <div className="focus-buttons deck-buttons">
        <button className="filled" onClick={onTest}>
          {tr('Test jezelf')}
        </button>
        <button className="plain" onClick={onNew}>
          {tr('Vragen toevoegen')}
        </button>
      </div>
      <ul className="group cards">
        {cards.map(card => (
          <li key={card.id}>
            {open?.id === card.id ? (
              <form
                onSubmit={async event => {
                  event.preventDefault()
                  if (await onSave(open)) setOpen(null)
                }}
              >
                <input aria-label={tr('Vraag')} value={open.front} maxLength={500} required autoFocus onChange={e => setOpen({ ...open, front: e.target.value })} />
                <textarea aria-label={tr('Het antwoord')} value={open.back} maxLength={1000} rows={2} required onChange={e => setOpen({ ...open, back: e.target.value })} />
                <div className="row">
                  <button className="text">{tr('Opslaan')}</button>
                  <button type="button" className="text danger" onClick={() => onDelete(card)}>
                    {tr('Verwijderen')}
                  </button>
                </div>
              </form>
            ) : (
              <button onClick={() => setOpen(card)}>
                <span className="grow">
                  {card.front}
                  <small>{card.back}</small>
                </span>
                <i className="known" role="img" aria-label={tr('Zo goed ken je dit: {0} van 6', card.level)} style={{ '--known': card.level / 6 }} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

// Eén of vijftig tegelijk: elke regel is een vraag en een antwoord.
export function NewCards({ subject: first, onSave, onNewSubject, onClose }) {
  const [subject, setSubject] = useState(first)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const { cards, wrong } = readCards(text)
  const typing = wrong.length === 1 && text.trim().endsWith(wrong[0])
  return (
    <Dialog title={tr('Vragen toevoegen')} onClose={onClose} form="cards-form" submit={null} wide>
      <form
        id="cards-form"
        onSubmit={async event => {
          event.preventDefault()
          if (cards.length === 0) return
          setBusy(true)
          if (!(await onSave(cards.map(card => ({ ...card, subject })), subject))) setBusy(false)
        }}
      >
        <div className="group">
          <SubjectSelect value={subject} onChange={setSubject} onNew={onNewSubject} />
        </div>
        <div className="group">
          <textarea
            aria-label={tr('Vragen en antwoorden')}
            placeholder={tr('le chien = de hond\nWat maakt energie in een cel? = de mitochondriën')}
            rows={8}
            value={text}
            data-autofocus
            onChange={event => setText(event.target.value)}
          />
        </div>
        <p className="hint">{tr('Zet op elke regel een vraag, een = en het antwoord. Een lijst uit Quizlet of Excel plakken kan ook.')}</p>
        <p className="hint" role="status">
          {cards.length > 0 && tr('{0} klaar om te bewaren.', count(cards.length, 'vraag', 'vragen'))}{' '}
          {wrong.length > 0 && !typing && tr('Zonder antwoord: {0}', wrong[0])}
        </p>
        <button className="filled wide" disabled={busy || cards.length === 0}>
          {tr('Bewaren')}
        </button>
      </form>
    </Dialog>
  )
}

// De test zelf. Wat je niet wist, komt op het einde van de ronde nog een keer.
export function Quiz({ cards, subject, today, onGrade, onClose }) {
  const ref = useRef(null)
  const main = useRef(null)
  const about = useSubject(subject)
  const trouble = useContext(Trouble)
  const [queue, setQueue] = useState(() => {
    const now = round(cards, today)
    return now.length > 0 ? now : [...cards].sort((a, b) => a.level - b.level).slice(0, MAX_ROUND) // extra oefenen mag altijd
  })
  const [at, setAt] = useState(0)
  const [shown, setShown] = useState(false)
  const [missed, setMissed] = useState([])
  const [total] = useState(queue.length)
  const [started] = useState(Date.now)
  const turned = useRef(started)
  const spent = useRef(0)
  const card = queue[at]
  useEffect(() => {
    const opener = document.activeElement
    if (!ref.current.open) ref.current.showModal()
    return () => giveBack(opener)
  }, [])
  useEffect(() => main.current?.focus(), [at, shown])

  const finish = () => onClose({ start: started, minutes: Math.round(spent.current / 60000), title: about ? tr('Vragen over {0}', about.name) : tr('Vragen'), subject })
  const answer = known => {
    spent.current += Math.min(PAUSE, Date.now() - turned.current)
    turned.current = Date.now()
    const again = missed.includes(card.id)
    if (!again) onGrade(card, known)
    if (!known) {
      if (!again) setMissed([...missed, card.id])
      setQueue([...queue, card])
    }
    setShown(false)
    setAt(at + 1)
  }
  const good = total - missed.length

  return (
    <dialog
      ref={ref}
      className="focus-screen quiz"
      aria-label={tr('Test jezelf')}
      style={{ '--sky': '#123a63', '--horizon': '#3a7499', '--ground': '#0b2338' }}
      onCancel={event => {
        event.preventDefault()
        finish()
      }}
      onKeyDown={event => {
        if (!card || !shown || !['1', '2', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
        event.preventDefault()
        answer(event.key === '2' || event.key === 'ArrowRight')
      }}
    >
      <header>
        <button className="round" aria-label={tr('Sluiten')} title={tr('Sluiten')} onClick={finish}>
          <Icon name="close" />
        </button>
        {card && <span className="quiz-count">{tr('Nog {0}', queue.length - at)}</span>}
      </header>
      <div className="sky">
        <div className="question" aria-live="polite">
          {card ? <p data-long={card.front.length > LONG}>{card.front}</p> : <h2>{tr('{0} van {1} wist je meteen', good, total)}</h2>}
        </div>
        <Arc progress={at / queue.length} />
      </div>
      <div className="ground">
        {trouble && <p role="alert">{trouble}</p>}
        {!card ? (
          <>
            <p>{missed.length > 0 ? tr('De rest zie je morgen terug.') : tr('Alles juist. Je ziet ze later terug, net voor je ze zou vergeten.')}</p>
            <button ref={main} className="start wide" onClick={finish}>
              {tr('Klaar')}
            </button>
          </>
        ) : shown ? (
          <>
            <p className="answer" data-long={card.back.length > LONG} aria-live="polite">
              {card.back}
            </p>
            <div className="focus-buttons">
              <button onClick={() => answer(false)}>{tr('Nog niet')}</button>
              <button ref={main} className="light" onClick={() => answer(true)}>
                {tr('Wist ik')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{tr('Zeg of schrijf het antwoord eerst zelf.')}</p>
            <button ref={main} className="start wide" onClick={() => setShown(true)}>
              {tr('Toon antwoord')}
            </button>
          </>
        )}
      </div>
    </dialog>
  )
}
