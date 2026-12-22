import { tr } from '../../shared/i18n'
import { useRef, useState } from 'react'
import { addDays } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { SubjectSelect } from '../subjects.jsx'
import Dialog from './Dialog.jsx'
import { RepeatOptions } from './EventDialog.jsx'
import Icon from './Icon.jsx'

const ESTIMATES = [15, 25, 30, 45, 50, 60, 90, 120, 180]

// De stappen van een taak: afvinken, aanpassen of een nieuwe erbij typen.
function Steps({ steps, onChange }) {
  const [text, setText] = useState('')
  const field = useRef(null)
  const change = (index, changes) => onChange(steps.map((step, i) => (i === index ? { ...step, ...changes } : step)))
  const add = () => {
    if (text.trim()) onChange([...steps, { title: text.trim(), done: false }])
    setText('')
  }
  return (
    <div className="group steps">
      {steps.map((step, index) => (
        <div className="row" key={index}>
          <button
            type="button"
            className="tick"
            role="checkbox"
            aria-checked={step.done}
            aria-label={tr('{0} klaar', step.title)}
            onClick={() => change(index, { done: !step.done })}
          >
            <i>{step.done && <Icon name="check" />}</i>
          </button>
          <input aria-label={tr('Stap {0}', index + 1)} value={step.title} maxLength={200} onChange={e => change(index, { title: e.target.value })} />
          <button
            type="button"
            className="move"
            aria-label={tr('{0} verwijderen', step.title)}
            onClick={() => onChange(steps.filter((_, i) => i !== index))}
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
      <div className="row">
        <input
          ref={field}
          aria-label={tr('Stap toevoegen')}
          placeholder={tr('Stap toevoegen')}
          value={text}
          maxLength={200}
          enterKeyHint="next"
          onChange={e => setText(e.target.value)}
          onBlur={add}
          onKeyDown={e => {
            if (e.key !== 'Enter' || !text.trim()) return // een lege regel en Enter bewaart de taak
            e.preventDefault()
            add()
            field.current.focus()
          }}
        />
      </div>
    </div>
  )
}

export default function TaskDialog({ task, today, onSave, onDelete, onSchedule, onNewSubject, onFocus, onClose }) {
  const [form, setForm] = useState({ title: '', note: '', date: '', done: '', important: false, repeat: '', steps: [], ...task })
  const [busy, setBusy] = useState(false)
  const [id] = useState(() => task.id || crypto.randomUUID()) // lukt bewaren pas de tweede keer, dan blijft het één taak
  const set = changes => setForm(old => ({ ...old, ...changes }))
  // Een andere datum of herhaling begint de reeks opnieuw vanaf die dag.
  const setDate = date => set({ date, since: date })
  const days = [
    [tr('Vandaag'), today],
    [tr('Morgen'), addDays(today, 1)],
    [tr('Volgende week'), addDays(today, 7)],
    [tr('Ooit'), '']
  ]
  return (
    <Dialog title={task.id ? tr('Taak wijzigen') : tr('Nieuwe taak')} onClose={onClose} form="task-form" busy={busy}>
      <form
        id="task-form"
        onSubmit={async event => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          if (!(await onSave({ ...form, id }))) setBusy(false)
        }}
      >
        <div className="group">
          <input
            aria-label={tr('Taak')}
            placeholder={tr('Wat moet je doen?')}
            value={form.title}
            onChange={e => set({ title: e.target.value })}
            data-autofocus={!task.id || undefined} 
            required
            maxLength={200}
          />
          <textarea aria-label={tr('Notitie')} placeholder={tr('Notitie')} value={form.note} onChange={e => set({ note: e.target.value })} maxLength={5000} />
        </div>
        <Steps steps={form.steps} onChange={steps => set({ steps })} />
        <div className="segments" role="group" aria-label={tr('Wanneer')}>
          {days.map(([label, date]) => (
            <button key={label} type="button" aria-pressed={form.date === date} onClick={() => (date ? setDate(date) : set({ date, since: date, repeat: '' }))}>
              {label}
            </button>
          ))}
        </div>
        <div className="group">
          <label>
            {tr('Datum')}
            <input type="date" value={form.date} onChange={e => setDate(e.target.value)} />
          </label>
          <label>
            {tr('Herhalen')}
            <select
              value={form.repeat}
              onChange={e => set({ repeat: e.target.value, date: form.date || today, since: form.date || today })}
            >
              <RepeatOptions />
            </select>
          </label>
          <SubjectSelect value={form.subject} onChange={subject => set({ subject })} onNew={onNewSubject} />
          <label>
            {tr('Duurt ongeveer')}
            <select value={form.minutes || ''} onChange={e => set({ minutes: Number(e.target.value) || undefined })}>
              <option value="">{tr('Weet ik niet')}</option>
              {[...new Set([...ESTIMATES, ...(form.minutes ? [form.minutes] : [])])]
                .sort((a, b) => a - b)
                .map(n => (
                  <option key={n} value={n}>
                    {duration(n)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {tr('Belangrijk')}
            <input type="checkbox" role="switch" checked={form.important} onChange={e => set({ important: e.target.checked })} />
          </label>
        </div>
        {form.repeat && <p className="hint">{tr('Vink je de taak af, dan staat de volgende keer vanzelf klaar.')}</p>}
        <div className="group">
          <button type="button" className="text" disabled={!form.title.trim()} onClick={() => onSchedule({ ...form, id })}>
            {tr('Inplannen op een vrij moment')}
          </button>
          {task.id && !task.done && (
            <button type="button" className="text" onClick={() => onFocus(task)}>
              {tr('Start focus')}
            </button>
          )}
          {task.id && (
            <button type="button" className="danger" onClick={() => onDelete([task])}>
              {tr('Verwijderen')}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
