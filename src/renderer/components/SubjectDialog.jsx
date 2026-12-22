import { tr } from '../../shared/i18n'
import { useState } from 'react'
import Dialog from './Dialog.jsx'
import Swatches from './Swatches.jsx'

export default function SubjectDialog({ subject, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({ name: '', color: 0, ...subject })
  const [busy, setBusy] = useState(false)
  return (
    <Dialog busy={busy} title={subject.id ? tr('Vak of project') : tr('Nieuw vak of project')} onClose={onClose} form="subject-form">
      <form
        id="subject-form"
        onSubmit={async event => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          if (!(await onSave(form))) setBusy(false)
        }}
      >
        <div className="group">
          <input
            aria-label={tr('Naam')}
            placeholder={tr('Bv. Biologie of Verbouwing')}
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
            data-autofocus={!subject.id || undefined}
            required
            maxLength={60}
          />
          <div className="row">
            {tr('Kleur')}
            <Swatches value={form.color} onChange={color => setForm({ ...form, color })} />
          </div>
        </div>
        {subject.id && (
          <>
            <div className="group">
              <button type="button" className="danger" onClick={() => onDelete(subject)}>
                {tr('Verwijderen')}
              </button>
            </div>
            <p className="hint">{tr('Je taken en focustijd blijven bestaan, alleen zonder dit vak.')}</p>
          </>
        )}
      </form>
    </Dialog>
  )
}
