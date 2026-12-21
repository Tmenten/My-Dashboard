import { useState } from 'react'
import { call } from '../api'
import Dialog from './Dialog.jsx'

export default function EventDialog({ event, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', start: '', end: '', location: '', ...event })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const field = name => ({
    name,
    value: form[name],
    onChange: e => setForm({ ...form, [name]: e.target.value })
  })

  const run = async (name, input, date) => {
    setBusy(true)
    try {
      await call(name, input)
      onSaved(date)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <Dialog title={event.id ? 'Afspraak wijzigen' : 'Nieuwe afspraak'} onClose={onClose} form="event-form" busy={busy}>
      <form
        id="event-form"
        onSubmit={e => {
          e.preventDefault()
          run('saveEvent', form, form.date)
        }}
      >
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="group">
          <input {...field('title')} aria-label="Wat" placeholder="Titel" autoFocus required maxLength={200} />
          <input {...field('location')} aria-label="Locatie" placeholder="Locatie" maxLength={200} />
        </div>
        <div className="group">
          <label>
            Datum
            <input type="date" {...field('date')} required />
          </label>
          <label>
            Van
            <input type="time" {...field('start')} />
          </label>
          <label>
            Tot
            <input type="time" {...field('end')} disabled={!form.start} />
          </label>
        </div>
        <p className="hint">Laat de tijd leeg voor een afspraak die de hele dag duurt.</p>
        {event.id && (
          <div className="group">
            <button type="button" className="danger" disabled={busy} onClick={() => run('deleteEvent', event.id)}>
              Verwijderen
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
