import { tr } from '../../shared/i18n'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { focusStart, giveBack } from '../focus-place'
import Icon from './Icon.jsx'

// Wat er misging bij het bewaren. Een melding onderaan de pagina zit achter het venster, dus toont het venster ze zelf.
export const Trouble = createContext(null)

const CHOICE = '[aria-pressed], [role="radio"], [role="checkbox"]'

// Een iOS-blad: schuift op een telefoon van onderen in beeld, staat op een groot scherm in het midden.
// Met `form` komt er een vinkje bij dat dat formulier opslaat (of wat `submit` zegt; null: het formulier heeft zelf een knop), met `onBack` een knop terug.
// Heb je in zo'n formulier al iets gewijzigd, dan vraagt het venster eerst of dat weg mag. Met `keeps` onthoudt het venster zelf wat je schreef.
export default function Dialog({ title, onClose, onBack, wide, form, keeps, submit = [tr('Opslaan'), 'check'], busy, children }) {
  const ref = useRef(null)
  const id = useId()
  const trouble = useContext(Trouble)
  const changed = useRef(false)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    const element = ref.current
    const opener = document.activeElement
    if (!element.open) element.showModal()
    focusStart(element)
    return () => giveBack(opener)
  }, [])

  const shown = useRef(title)
  useEffect(() => {
    ref.current.scrollTop = 0
    // Een andere pagina in hetzelfde venster: begin daar bovenaan, ook met een schermlezer.
    if (shown.current !== title && !ref.current.contains(document.activeElement)) ref.current.querySelector('h2').focus()
    shown.current = title
  }, [title])

  const leave = () => {
    if (!form || keeps || !changed.current) return onClose()
    return setAsking(true)
  }

  return (
    <dialog
      ref={ref}
      className={wide ? 'sheet wide' : 'sheet'}
      aria-labelledby={id}
      onCancel={event => {
        if (event.target !== ref.current) return // het kiezen van een bestand geannuleerd
        event.preventDefault()
        if (asking) setAsking(false)
        else leave()
      }}
      onInput={() => {
        changed.current = true
      }}
      onClick={event => {
        if (event.target === ref.current && !form) onClose()
        else if (event.target.closest?.(CHOICE)) changed.current = true
      }}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          {onBack ? (
            <button type="button" className="round glass" aria-label={tr('Terug')} title={tr('Terug')} onClick={onBack}>
              <Icon name="left" />
            </button>
          ) : (
            <button type="button" className="round glass" aria-label={tr('Sluiten')} title={tr('Sluiten')} onClick={leave}>
              <Icon name="close" />
            </button>
          )}
          <h2 id={id} tabIndex={-1}>
            {title}
          </h2>
          {form && submit && (
            <button form={form} className="round glass tinted" aria-label={submit[0]} title={submit[0]} disabled={busy}>
              <Icon name={submit[1]} />
            </button>
          )}
        </header>
        {children}
        {trouble && (
          <p className="problem trouble" role="alert">
            {trouble}
          </p>
        )}
      </div>
      {asking && (
        <div className="discard" role="alertdialog" aria-label={tr('Je wijzigingen zijn nog niet bewaard.')}>
          <p>{tr('Je wijzigingen zijn nog niet bewaard.')}</p>
          <button type="button" className="danger" onClick={onClose}>
            {tr('Weggooien')}
          </button>
          <button type="button" className="keep" autoFocus onClick={() => setAsking(false)}>
            {tr('Verder bewerken')}
          </button>
        </div>
      )}
    </dialog>
  )
}
