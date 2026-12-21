import { useEffect, useRef } from 'react'

export default function Dialog({ title, onClose, wide, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    if (!element.open) element.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className={wide ? 'dialog wide' : 'dialog'}
      aria-labelledby="dialog-title"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="dialog-head">
        <h2 id="dialog-title">{title}</h2>
        <button type="button" onClick={onClose}>
          Sluiten
        </button>
      </header>
      {children}
    </dialog>
  )
}
