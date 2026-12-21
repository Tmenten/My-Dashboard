import { useCallback, useEffect, useRef, useState } from 'react'
import { call, openLink } from '../api'
import { capitalize, fullDate } from '../format'
import { useLoader } from '../useLoader'
import Dialog from './Dialog.jsx'
import Problems from './Problems.jsx'

export default function MessageDialog({ message, onRead, onTask, onClose }) {
  const { data, error, loading, reload } = useLoader(useCallback(() => call('message', message.uid), [message.uid]))
  const [failure, setFailure] = useState(null)
  const report = useRef(onRead)
  report.current = onRead
  useEffect(() => {
    if (data?.read) report.current(message, true)
  }, [data, message])

  const mark = async read => {
    setFailure(null)
    try {
      await call('markMessage', { uid: message.uid, read })
      onRead(message, read)
      onClose()
    } catch (e) {
      setFailure(e.message)
    }
  }
  const isRead = data?.read || !message.unread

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
          <div className="group">
            <button className="text" onClick={() => onTask(message)}>
              Taak van maken
            </button>
            <button className="text" onClick={() => mark(!isRead)}>
              {isRead ? 'Markeren als ongelezen' : 'Markeren als gelezen'}
            </button>
          </div>
          {failure && (
            <p className="problem" role="alert">
              {failure}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
