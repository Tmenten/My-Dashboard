import { tr } from '../../shared/i18n'
import { useMemo, useState } from 'react'
import { addDays, fromKey } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { HARD_DAY, HINTS, makePlan } from '../../shared/studyplan'
import { count, shortDay, shortWeekday } from '../format'
import { SubjectSelect } from '../subjects.jsx'
import Dialog from './Dialog.jsx'

const LENGTHS = [25, 40, 50, 60, 90]
const MAX_PARTS = 60
const FIRST = 7
const MONDAY = '2026-12-21'

// "8" wordt acht hoofdstukken, anders is elke regel een onderdeel.
export function readParts(text) {
  const lines = text.split(/[\n;]/).map(line => line.trim()).filter(Boolean)
  const amount = lines.length === 1 && /^\d{1,2}$/.test(lines[0]) ? Number(lines[0]) : 0
  return (amount ? Array.from({ length: amount }, (_, i) => tr('Hoofdstuk {0}', i + 1)) : lines).slice(0, MAX_PARTS)
}

// Nieuw examen met studieplan. Je ziet het plan voor je het bewaart.
export function NewExam({ today, now, busyOn, onSave, onNewSubject, onClose }) {
  const [form, setForm] = useState({ title: '', subject: '', date: '', parts: '', minutes: 50, weekdays: [0, 1, 2, 3, 4, 5, 6] })
  const [id] = useState(() => crypto.randomUUID()) // lukt bewaren pas de tweede keer, dan blijft het één examen
  const [all, setAll] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = changes => setForm(old => ({ ...old, ...changes }))
  const parts = readParts(form.parts)
  const plan = useMemo(
    () => (form.date > today ? makePlan({ title: form.title.trim() || 'maken', parts, examDay: form.date, from: today, weekdays: form.weekdays, minutes: form.minutes }) : null),
    [form, today] // eslint-disable-line
  )
  const blocks = plan?.blocks || []
  const shown = all ? blocks : blocks.slice(0, FIRST)

  return (
    <Dialog title={tr('Examen of deadline')} onClose={onClose} form="exam-form" busy={saving} wide>
      <form
        id="exam-form"
        onSubmit={async event => {
          event.preventDefault()
          setSaving(true)
          const tasks = blocks.map((b, i) => ({ id: `${id}-${i}`, title: b.title, date: b.date, minutes: b.minutes, note: HINTS[b.kind], subject: form.subject }))
          if (!(await onSave({ id, title: form.title, subject: form.subject, date: form.date, weekdays: form.weekdays }, tasks))) setSaving(false)
        }}
      >
        <div className="group">
          <input aria-label={tr('Naam')} placeholder={tr('Bv. Examen biologie')} value={form.title} onChange={e => set({ title: e.target.value })} required autoFocus maxLength={100} />
          <SubjectSelect value={form.subject} onChange={subject => set({ subject })} onNew={onNewSubject} />
          <label>
            {tr('Wanneer')}
            <input type="date" value={form.date} min={addDays(today, 1)} onChange={e => set({ date: e.target.value })} required />
          </label>
        </div>
        <h3>{tr('Wat moet je kennen?')}</h3>
        <div className="group">
          <textarea
            aria-label={tr('Onderdelen')}
            placeholder={tr('Eén onderdeel per regel, of gewoon het aantal hoofdstukken.\nLaat leeg als je geen studieplan wilt.')}
            rows={4}
            value={form.parts}
            onChange={e => set({ parts: e.target.value })}
          />
        </div>
        {parts.length > 0 && (
          <>
            <div className="group">
              <label>
                {tr('Eén blok duurt')}
                <select value={form.minutes} onChange={e => set({ minutes: Number(e.target.value) })}>
                  {LENGTHS.map(n => (
                    <option key={n} value={n}>
                      {tr('{0} minuten', n)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row weekdays" role="group" aria-label={tr('Op welke dagen studeer je?')}>
                {[0, 1, 2, 3, 4, 5, 6].map(day => {
                  const on = form.weekdays.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ weekdays: on ? form.weekdays.filter(d => d !== day) : [...form.weekdays, day] })}
                    >
                      {shortWeekday(fromKey(addDays(MONDAY, day)))}
                    </button>
                  )
                })}
              </div>
            </div>
            {plan && blocks.length === 0 && <p className="problem" role="alert">{tr('Er is geen studiedag voor je examen. Kies meer dagen of een latere datum.')}</p>}
            {blocks.length > 0 && (
              <section className="plan" aria-label={tr('Je studieplan')}>
                <h3>{tr('Je studieplan')}</h3>
                <p className="hint">
                  {tr('{0}, samen {1}. Elk onderdeel komt terug met een paar dagen ertussen, want zo onthoud je het langer.', count(blocks.length, 'blok', 'blokken'), duration(blocks.length * form.minutes))}
                </p>
                {plan.most > HARD_DAY && (
                  <p className="problem">
                    {tr('Op sommige dagen staan {0} blokken. Dat is veel. Voeg onderdelen samen of studeer op meer dagen.', plan.most)}
                  </p>
                )}
                <ol className="group">
                  {shown.map(b => (
                    <li key={`${b.date}${b.title}`}>
                      <span className="grow">{b.title}</span>
                      <small>
                        {shortDay(b.date, now)}
                        {busyOn(b.date) > 0 && `, ${count(busyOn(b.date), 'afspraak', 'afspraken')}`}
                      </small>
                    </li>
                  ))}
                  {blocks.length > FIRST && (
                    <li>
                      <button type="button" className="text" onClick={() => setAll(!all)}>
                        {all ? tr('Minder tonen') : tr('Toon alle {0}', blocks.length)}
                      </button>
                    </li>
                  )}
                </ol>
              </section>
            )}
          </>
        )}
        <button className="filled wide" disabled={saving}>
          {blocks.length > 0 ? tr('Plan bewaren') : tr('Bewaren')}
        </button>
      </form>
    </Dialog>
  )
}

// Een bestaand examen: hoe ver je bent, opnieuw verdelen, of verwijderen.
export function ExamDetails({ exam, tasks, today, now, onTask, onReplan, onDelete, onSave, onNewSubject, onClose }) {
  const [form, setForm] = useState(exam)
  const set = changes => setForm(old => ({ ...old, ...changes }))
  const own = tasks.filter(t => t.exam === exam.id).sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || a.date.localeCompare(b.date))
  const open = own.filter(t => !t.done)
  const late = open.filter(t => t.date < today).length
  return (
    <Dialog title={exam.title} onClose={onClose} form="exam-edit" wide>
      <form
        id="exam-edit"
        onSubmit={event => {
          event.preventDefault()
          onSave(form)
        }}
      >
        <div className="group">
          <input aria-label={tr('Naam')} value={form.title} onChange={e => set({ title: e.target.value })} required maxLength={100} />
          <SubjectSelect value={form.subject} onChange={subject => set({ subject })} onNew={onNewSubject} />
          <label>
            {tr('Wanneer')}
            <input type="date" value={form.date} onChange={e => set({ date: e.target.value })} required />
          </label>
        </div>
        {own.length > 0 && (
          <section className="plan">
            <h3>
              {tr('{0} van {1} blokken klaar', own.length - open.length, own.length)}
            </h3>
            {late > 0 && exam.date > today && (
              <p className="hint">{tr('{0} blijven liggen. Verdeel ze opnieuw, dan klopt je plan weer.', count(late, 'blok is', 'blokken zijn'))}</p>
            )}
            <div className="group">
              {open.length > 0 && exam.date > today && (
                <button type="button" className="text" onClick={() => onReplan(exam, own)}>
                  {tr('Open blokken opnieuw verdelen')}
                </button>
              )}
              {own.map(task => (
                <button type="button" key={task.id} className={task.done ? 'is-done' : undefined} onClick={() => onTask(task)}>
                  <span className="grow">{task.title}</span>
                  <small>{task.done ? tr('klaar') : shortDay(task.date, now)}</small>
                </button>
              ))}
            </div>
          </section>
        )}
        <div className="group">
          <button type="button" className="danger" onClick={() => onDelete(exam, open)}>
            {open.length > 0 ? tr('Examen en open blokken verwijderen') : tr('Verwijderen')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
