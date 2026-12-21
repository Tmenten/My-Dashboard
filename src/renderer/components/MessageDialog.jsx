import { tr } from '../../shared/i18n'
import { useCallback, useEffect, useRef, useState } from 'react'
import { call, openLink } from '../api'
import { addresses, quote, replySubject } from '../../shared/reply'
import { capitalize, fullDate } from '../format'
import { useLoader } from '../useLoader'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'
import MailBody from './MailBody.jsx'
import Problems from './Problems.jsx'

const Action = ({ icon, label, title = label, onClick }) => (
  <button aria-label={title} title={title} onClick={onClick}>
    <Icon name={icon} />
    <span aria-hidden="true">{label}</span>
  </button>
)

// De inhoud van een mail: in een venster, of naast de lijst op de volledige pagina.
export function Message({ message, images, onRead, onTask, onReply, onMove, onClose }) {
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
  const reply = all =>
    onReply({
      uid: message.uid,
      to: data.replyTo.join(', '),
      cc: all ? data.others.filter(a => !data.replyTo.includes(a) && addresses(a).list.length > 0).join(', ') : '',
      subject: replySubject(data.subject),
      quote: quote({ from: message.from, date: fullDate(message.date), text: data.text })
    })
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
            {data.replyTo.length > 0 && <Action icon="reply" label={tr('Antwoord')} title={tr('Beantwoorden')} onClick={() => reply(false)} />}
            {data.others.length > 0 && <Action icon="replyAll" label={tr('Allen')} title={tr('Allen beantwoorden')} onClick={() => reply(true)} />}
            <Action icon="archive" label={tr('Archief')} title={tr('Archiveren')} onClick={() => onMove(message, 'archive')} />
            <Action icon="trash" label={tr('Wissen')} title={tr('Verwijderen')} onClick={() => onMove(message, 'trash')} />
            <Action icon="tasks" label={tr('Taak')} title={tr('Taak maken')} onClick={() => onTask(message)} />
            <Action icon="mail" label={isRead ? tr('Ongelezen') : tr('Gelezen')} title={isRead ? tr('Zet op ongelezen') : tr('Zet op gelezen')} onClick={() => mark(!isRead)} />
          </div>
          {failure && (
            <p className="problem" role="alert">
              {failure}
            </p>
          )}
          {data.attachments.length > 0 && <p className="hint">{tr('Bijlagen: {0}', data.attachments.join(', '))}</p>}
          <MailBody html={data.html} text={data.text} images={images} />
          {data.webLink && (
            <button className="text" onClick={() => openLink(data.webLink)}>
              {tr('Openen in Gmail')}
            </button>
          )}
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
