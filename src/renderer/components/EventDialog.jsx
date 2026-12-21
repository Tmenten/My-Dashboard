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
    <Dialog title={event.id ? 'Afspraak wijzigen' : 'Afspraak toevoegen'} onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault()
          run('saveEvent', form, form.date)
        }}
      >
        <label>
          Wat
          <input {...field('title')} autoFocus required maxLength={200} />
        </label>
        <label>
          Datum
          <input type="date" {...field('date')} required />
        </label>
        <div className="pair">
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
        <label>
          Waar (mag leeg)
          <input {...field('location')} maxLength={200} />
        </label>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            Opslaan
          </button>
          {event.id && (
            <button type="button" className="danger" disabled={busy} onClick={() => run('deleteEvent', event.id)}>
              Verwijderen
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
