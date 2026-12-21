// De vaste bouwstenen van de instellingen.
import { useState } from 'react'

// Voert een actie uit en houdt bij of die bezig is of mislukte.
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async action => {
    setBusy(true)
    setError(null)
    try {
      await action()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export const Failure = ({ error }) =>
  error && (
    <p className="problem" role="alert">
      {error}
    </p>
  )

export function Select({ label, value, values, onChange }) {
  const entries = Array.isArray(values) ? values : Object.entries(values)
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={event => onChange(entries.find(([key]) => String(key) === event.target.value)[0])}
      >
        {entries.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export const Switch = ({ label, checked, disabled, onChange }) => (
  <label>
    {label}
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
  </label>
)

// Bewaart tekst pas als je klaar bent met typen.
export function TextRow({ label, value, placeholder, maxLength, onSave }) {
  const [text, setText] = useState(value)
  const save = () => text.trim() !== value && onSave(text.trim())
  return (
    <label>
      {label}
      <input
        value={text}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={event => setText(event.target.value)}
        onBlur={save}
        onKeyDown={event => event.key === 'Enter' && save()}
      />
    </label>
  )
}
