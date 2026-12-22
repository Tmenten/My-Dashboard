import { tr } from '../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import { MAX_ATTACHED, addresses, speaksOfFile } from '../../shared/reply'
import { call } from '../api'
import { fileSize } from '../files'
import { FileName } from './Attachments.jsx'
import { count } from '../format'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'
import { Failure, useAction } from './fields.jsx'

// Wat je typte maar niet verstuurde, zolang het venster openstaat.
const unsent = new Map()

const toBase64 = file =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1))
    reader.onerror = () => reject(new Error(tr('{0} kon niet worden gelezen.', file.name)))
    reader.readAsDataURL(file)
  })
const sizeOf = files => files.reduce((sum, f) => sum + f.size, 0)

// Een nieuwe mail, een antwoord ({ uid, to, cc, subject, quote }) of een doorgestuurde mail ({ forward: { uid, files } }).
export function Compose({ draft, from, onSent, onFailed, onClose }) {
  const key = draft.uid ? `${draft.uid}|${draft.cc}` : draft.forward ? `fwd ${draft.forward.uid}` : ''
  const [form, setForm] = useState(() => unsent.get(key) || { to: draft.to || '', cc: draft.cc || '', subject: draft.subject || '', text: '', files: [], original: draft.forward?.files || [] })
  const [withCc, setWithCc] = useState(Boolean(form.cc))
  const [showQuote, setShowQuote] = useState(false)
  const [warned, setWarned] = useState(false) // je schreef over een bijlage die er niet bij zit
  const { busy, error, run } = useAction()
  const picker = useRef(null)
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
    if (next.text.trim() || next.files.length > 0) unsent.set(key, next)
    else unsent.delete(key)
  }
  useEffect(() => {
    if (draft.uid) body.current.focus()
  }, [])
  const all = [...form.original, ...form.files]
  const tooBig = sizeOf(all) > MAX_ATTACHED
  const drop = file => set({ files: form.files.filter(f => f !== file), original: form.original.filter(f => f !== file) })
  const wrong = [...addresses(form.to).wrong, ...addresses(form.cc).wrong]

  return (
    <Dialog title={draft.uid ? tr('Antwoord') : draft.forward ? tr('Doorsturen') : tr('Nieuwe e-mail')} onClose={onClose} form="compose-form" submit={[tr('Verstuur'), 'up']} busy={busy} keeps wide>
      <form
        id="compose-form"
        className="compose"
        onSubmit={event => {
          event.preventDefault()
          if (busy || tooBig) return
          if (all.length === 0 && !warned && speaksOfFile(form.text)) return setWarned(true)
          run(async () => {
            const { original, files, ...mail } = form
            const text = form.text.trimEnd()
            const send = call('sendMessage', {
              ...mail,
              id,
              uid: draft.uid,
              text: text || draft.forward ? text + (draft.quote || '') : '',
              files: await Promise.all(files.map(async file => ({ name: file.name, type: file.type, data: await toBase64(file) }))),
              ...(original.length > 0 && { forward: { uid: draft.forward.uid, parts: original.map(f => f.part) } })
            })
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
          <textarea ref={body} aria-label={tr('Bericht')} placeholder={tr('Schrijf je bericht')} value={form.text} onChange={e => set({ text: e.target.value })} required={!draft.forward && form.files.length === 0} />
        </div>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-label={tr('Bijlagen kiezen')}
          onChange={e => {
            const chosen = [...e.target.files]
            e.target.value = ''
            if (chosen.length > 0) set({ files: [...form.files, ...chosen] })
          }}
        />
        {all.length > 0 && (
          <ul className="group files" aria-label={tr('Bijlagen')}>
            {all.map((file, i) => (
              <li key={`${i}${file.name}`} className="row">
                <Icon name="clip" />
                <span className="grow">
                  <FileName name={file.name} />
                </span>
                <small>{fileSize(file.size)}</small>
                <button type="button" className="round" aria-label={tr('{0} weglaten', file.name)} title={tr('Weglaten')} disabled={busy} onClick={() => drop(file)}>
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {tooBig && (
          <p className="problem" role="alert">
            {tr('Je bijlagen zijn samen {0}. Er past hoogstens {1} in één mail.', fileSize(sizeOf(all)), fileSize(MAX_ATTACHED))}
          </p>
        )}
        {warned && all.length === 0 && (
          <p className="notice" role="alert">
            {tr('Je schrijft over een bijlage, maar er zit er geen bij. Voeg ze toe, of druk nog eens op versturen.')}
          </p>
        )}
        <button type="button" className="text attach" disabled={busy} onClick={() => picker.current.click()}>
          <Icon name="clip" />
          {tr('Bijlage toevoegen')}
        </button>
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
