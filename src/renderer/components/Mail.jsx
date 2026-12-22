import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { groupMail } from '../../shared/mail-kind'
import { when } from '../format'
import { useSwipe } from '../useSwipe'
import Empty from './Empty.jsx'
import Icon from './Icon.jsx'
import Problems from './Problems.jsx'
import SwipeHint from './SwipeHint.jsx'

function MailRow({ message, now, open, onOpen, onArchive, onMark }) {
  const swipe = useSwipe({ right: () => onMark(message, message.unread), left: () => onArchive(message) })
  return (
    <li ref={swipe}>
      <button
        className={message.unread ? 'message unread' : 'message'}
        aria-current={open || undefined}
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
      <SwipeHint right={['mail', message.unread ? tr('Gelezen') : tr('Ongelezen')]} left={['archive', tr('Archief')]} />
    </li>
  )
}

export default function Mail({ data, groups: grouped, senders, error, loading, reload, now, onOpen, onSettings, onCompose, onReadAll, onArchive, onMark, openUid }) {
  const [onlyUnread, setOnlyUnread] = useState(false)
  const messages = (data?.messages || []).filter(m => !onlyUnread || m.unread)
  const { important, normal, bulk } = grouped ? groupMail(messages, senders) : { important: [], normal: messages, bulk: [] }
  const unreadBulk = bulk.filter(m => m.unread).length
  const rows = list => (
    <ul className="messages">
      {list.map(message => (
        <MailRow key={message.uid} message={message} now={now} open={message.uid === openUid} onOpen={onOpen} onArchive={onArchive} onMark={onMark} />
      ))}
    </ul>
  )
  return (
    <section className="panel mail" aria-labelledby="mail-title">
      <h2 id="mail-title">
        {tr('E-mail')}
        {data?.unread > 0 && <span className="unread-count">{tr('{0} ongelezen', data.unread)}</span>}
      </h2>
      <Problems error={error} onRetry={reload} />

      {data?.messages.length > 0 && (
        <div className="mail-head">
          <div className="segments" role="group" aria-label={tr('Welke e-mail')}>
            <button aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>
              {tr('Alles')}
            </button>
            <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>
              {tr('Ongelezen')} {data.unread > 0 && data.unread}
            </button>
          </div>
          {data.unread > 0 && (
            <button className="round" aria-label={tr('Opruimen: veel tegelijk op gelezen')} title={tr('Opruimen: veel tegelijk op gelezen')} onClick={onReadAll}>
              <Icon name="readAll" />
            </button>
          )}
          <button className="round" aria-label={tr('Nieuwe e-mail')} title={tr('Nieuwe e-mail')} onClick={onCompose}>
            <Icon name="compose" />
          </button>
        </div>
      )}
      {data?.messages.length > 0 && messages.length === 0 && <p className="quiet">{tr('Je hebt alles gelezen.')}</p>}
      {important.length > 0 && (
        <>
          <h3>{tr('Belangrijk')}</h3>
          {rows(important)}
        </>
      )}
      {normal.length > 0 && (
        <>
          {important.length > 0 && <h3>{tr('Overig')}</h3>}
          {rows(normal)}
        </>
      )}
      {bulk.length > 0 && (
        <details>
          <summary>
            {tr('Reclame en nieuwsbrieven ({0})', bulk.length)}
            {unreadBulk > 0 && (
              <span className="new-dot">
                <span className="visually-hidden">{tr('{0} ongelezen', unreadBulk)}</span>
              </span>
            )}
          </summary>
          {rows(bulk)}
        </details>
      )}
      {data?.messages.length === 0 && <p className="quiet">{tr('Je inbox is leeg.')}</p>}
      {data === undefined && loading && <p className="quiet">{tr('E-mail laden')}</p>}
      {data === null && !error && (
        <Empty icon="mail" action={tr('E-mail koppelen')} onAction={onSettings}>
          {tr('Koppel je e-mail om je inbox hier te lezen. Een geopende e-mail komt op gelezen te staan. Beantwoorden, archiveren en verwijderen kan ook.')}
        </Empty>
      )}
    </section>
  )
}
