import { tr } from '../../shared/i18n'
import { studyLate } from '../../shared/studyplan'
import { count } from '../format'

// Wat je studieplan nu nodig heeft: blokken die bleven liggen, of blokken van een examen dat voorbij is.
export default function Nudge({ tasks, exams, today, onReplan, onClean }) {
  const { late, over } = studyLate(tasks, exams, today)
  return (
    <>
      {late.length > 0 && (
        <p className="nudge">
          <span>{tr('Nog in te halen: {0}.', count(late.length, 'studieblok', 'studieblokken'))}</span>
          <button type="button" className="text" onClick={() => onReplan()}>
            {tr('Opnieuw verdelen')}
          </button>
        </p>
      )}
      {over.length > 0 && (
        <p className="nudge">
          <span>{tr('Je examen is voorbij. Nog open: {0}.', count(over.length, 'studieblok', 'studieblokken'))}</span>
          <button type="button" className="text" onClick={() => onClean(over)}>
            {tr('Opruimen')}
          </button>
        </p>
      )}
    </>
  )
}
