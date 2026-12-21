import { tr } from '../../shared/i18n'
import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'

// Een iOS-blad: schuift op een telefoon van onderen in beeld, staat op een groot scherm in het midden.
// Met `form` komt er een vinkje bij dat dat formulier opslaat (of wat `submit` zegt), met `onBack` een knop terug.
export default function Dialog({ title, onClose, onBack, wide, form, submit = [tr('Opslaan'), 'check'], busy, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    if (!element.open) element.showModal()
  }, [])

  useEffect(() => {
    ref.current.scrollTop = 0
  }, [title])

  return (
    <dialog
      ref={ref}
      className={wide ? 'sheet wide' : 'sheet'}
      aria-labelledby="dialog-title"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => event.target === ref.current && !form && onClose()}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          {onBack ? (
            <button type="button" className="round glass" aria-label={tr('Terug')} title={tr('Terug')} onClick={onBack}>
              <Icon name="left" />
            </button>
          ) : (
            <button type="button" className="round glass" aria-label={tr('Sluiten')} title={tr('Sluiten')} onClick={onClose}>
              <Icon name="close" />
            </button>
          )}
          <h2 id="dialog-title">{title}</h2>
          {form && (
            <button form={form} className="round glass tinted" aria-label={submit[0]} title={submit[0]} disabled={busy}>
              <Icon name={submit[1]} />
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  )
}
