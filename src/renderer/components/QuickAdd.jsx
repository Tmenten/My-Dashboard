import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { parseQuick } from '../../shared/quick'
import { REPEATS } from '../../shared/repeat'
import { shortDay } from '../format'
import Icon from './Icon.jsx'

// Typen en klaar: met een tijd wordt het een afspraak, zonder tijd een taak. Leeg opent het hele formulier.
export default function QuickAdd({ label, placeholder, day, today, now, duration, onAdd, onDetails }) {
  const [text, setText] = useState('')
  const item = parseQuick(text, { day, today, duration })
  // Lukt bewaren niet, dan staat er weer wat je typte.
  const finish = async action => {
    const typed = text
    setText('')
    if ((await action(item)) === false) setText(now => now || typed)
  }
  const often = item?.repeat ? tr('{0} vanaf ', REPEATS[item.repeat].toLowerCase()) : ''
  const summary =
    item?.kind === 'event'
      ? tr('Afspraak {0}{1}, {2} tot {3}', often, shortDay(item.date, now), item.start, item.end)
      : item && (item.date ? tr('Taak {0}{1}', often || tr('voor '), shortDay(item.date, now)) : tr('Taak zonder datum'))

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
          aria-label={tr('Snel toevoegen')}
          placeholder={placeholder}
          enterKeyHint="done"
          autoComplete="off"
          maxLength={200}
        />
        <button className="round glass tinted" aria-label={item ? tr('Toevoegen') : label} title={item ? tr('Toevoegen') : label}>
          <Icon name="plus" />
        </button>
      </form>
      {item && (
        <p className="quick-summary">
          <span role="status">{summary}</span>
          <button className="text" onClick={() => finish(onDetails)}>
            {tr('Meer opties')}
          </button>
        </p>
      )}
    </div>
  )
}
