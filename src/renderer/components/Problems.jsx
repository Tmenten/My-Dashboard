import { tr } from '../../shared/i18n'
// Toont wat er misging, met wat je eraan kunt doen.
export default function Problems({ error, errors = [], onRetry }) {
  if (!error && errors.length === 0) return null
  return (
    <div className="problem" role="alert">
      {error && <p>{error}</p>}
      {errors.map(e => (
        <p key={e.name}>
          <strong>{e.name}:</strong> {e.message}
        </p>
      ))}
      <button className="text" onClick={onRetry}>{tr('Opnieuw proberen')}</button>
    </div>
  )
}
