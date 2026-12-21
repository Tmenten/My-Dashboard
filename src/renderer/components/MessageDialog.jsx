import { useCallback } from 'react'
import { call, openLink } from '../api'
import { capitalize, fullDate } from '../format'
import { useLoader } from '../useLoader'
import Dialog from './Dialog.jsx'
import Problems from './Problems.jsx'

export default function MessageDialog({ message, onClose }) {
  const { data, error, loading, reload } = useLoader(useCallback(() => call('message', message.uid), [message.uid]))
  return (
    <Dialog title={message.subject} onClose={onClose} wide>
      <p className="message-meta">
        <strong>{message.from}</strong> {data?.address}
        <br />
        {capitalize(fullDate(message.date))}
      </p>
      {loading && <p className="quiet">E-mail openen</p>}
      <Problems error={error} onRetry={reload} />
      {data && (
        <>
          <div className="message-text">{data.text || 'Deze e-mail bevat geen leesbare tekst.'}</div>
          {data.attachments.length > 0 && <p className="hint">Bijlagen: {data.attachments.join(', ')}</p>}
          {data.webLink && (
            <button className="filled wide" onClick={() => openLink(data.webLink)}>
              Openen in Gmail
            </button>
          )}
        </>
      )}
    </Dialog>
  )
}
