import { useState } from 'react'
import { addDays } from '../../shared/dates'
import Dialog from './Dialog.jsx'

export default function TaskDialog({ task, today, onSave, onDelete, onSchedule, onClose }) {
  const [form, setForm] = useState({ title: '', note: '', date: '', done: '', important: false, ...task })
  const set = changes => setForm({ ...form, ...changes })
  const days = [
    ['Vandaag', today],
    ['Morgen', addDays(today, 1)],
    ['Volgende week', addDays(today, 7)],
    ['Ooit', '']
  ]
  return (
    <Dialog title={task.id ? 'Taak wijzigen' : 'Nieuwe taak'} onClose={onClose} form="task-form">
      <form
        id="task-form"
        onSubmit={event => {
          event.preventDefault()
          onSave(form)
        }}
      >
        <div className="group">
          <input
            aria-label="Taak"
            placeholder="Wat moet je doen?"
            value={form.title}
            onChange={e => set({ title: e.target.value })}
            autoFocus={!task.id}
            required
            maxLength={200}
          />
          <textarea aria-label="Notitie" placeholder="Notitie" value={form.note} onChange={e => set({ note: e.target.value })} maxLength={5000} />
        </div>
        <div className="segments" role="group" aria-label="Wanneer">
          {days.map(([label, date]) => (
            <button key={label} type="button" aria-pressed={form.date === date} onClick={() => set({ date })}>
              {label}
            </button>
          ))}
        </div>
        <div className="group">
          <label>
            Datum
            <input type="date" value={form.date} onChange={e => set({ date: e.target.value })} />
          </label>
          <label>
            Belangrijk
            <input type="checkbox" role="switch" checked={form.important} onChange={e => set({ important: e.target.checked })} />
          </label>
        </div>
        <div className="group">
          <button type="button" className="text" disabled={!form.title.trim()} onClick={() => onSchedule(form)}>
            Inplannen op een uur
          </button>
          {task.id && (
            <button type="button" className="danger" onClick={() => onDelete([task])}>
              Verwijderen
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
