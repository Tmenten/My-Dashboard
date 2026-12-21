import { useState } from 'react'
import { parseQuick } from '../../shared/quick'
import { REPEATS } from '../../shared/repeat'
import { shortDay } from '../format'
import Icon from './Icon.jsx'

// Typen en klaar: met een tijd wordt het een afspraak, zonder tijd een taak. Leeg opent het hele formulier.
export default function QuickAdd({ label, placeholder, day, today, now, duration, onAdd, onDetails }) {
  const [text, setText] = useState('')
  const item = parseQuick(text, { day, today, duration })
  const finish = action => {
    action(item)
    setText('')
  }
  const often = item?.repeat ? `${REPEATS[item.repeat].toLowerCase()} vanaf ` : ''
  const summary =
    item?.kind === 'event'
      ? `Afspraak ${often}${shortDay(item.date, now)}, ${item.start} tot ${item.end}`
      : item && (item.date ? `Taak ${often || 'voor '}${shortDay(item.date, now)}` : 'Taak zonder datum')

  return (
    <div className="quick">
      <form
        className="quick-field"
        onSubmit={event => {
          event.preventDefault()
          finish(item ? onAdd : onDetails)
        }}
      >
        <input
          value={text}
          onChange={event => setText(event.target.value)}
          aria-label="Snel toevoegen"
          placeholder={placeholder}
          enterKeyHint="done"
          autoComplete="off"
          maxLength={200}
        />
        <button className="round glass tinted" aria-label={item ? 'Toevoegen' : label} title={item ? 'Toevoegen' : label}>
          <Icon name="plus" />
        </button>
      </form>
      {item && (
        <p className="quick-summary">
          <span role="status">{summary}</span>
          <button className="text" onClick={() => finish(onDetails)}>
            Meer opties
          </button>
        </p>
      )}
    </div>
  )
}
