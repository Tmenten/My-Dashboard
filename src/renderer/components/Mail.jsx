import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { when } from '../format'
import Icon from './Icon.jsx'
import Problems from './Problems.jsx'

export default function Mail({ data, error, loading, reload, now, onOpen, onSettings, openUid }) {
  const [onlyUnread, setOnlyUnread] = useState(false)
  const messages = (data?.messages || []).filter(m => !onlyUnread || m.unread)
  return (
    <section className="panel mail" aria-labelledby="mail-title">
      <h2 id="mail-title">
        {tr('E-mail')}
        {data?.unread > 0 && <span className="unread-count">{tr('{0} ongelezen', data.unread)}</span>}
      </h2>
      <Problems error={error} onRetry={reload} />

      {data?.messages.length > 0 && (
        <div className="segments" role="group" aria-label={tr('Welke e-mail')}>
          <button aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>
            {tr('Alles')}
          </button>
          <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>
            {tr('Ongelezen')}
          </button>
        </div>
      )}
      {data?.messages.length > 0 && messages.length === 0 && <p className="quiet">{tr('Je hebt alles gelezen.')}</p>}
      {messages.length > 0 && (
        <ul className="messages">
          {messages.map(message => (
            <li key={message.uid}>
              <button
                className={message.unread ? 'message unread' : 'message'}
                aria-current={message.uid === openUid || undefined}
                onClick={() => onOpen(message)}
              >
                <span className="message-from">
                  {message.from}
                  {message.unread && <span className="visually-hidden"> {tr('(ongelezen)')}</span>}
                </span>
                <time>{when(message.date, now)}</time>
                <span className="message-subject">{message.subject}</span>
                {!message.unread && (
                  <span className="message-read">
                    <Icon name="check" />
                    {tr('Gelezen')}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {data?.messages.length === 0 && <p className="quiet">{tr('Je inbox is leeg.')}</p>}
      {data === undefined && loading && <p className="quiet">{tr('E-mail laden')}</p>}
      {data === null && !error && (
        <div className="empty">
          <p>{tr('Koppel je e-mail om je inbox hier te lezen. Een geopende e-mail komt op gelezen te staan. Verder verandert het dashboard niets.')}</p>
          <button className="filled" onClick={onSettings}>
            {tr('E-mail koppelen')}
          </button>
        </div>
      )}
    </section>
  )
}
