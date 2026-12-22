import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { dayKey, fromKey } from '../../shared/dates'
import { time } from '../format'
import { SubjectSelect } from '../subjects.jsx'
import Dialog from './Dialog.jsx'

const HALF_HOUR = 30 * 60000

// Studietijd wijzigen, of toevoegen als je de timer vergat.
export default function SessionDialog({ session, now, onSave, onDelete, onNewSubject, onClose }) {
  const known = Boolean(session.start)
  const today = dayKey(now)
  const start = known ? new Date(session.start) : session.day === today ? new Date(now - HALF_HOUR) : fromKey(session.day, '14:00')
  const [form, setForm] = useState({ title: '', subject: '', task: '', minutes: 30, ...session, day: dayKey(start), at: time(start) })
  const [busy, setBusy] = useState(false)
  const set = changes => setForm(old => ({ ...old, ...changes }))
  const from = form.day && form.at ? fromKey(form.day, form.at).getTime() : 0
  const ahead = from + form.minutes * 60000 > now.getTime() + 60000
  return (
    <Dialog title={known ? tr('Sessie wijzigen') : tr('Studietijd toevoegen')} onClose={onClose} form="session-form" busy={busy || ahead}>
      <form
        id="session-form"
        onSubmit={async event => {
          event.preventDefault()
          if (ahead) return
          setBusy(true)
          const same = known && form.at === time(start) && form.day === dayKey(start)
          const { at: _, ...rest } = form
          if (!(await onSave({ ...rest, title: form.title.trim(), start: same ? session.start : from }))) setBusy(false)
        }}
      >
        <div className="group">
          <input aria-label={tr('Waar werkte je aan?')} placeholder={tr('Waar werkte je aan?')} value={form.title} maxLength={200} onChange={e => set({ title: e.target.value })} />
          <SubjectSelect value={form.subject} onChange={subject => set({ subject })} onNew={onNewSubject} />
        </div>
        <div className="group">
          <label>
            {tr('Datum')}
            <input type="date" value={form.day} max={today} required onChange={e => set({ day: e.target.value })} />
          </label>
          <label>
            {tr('Van')}
            <input type="time" value={form.at} required onChange={e => set({ at: e.target.value })} />
          </label>
          <label>
            {tr('Minuten')}
            <input type="number" inputMode="numeric" min={1} max={600} value={form.minutes || ''} required onChange={e => set({ minutes: Number(e.target.value) })} />
          </label>
        </div>
        {ahead && <p className="hint" role="status">{tr('Deze sessie eindigt in de toekomst. Kies een vroeger uur of minder minuten.')}</p>}
        {known && (
          <div className="group">
            <button type="button" className="danger" onClick={() => onDelete(session)}>
              {tr('Verwijderen')}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
