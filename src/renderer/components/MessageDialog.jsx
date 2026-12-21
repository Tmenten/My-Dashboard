import { tr } from '../../shared/i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { call, openLink } from '../api'
import { capitalize, fullDate } from '../format'
import { useLoader } from '../useLoader'
import Dialog from './Dialog.jsx'
import MailBody from './MailBody.jsx'
import Problems from './Problems.jsx'

// De inhoud van een mail: in een venster, of naast de lijst op de volledige pagina.
export function Message({ message, images, onRead, onTask, onClose }) {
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
    <>
      <p className="message-meta">
        <strong>{message.from}</strong> {data?.address}
        <br />
        {capitalize(fullDate(message.date))}
      </p>
      {loading && <p className="quiet">{tr('E-mail openen')}</p>}
      <Problems error={error} onRetry={reload} />
      {data && (
        <>
          <div className="mail-actions">
            <button onClick={() => onTask(message)}>{tr('Taak maken')}</button>
            <button onClick={() => mark(!isRead)}>{isRead ? tr('Zet op ongelezen') : tr('Zet op gelezen')}</button>
            {data.webLink && <button onClick={() => openLink(data.webLink)}>{tr('Openen in Gmail')}</button>}
          </div>
          {failure && (
            <p className="problem" role="alert">
              {failure}
            </p>
          )}
          {data.attachments.length > 0 && <p className="hint">{tr('Bijlagen: {0}', data.attachments.join(', '))}</p>}
          <MailBody html={data.html} text={data.text} images={images} />
        </>
      )}
    </>
  )
}

export default function MessageDialog(props) {
  return (
    <Dialog title={props.message.subject} onClose={props.onClose} wide>
      <Message {...props} />
    </Dialog>
  )
}
