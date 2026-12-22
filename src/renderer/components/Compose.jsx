import { tr } from '../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import { addresses } from '../../shared/reply'
import { call } from '../api'
import { count } from '../format'
import Dialog from './Dialog.jsx'
import { Failure, useAction } from './fields.jsx'

// Wat je typte maar niet verstuurde, zolang het venster openstaat.
const unsent = new Map()

// Een nieuwe mail, of een antwoord ({ uid, to, cc, subject, quote }).
export function Compose({ draft, from, onSent, onFailed, onClose }) {
  const key = draft.uid ? `${draft.uid}|${draft.cc}` : ''
  const [form, setForm] = useState(() => unsent.get(key) || { to: draft.to || '', cc: draft.cc || '', subject: draft.subject || '', text: '' })
  const [withCc, setWithCc] = useState(Boolean(form.cc))
  const [showQuote, setShowQuote] = useState(false)
  const { busy, error, run } = useAction()
  const body = useRef(null)
  const [id] = useState(() => crypto.randomUUID())
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  const set = changes => {
    const next = { ...form, ...changes }
    setForm(next)
    if (next.text.trim()) unsent.set(key, next)
    else unsent.delete(key)
  }
  useEffect(() => {
    if (draft.uid) body.current.focus()
  }, [])
  const wrong = [...addresses(form.to).wrong, ...addresses(form.cc).wrong]

  return (
    <Dialog title={draft.uid ? tr('Antwoord') : tr('Nieuwe e-mail')} onClose={onClose} form="compose-form" submit={[tr('Verstuur'), 'up']} busy={busy} keeps wide>
      <form
        id="compose-form"
        className="compose"
        onSubmit={event => {
          event.preventDefault()
          if (busy) return
          run(async () => {
            const send = call('sendMessage', { ...form, id, uid: draft.uid, text: form.text.trimEnd() && form.text.trimEnd() + (draft.quote || '') })
            const sent = await send.catch(error => {
              if (!here.current) onFailed(error.message)
              throw error
            })
            unsent.delete(key)
            onSent(sent)
          })
        }}
      >
        <div className="group">
          <label>
            {tr('Aan')}
            <input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" value={form.to} onChange={e => set({ to: e.target.value })} data-autofocus={!draft.uid || undefined} required placeholder="naam@voorbeeld.be" />
          </label>
          {withCc && (
            <label>
              {tr('Kopie')}
              <input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" value={form.cc} onChange={e => set({ cc: e.target.value })} />
            </label>
          )}
          <label>
            {tr('Onderwerp')}
            <input value={form.subject} maxLength={500} onChange={e => set({ subject: e.target.value })} />
          </label>
          <textarea ref={body} aria-label={tr('Bericht')} placeholder={tr('Schrijf je bericht')} value={form.text} onChange={e => set({ text: e.target.value })} required />
        </div>
        {wrong.length > 0 && !/[^,;\s]$/.test(form.to) && <p className="hint">{tr('{0} is geen e-mailadres.', wrong[0])}</p>}
        <Failure error={error} />
        {showQuote && <p className="quoted">{draft.quote.trim()}</p>}
        {busy && <p className="quiet" role="status">{tr('Versturen')}</p>}
        <p className="hint">
          {tr('Van {0}.', from)}{' '}
          {draft.quote && !showQuote && (
            <button type="button" className="text" onClick={() => setShowQuote(true)}>
              {tr('Toon het bericht dat eronder komt')}
            </button>
          )}
          {!withCc && (
            <button type="button" className="text" onClick={() => setWithCc(true)}>
              {tr('Kopie toevoegen')}
            </button>
          )}
        </p>
      </form>
    </Dialog>
  )
}

const LABELS = { 0: tr('Alles'), 7: tr('Ouder dan een week'), 30: tr('Ouder dan een maand') }

// Een volle inbox in één keer op gelezen. Je ziet eerst hoeveel mails het er zijn.
export function ReadAll({ onRead, onClose }) {
  const [counts, setCounts] = useState(null)
  const { error, run } = useAction()
  useEffect(() => {
    run(async () => setCounts(await call('countUnread')))
  }, [])
  return (
    <Dialog title={tr('Op gelezen zetten')} onClose={onClose}>
      <p className="hint">{tr('De mails blijven in je inbox staan. Ze tellen alleen niet meer als ongelezen.')}</p>
      <Failure error={error} />
      {!counts && !error && <p className="quiet">{tr('Je ongelezen mails tellen')}</p>}
      {counts && (
        <div className="group">
          {[...counts].reverse().map(({ days, count: n }) => (
            <button key={days} className="link" disabled={n === 0} onClick={() => onRead(days)}>
              <span className="grow">{LABELS[days]}</span>
              <small>{count(n, 'mail', 'mails')}</small>
            </button>
          ))}
        </div>
      )}
    </Dialog>
  )
}
