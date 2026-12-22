import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { addMinutes } from '../../shared/quick'
import { REPEATS } from '../../shared/repeat'
import { call } from '../api'
import Dialog from './Dialog.jsx'
import Swatches from './Swatches.jsx'

// Voor afspraken en taken: hoe vaak iets terugkomt.
export const RepeatOptions = () => (
  <>
    <option value="">{tr('Nooit')}</option>
    {Object.entries(REPEATS).map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))}
  </>
)

const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

export default function EventDialog({ event, on, task, duration, onClose, onSave, onSaved, onDelete, onToggleTask, onTask }) {
  const [form, setForm] = useState({
    title: '', start: '', end: '', location: '', note: '', repeat: '', until: '', color: 0, ...Object.fromEntries(Object.entries(event).filter(([, value]) => value !== undefined)),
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
    if (input.end && input.end < input.start) return setError(tr('De eindtijd ligt voor de begintijd.'))
    setBusy(true)
    if (onSave) return (await onSave(input)) || setBusy(false)
    try {
      onSaved(input, await call('saveEvent', input))
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <Dialog title={event.id ? tr('Afspraak wijzigen') : tr('Nieuwe afspraak')} onClose={onClose} form="event-form" busy={busy}>
      <form
        id="event-form"
        onSubmit={e => {
          e.preventDefault()
          if (!busy) save(form)
        }}
      >
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="group">
          <input {...field('title')} aria-label={tr('Wat')} placeholder={tr('Titel')} data-autofocus={!event.id || undefined} required maxLength={200} />
          <input {...field('location')} aria-label={tr('Locatie')} placeholder={tr('Locatie')} maxLength={200} />
        </div>
        {task && (
          <div className="group">
            <button type="button" className="text" onClick={() => onToggleTask(task)}>
              {task.done ? tr('Taak weer openen') : tr('Taak is klaar')}
            </button>
            <button type="button" className="text" onClick={() => onTask(task)}>
              {tr('Taak bekijken')}
            </button>
          </div>
        )}
        <div className="group">
          <label>
            {event.repeat ? tr('Eerste keer') : tr('Datum')}
            <input type="date" {...field('date')} required />
          </label>
          <label>
            {tr('Van')}
            <input type="time" value={form.start} onChange={e => setStart(e.target.value)} />
          </label>
          <label>
            {tr('Tot')}
            <input type="time" {...field('end')} disabled={!form.start} />
          </label>
        </div>
        <p className="hint">
          {tr('Laat de tijd leeg voor een afspraak die de hele dag duurt.')} {event.id && event.repeat && tr('Wat je hier wijzigt, geldt voor de hele reeks.')}
        </p>
        <div className="group">
          {!onSave && !event.task && (
            <label>
              {tr('Herhalen')}
              <select {...field('repeat')}>
                <RepeatOptions />
              </select>
            </label>
          )}
          {form.repeat && (
            <label>
              {tr('Stopt op')}
              <input type="date" {...field('until')} min={form.date} />
            </label>
          )}
          <div className="row">
            {tr('Kleur')}
            <Swatches value={form.color} onChange={color => set({ color })} />
          </div>
          <textarea {...field('note')} aria-label={tr('Notitie')} placeholder={tr('Notitie')} maxLength={5000} />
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
                {tr('Alleen deze dag overslaan')}
              </button>
            )}
            <button type="button" className="danger" disabled={busy} onClick={() => onDelete(event)}>
              {event.repeat ? tr('Hele reeks verwijderen') : event.task ? tr('Uit je agenda halen') : tr('Verwijderen')}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
