import { when } from '../format'
import Problems from './Problems.jsx'

export default function Mail({ data, error, loading, reload, now, onOpen, onSettings }) {
  return (
    <section className="panel mail" aria-labelledby="mail-title">
      <h2 id="mail-title">
        E-mail
        {data?.unread > 0 && <span className="unread-count">{data.unread} ongelezen</span>}
      </h2>
      <Problems error={error} onRetry={reload} />

      {data?.messages.length > 0 && (
        <ul className="messages">
          {data.messages.map(message => (
            <li key={message.uid}>
              <button className={message.unread ? 'message unread' : 'message'} onClick={() => onOpen(message)}>
                <span className="message-from">
                  {message.from}
                  {message.unread && <span className="visually-hidden"> (ongelezen)</span>}
                </span>
                <time>{when(message.date, now)}</time>
                <span className="message-subject">{message.subject}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {data?.messages.length === 0 && <p className="quiet">Je inbox is leeg.</p>}
      {data === undefined && loading && <p className="quiet">E-mail laden</p>}
      {data === null && !error && (
        <div className="empty">
          <p>Koppel je e-mail om je inbox hier te lezen. Het dashboard leest alleen mee en verandert niets.</p>
          <button className="filled" onClick={onSettings}>
            E-mail koppelen
          </button>
        </div>
      )}
    </section>
  )
}
