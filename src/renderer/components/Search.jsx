import { tr } from '../../shared/i18n'
import { useEffect, useState } from 'react'
import { dayKey, placeInZone } from '../../shared/dates'
import { finder } from '../../shared/search'
import { stepsDone } from '../../shared/tasks'
import { call, openLink } from '../api'
import { shortDate, shortDay, time, when } from '../format'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'
import { visibleNews } from './News.jsx'

const WAIT = 250
const MAIL_WAIT = 700 // je mailserver krijgt pas een vraag als je even stopt met typen
const MAX_NEWS = 15

// Stelt de vraag zodra je even niet typt. Een antwoord op een oudere vraag telt niet meer.
function useAnswer(name, query, wait, enabled = true) {
  const [state, setState] = useState({})
  const ask = enabled && query.length > 1
  useEffect(() => {
    if (!ask) return undefined
    let current = true
    const timer = setTimeout(async () => {
      try {
        const data = await call(name, query)
        if (current) setState({ query, data })
      } catch (error) {
        if (current) setState(s => ({ ...s, query, error: error.message }))
      }
    }, wait)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [name, query, wait, ask])
  if (!ask) return {}
  // Tijdens het verder typen blijft het vorige antwoord staan, bij een heel andere vraag niet.
  const current = state.query !== undefined && query.startsWith(state.query)
  return { ...(current && state), busy: state.query !== query }
}

function Group({ title, icon, items, children }) {
  if (!items?.length && !children) return null
  return (
    <section>
      <h3>{title}</h3>
      {children}
      {items?.length > 0 && (
        <div className="group found">
          {items.map(item => (
            <button key={item.key} className="link" onClick={item.onOpen}>
              <Icon name={icon} />
              <span className="grow">
                {item.title}
                {item.detail && <small>{item.detail}</small>}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export default function Search({ now, news, prefs, hasMail, onEvent, onDay, onTask, onMessage, onDeck, onClose }) {
  const [text, setText] = useState('')
  const query = text.trim()
  const own = useAnswer('search', query, WAIT)
  const mail = useAnswer('searchMail', query, MAIL_WAIT, hasMail)
  const matches = finder(query)

  const events = (own.data?.events || []).map(placeInZone).map(event => {
    const day = event.on || dayKey(new Date(event.start))
    return {
      key: event.key,
      title: event.title,
      detail: [
        `${shortDay(day, now)}${day.slice(0, 4) === dayKey(now).slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`,
        !event.allDay && time(event.start),
        event.location,
        event.calendar
      ].filter(Boolean).join(' · '),
      onOpen: () => (event.form ? onEvent(event) : onDay(day))
    }
  })
  const tasks = (own.data?.tasks || [])
    .map(task => ({
      key: task.id,
      title: task.title,
      detail: [task.done ? tr('klaar {0}', shortDay(task.done, now)) : task.date && shortDay(task.date, now), stepsDone(task)].filter(Boolean).join(' · '),
      onOpen: () => onTask(task)
    }))
  const questions = (own.data?.cards || []).map(card => ({ key: card.id, title: card.front, detail: card.back, onOpen: () => onDeck(card.subject) }))
  const stories = query.length > 1
    ? visibleNews(news, prefs.newsHide)
        .filter(item => matches(item.title, item.summary))
        .slice(0, MAX_NEWS)
        .map(item => ({ key: item.link, title: item.title, detail: `${item.source} · ${when(item.date, now)}`, onOpen: () => openLink(item.link) }))
    : []
  const messages = (mail.data || []).map(message => ({
    key: message.uid,
    title: message.subject,
    detail: `${message.from} · ${shortDate(message.date)}`,
    onOpen: () => onMessage(message)
  }))
  const nothing =
    query.length > 1 && !own.busy && !mail.busy && !own.error && !mail.error && !events.length && !tasks.length && !questions.length && !stories.length && !messages.length

  return (
    <Dialog title={tr('Zoeken')} onClose={onClose} wide>
      <div className="search">
        <label className="search-field">
          <Icon name="search" />
          <input
            type="search"
            aria-label={tr('Zoek in alles')}
            placeholder={tr('Afspraak, taak, e-mail of nieuws')}
            value={text}
            onChange={event => setText(event.target.value)}
            data-autofocus
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
            maxLength={200}
          />
        </label>
        {own.error && <p className="problem" role="alert">{own.error}</p>}
        {query.length > 1 && (
          <>
            <Group title={tr('Agenda')} icon="calendar" items={events} />
            <Group title={tr('Taken')} icon="tasks" items={tasks} />
            <Group title={tr('Vragen')} icon="cards" items={questions} />
            <Group title={tr('E-mail')} icon="mail" items={messages}>
              {mail.error ? (
                <p className="problem" role="alert">{mail.error}</p>
              ) : (
                mail.busy && <p className="quiet">{tr('Zoeken in je e-mail')}</p>
              )}
            </Group>
            <Group title={tr('Nieuws')} icon="news" items={stories} />
          </>
        )}
        <p className="quiet" role="status">
          {nothing && tr('Niets gevonden voor "{0}".', query)}
          {query.length < 2 && tr('Je zoekt in je afspraken van een jaar terug tot een jaar vooruit, je taken en vragen, je inbox en het nieuws van nu.')}
        </p>
      </div>
    </Dialog>
  )
}
