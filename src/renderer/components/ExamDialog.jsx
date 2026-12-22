import { tr } from '../../shared/i18n'
import { useContext, useMemo, useState } from 'react'
import { addDays, eventsOnDay, fromKey } from '../../shared/dates'
import { duration } from '../../shared/focus'
import { HARD_DAY, HINTS, makePlan, roomOn } from '../../shared/studyplan'
import { count, shortDay, shortWeekday } from '../format'
import { SubjectSelect, Subjects } from '../subjects.jsx'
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

// "Examen burgerlijk recht" hoort bij het vak Burgerlijk recht. Bestaat dat nog niet, dan stelt de app het voor.
const NEW = 'new'
function subjectOf(title, subjects) {
  const plain = title.toLowerCase()
  const known = subjects.find(s => plain.includes(s.name.toLowerCase()))
  if (known) return { id: known.id }
  const name = title.replace(/\b(examen|toets|tentamen|deadline|exam|test|midterm)\b/gi, '').replace(/\s+/g, ' ').trim()
  return name ? { id: NEW, name: name.charAt(0).toUpperCase() + name.slice(1) } : { id: '' }
}

// Uur en lokaal: mag leeg blijven, dan staat het examen als hele dag in je agenda.
function Moment({ form, set, today, isNew }) {
  return (
    <>
      <label>
        {tr('Wanneer')}
        <input type="date" value={form.date} min={isNew ? addDays(today, 1) : undefined} onChange={e => set({ date: e.target.value })} required />
      </label>
      <label>
        {tr('Van')}
        <input type="time" value={form.start || ''} onChange={e => set({ start: e.target.value, ...(!e.target.value && { end: '' }) })} />
      </label>
      {form.start && (
        <label>
          {tr('Tot')}
          <input type="time" value={form.end || ''} min={form.start} onChange={e => set({ end: e.target.value })} />
        </label>
      )}
      <input aria-label={tr('Lokaal of plaats')} placeholder={tr('Lokaal of plaats')} value={form.location || ''} onChange={e => set({ location: e.target.value })} maxLength={200} />
    </>
  )
}

function Weekdays({ value, onChange }) {
  return (
    <div className="row weekdays" role="group" aria-label={tr('Op welke dagen studeer je?')}>
      {[0, 1, 2, 3, 4, 5, 6].map(day => {
        const on = value.includes(day)
        return (
          <button key={day} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter(d => d !== day) : [...value, day])}>
            {shortWeekday(fromKey(addDays(MONDAY, day)))}
          </button>
        )
      })}
    </div>
  )
}

// Nieuw examen met studieplan. Je ziet het plan voor je het bewaart. Wat al op je dagen staat, telt mee.
export function NewExam({ today, now, events, tasks, exams, prefs, onSave, onNewSubject, onClose }) {
  const subjects = useContext(Subjects)
  const [form, setForm] = useState({ title: '', subject: null, date: '', start: '', end: '', location: '', parts: '', minutes: 50, weekdays: [0, 1, 2, 3, 4, 5, 6] })
  const [id] = useState(() => crypto.randomUUID()) // lukt bewaren pas de tweede keer, dan blijft het één examen
  const [all, setAll] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = changes => setForm(old => ({ ...old, ...changes }))
  const parts = readParts(form.parts)
  const { title, date, weekdays, minutes } = form
  const plan = useMemo(() => {
    if (!(date > today)) return null
    const room = roomOn({ events, tasks, exams, exam: id, now: now.getTime(), minutes, dayStart: prefs.dayStart, dayEnd: prefs.dayEnd })
    return makePlan({ title: title.trim(), parts, examDay: date, from: today, weekdays, minutes, room })
  }, [title, date, weekdays, minutes, form.parts, today, events, tasks, exams]) // eslint-disable-line
  const blocks = plan?.blocks || []
  const guess = subjectOf(form.title, subjects)
  const subject = form.subject ?? guess.id
  const busyOn = key => eventsOnDay(events, key).length + tasks.filter(t => t.exam && !t.done && t.date === key).length
  const shown = all ? blocks : blocks.slice(0, FIRST)

  return (
    <Dialog title={tr('Examen of deadline')} onClose={onClose} form="exam-form" submit={null} busy={saving} wide>
      <form
        id="exam-form"
        onSubmit={async event => {
          event.preventDefault()
          if (saving) return
          setSaving(true)
          const plan = blocks.map((b, i) => ({ id: `${id}-${i}`, title: b.title, date: b.date, minutes: b.minutes, note: HINTS[b.kind] }))
          const { parts: _, minutes: __, ...exam } = form
          if (!(await onSave({ ...exam, id, subject: subject === NEW ? '' : subject }, plan, subject === NEW ? guess.name : ''))) setSaving(false)
        }}
      >
        <div className="group">
          <input aria-label={tr('Naam')} placeholder={tr('Bv. Examen biologie')} value={form.title} onChange={e => set({ title: e.target.value })} required data-autofocus maxLength={100} />
          <SubjectSelect value={subject} suggest={guess.id === NEW && [NEW, guess.name]} onChange={subject => set({ subject })} onNew={onNewSubject} />
          <Moment form={form} set={set} today={today} isNew />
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
              <Weekdays value={form.weekdays} onChange={weekdays => set({ weekdays })} />
            </div>
            {plan && blocks.length === 0 && <p className="problem" role="alert">{tr('Er is geen studiedag voor je examen. Kies meer dagen of een latere datum.')}</p>}
            {blocks.length > 0 && (
              <section className="plan" aria-label={tr('Je studieplan')}>
                <h3>{tr('Je studieplan')}</h3>
                <p className="hint">
                  {tr('{0}, samen {1}. Elk onderdeel komt terug met een paar dagen ertussen, want zo onthoud je het langer.', count(blocks.length, 'blok', 'blokken'), duration(blocks.length * form.minutes))}
                </p>
                {plan.short > 0 && (
                  <p className="problem">
                    {tr('Je komt {0} tekort tussen je afspraken en andere examens. Die herhaling valt weg. Voeg onderdelen samen of kies kortere blokken als je alles drie keer wilt zien.', count(plan.short, 'blok', 'blokken'))}
                  </p>
                )}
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
                        {busyOn(b.date) > 0 && tr(', nog {0} die dag', busyOn(b.date))}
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
export function ExamDetails({ exam, tasks, today, now, onTask, onReplan, onClean, onDelete, onSave, onNewSubject, cards, onTest, onClose }) {
  const [form, setForm] = useState(exam)
  const [busy, setBusy] = useState(false)
  const set = changes => setForm(old => ({ ...old, ...changes }))
  const own = tasks.filter(t => t.exam === exam.id).sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.date || '9').localeCompare(b.date || '9'))
  const open = own.filter(t => !t.done)
  const late = open.filter(t => t.date && t.date < today).length
  const minutes = open.reduce((sum, t) => sum + (t.minutes || 0), 0)
  return (
    <Dialog title={exam.title} onClose={onClose} form="exam-edit" busy={busy} wide>
      <form
        id="exam-edit"
        onSubmit={async event => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          if (!(await onSave(form))) setBusy(false)
        }}
      >
        <div className="group">
          <input aria-label={tr('Naam')} value={form.title} onChange={e => set({ title: e.target.value })} required maxLength={100} />
          <SubjectSelect value={form.subject} onChange={subject => set({ subject })} onNew={onNewSubject} />
          <Moment form={form} set={set} today={today} />
        </div>
        {cards > 0 && (
          <button type="button" className="filled wide" onClick={() => onTest(exam.subject)}>
            {tr('Test jezelf: {0}', count(cards, 'vraag', 'vragen'))}
          </button>
        )}
        {own.length > 0 && (
          <section className="plan">
            <h3>
              {tr('{0} van {1} blokken klaar', own.length - open.length, own.length)}
              {minutes > 0 && <span> {tr('nog {0}', duration(minutes))}</span>}
            </h3>
            {open.length > 0 && form.date > today && <Weekdays value={form.weekdays} onChange={weekdays => set({ weekdays })} />}
            {late > 0 && form.date > today && (
              <p className="hint">{tr('{0} blijven liggen. Verdeel ze opnieuw, dan klopt je plan weer.', count(late, 'blok is', 'blokken zijn'))}</p>
            )}
            <div className="group">
              {open.length > 0 && form.date > today && (
                <button type="button" className="text" onClick={() => onReplan(form)}>
                  {tr('Open blokken opnieuw verdelen')}
                </button>
              )}
              {open.length > 0 && exam.date < today && (
                <button type="button" className="text" onClick={() => onClean(open)}>
                  {tr('Open blokken opruimen')}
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
