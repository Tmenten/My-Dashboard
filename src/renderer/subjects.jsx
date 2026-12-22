import { tr } from '../shared/i18n'
import { createContext, useContext } from 'react'

// Vakken en projecten, overal te gebruiken zonder ze door te geven.
export const Subjects = createContext([])

export function useSubject(id) {
  return useContext(Subjects).find(s => s.id === id)
}

// De naam met een bolletje in de kleur van het vak.
export function SubjectTag({ id }) {
  const subject = useSubject(id)
  return subject ? (
    <span className="subject" data-color={subject.color}>
      {subject.name}
    </span>
  ) : null
}

// `onNew(gebruik)` opent het venster voor een nieuw vak, en kiest het daarna meteen.
// `suggest` is een vak dat nog niet bestaat: [waarde, naam].
export function SubjectSelect({ value, onChange, onNew, suggest }) {
  const subjects = useContext(Subjects)
  return (
    <label>
      {tr('Vak of project')}
      <select value={subjects.some(s => s.id === value) || (suggest && suggest[0] === value) ? value : ''} onChange={event => (event.target.value === '+' ? onNew(onChange) : onChange(event.target.value))}>
        <option value="">{tr('Geen')}</option>
        {subjects.map(s => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
        {suggest && <option value={suggest[0]}>{tr('{0} (nieuw)', suggest[1])}</option>}
        {onNew && <option value="+">{tr('Nieuw')}</option>}
      </select>
    </label>
  )
}
