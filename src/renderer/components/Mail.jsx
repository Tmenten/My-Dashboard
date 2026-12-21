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
        E-mail
        {data?.unread > 0 && <span className="unread-count">{data.unread} ongelezen</span>}
      </h2>
      <Problems error={error} onRetry={reload} />

      {data?.messages.length > 0 && (
        <div className="segments" role="group" aria-label="Welke e-mail">
          <button aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>
            Alles
          </button>
          <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>
            Ongelezen
          </button>
        </div>
      )}
      {data?.messages.length > 0 && messages.length === 0 && <p className="quiet">Je hebt alles gelezen.</p>}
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
                  {message.unread && <span className="visually-hidden"> (ongelezen)</span>}
                </span>
                <time>{when(message.date, now)}</time>
                <span className="message-subject">{message.subject}</span>
                {!message.unread && (
                  <span className="message-read">
                    <Icon name="check" />
                    Gelezen
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {data?.messages.length === 0 && <p className="quiet">Je inbox is leeg.</p>}
      {data === undefined && loading && <p className="quiet">E-mail laden</p>}
      {data === null && !error && (
        <div className="empty">
          <p>Koppel je e-mail om je inbox hier te lezen. Een geopende e-mail komt op gelezen te staan. Verder verandert het dashboard niets.</p>
          <button className="filled" onClick={onSettings}>
            E-mail koppelen
          </button>
        </div>
      )}
    </section>
  )
}
