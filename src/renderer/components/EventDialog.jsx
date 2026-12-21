import { useState } from 'react'
import { addMinutes } from '../../shared/quick'
import { call } from '../api'
import Dialog from './Dialog.jsx'
import Swatches from './Swatches.jsx'

const REPEATS = {
  '': 'Nooit',
  day: 'Elke dag',
  workday: 'Elke werkdag',
  week: 'Elke week',
  twoweeks: 'Om de twee weken',
  month: 'Elke maand',
  year: 'Elk jaar'
}
const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

export default function EventDialog({ event, on, duration, onClose, onSaved, onDelete }) {
  const [form, setForm] = useState({
    title: '', start: '', end: '', location: '', note: '', repeat: '', until: '', color: 0, ...event,
    ...(!event.id && event.start && !event.end && { end: addMinutes(event.start, duration) })
  })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = changes => setForm({ ...form, ...changes })
  const field = name => ({ name, value: form[name], onChange: e => set({ [name]: e.target.value }) })

  // De eindtijd schuift mee met de begintijd.
  const setStart = start => {
    if (!start) return set({ start, end: '' })
    const length = form.start && form.end ? minutes(form.end) - minutes(form.start) : duration
    set({ start, end: addMinutes(start, length) })
  }

  const save = async input => {
    setBusy(true)
    try {
      await call('saveEvent', input)
      onSaved(input)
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
          save(form)
        }}
      >
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="group">
          <input {...field('title')} aria-label="Wat" placeholder="Titel" autoFocus={!event.id} required maxLength={200} />
          <input {...field('location')} aria-label="Locatie" placeholder="Locatie" maxLength={200} />
        </div>
        <div className="group">
          <label>
            {event.repeat ? 'Eerste keer' : 'Datum'}
            <input type="date" {...field('date')} required />
          </label>
          <label>
            Van
            <input type="time" value={form.start} onChange={e => setStart(e.target.value)} />
          </label>
          <label>
            Tot
            <input type="time" {...field('end')} disabled={!form.start} />
          </label>
        </div>
        <p className="hint">
          Laat de tijd leeg voor een afspraak die de hele dag duurt.
          {event.id && event.repeat && ' Wat je hier wijzigt, geldt voor de hele reeks.'}
        </p>
        <div className="group">
          <label>
            Herhalen
            <select {...field('repeat')}>
              {Object.entries(REPEATS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {form.repeat && (
            <label>
              Stopt op
              <input type="date" {...field('until')} min={form.date} />
            </label>
          )}
          <div className="row">
            Kleur
            <Swatches value={form.color} onChange={color => set({ color })} />
          </div>
          <textarea {...field('note')} aria-label="Notitie" placeholder="Notitie" maxLength={5000} />
        </div>
        {event.id && (
          <div className="group">
            {event.repeat && on && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => save({ ...event, skip: [...(event.skip || []), on] })}
              >
                Alleen deze dag overslaan
              </button>
            )}
            <button type="button" className="danger" disabled={busy} onClick={() => onDelete(event)}>
              {event.repeat ? 'Hele reeks verwijderen' : 'Verwijderen'}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
