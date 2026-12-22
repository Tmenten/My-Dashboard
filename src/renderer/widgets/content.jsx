import { tr } from '../../shared/i18n'
import { addDays, dayKey, eventsOnDay, fromKey, mondayOf } from '../../shared/dates'
import { Fragment } from 'react'
import { dueCards } from '../../shared/cards'
import { groupMail, waiting } from '../../shared/mail-kind'
import { groupTasks } from '../../shared/tasks'
import { openLink } from '../api'
import { useSubject } from '../subjects.jsx'
import { useTick } from '../useTick'
import { capitalize, count, dayAndMonth, monthAndYear, shortDay, shortWeekday, time, when } from '../format'
import Empty from '../components/Empty.jsx'
import Icon from '../components/Icon.jsx'
import { visibleNews } from '../components/News.jsx'
import QuickAdd from '../components/QuickAdd.jsx'
import Loading from './Loading.jsx'
import { SmcWidget } from './smc.jsx'
import { WeatherWidget } from './weather.jsx'

const ROWS = { s: 5, m: 5, l: 12 } // wat niet past, valt weg (zie .widget ul)
const DAYS_AHEAD = 5 // zo ver vooruit is de agenda zeker geladen

// Wat elk soort widget heet en wat erin staat. `section`: het onderdeel dat opent als je op de titel tikt.
export const KINDS = {
  agenda: { title: tr('Agenda'), icon: 'calendar', about: tr('Je volgende afspraken'), section: 'agenda', Body: AgendaWidget },
  tasks: { title: tr('Taken'), icon: 'tasks', about: tr('Je open taken, meteen af te vinken'), section: 'tasks', Body: TasksWidget },
  study: { title: tr('Studie'), icon: 'focus', about: tr('Je examens en de vragen van vandaag'), section: 'focus', Body: StudyWidget },
  mail: { title: tr('E-mail'), icon: 'mail', about: tr('Je nieuwste mails, ongelezen eerst'), section: 'mail', Body: MailWidget },
  news: { title: tr('Nieuws'), icon: 'news', about: tr('De laatste koppen'), section: 'news', Body: NewsWidget },
  weather: { title: tr('Weer'), icon: 'partly', about: tr('Het weer in een plaats die je kiest'), Body: WeatherWidget },
  smc: { title: 'SMC Terminal', icon: 'chart', about: tr('Kansen van de scanner en je eigen totalen'), Body: SmcWidget },
  link: { title: tr('Link'), icon: 'link', about: tr('Open een site of app met één tik'), Body: LinkWidget },
  plan: { title: tr('Snel plannen'), icon: 'plus', about: tr('Typ een afspraak of taak'), Body: PlanWidget },
  month: { title: tr('Maand'), icon: 'calendar', about: tr('De hele maand in het klein'), section: 'agenda', Body: MonthWidget },
  note: { title: tr('Notitie'), icon: 'note', about: tr('Iets wat je niet wilt vergeten'), Body: NoteWidget }
}

const state = (loader, icon, empty) =>
  loader.data === undefined && !loader.error ? <Loading /> : loader.error ? (
    <p>
      {tr('Laden is niet gelukt.')}{' '}
      <button className="text" onClick={() => loader.reload()}>
        {tr('Opnieuw')}
      </button>
    </p>
  ) : <Empty icon={icon}>{empty}</Empty>

// Wat er nu bezig is en wat er komt, vandaag eerst.
function upcoming(events, now, max) {
  const today = dayKey(now)
  const seen = new Set()
  const rows = []
  for (let i = 0; i <= DAYS_AHEAD && rows.length < max; i++) {
    const day = addDays(today, i)
    for (const event of eventsOnDay(events, day)) {
      if (seen.has(event.key) || (!event.allDay && Math.max(event.end, event.start) <= now.getTime())) continue
      seen.add(event.key)
      const hour = event.allDay ? (i === 0 ? tr('hele dag') : '') : event.start < now.getTime() ? tr('nu') : time(event.start)
      rows.push({ event, label: [i > 0 && shortDay(day, now), hour].filter(Boolean).join(' ') })
    }
  }
  return rows.slice(0, max)
}

function AgendaWidget({ widget, home }) {
  const rows = upcoming(home.agenda.data?.events || [], home.now, ROWS[widget.size])
  if (rows.length === 0) return state(home.agenda, 'calendar', tr('Geen afspraken de komende dagen.'))
  return (
    <ul>
      {rows.map(({ event, label }) => (
        <li key={event.key} data-color={event.color}>
          <button onClick={() => (event.form ? home.onEvent(event) : home.onTab('agenda'))}>
            <i className="bar" />
            <span>
              <b>{event.title}</b>
              {widget.size === 's' && <small>{label}</small>}
            </span>
            {widget.size !== 's' && <time>{label}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function TaskLine({ task, home, day }) {
  const subject = useSubject(task.subject)
  const { checked, ticked, onClick } = useTick(task, home.onToggle)
  return (
    <li className={checked ? 'task done' : 'task'} data-ticked={ticked || undefined} data-color={subject?.color}>
      <button className="tick" role="checkbox" aria-checked={checked} aria-label={tr('{0} klaar', task.title)} onClick={onClick}>
        <i>{checked && <Icon name="check" />}</i>
      </button>
      <button onClick={() => home.onTask(task)}>
        <span>
          <b>{task.title}</b>
        </span>
        {day && <time>{day}</time>}
      </button>
    </li>
  )
}

function TasksWidget({ widget, home }) {
  const today = dayKey(home.now)
  const groups = groupTasks(home.tasks.data || [], today)
  const open = [...groups.today, ...groups.soon, ...groups.someday]
  if (open.length === 0) return state(home.tasks, 'tasks', home.tasks.data?.length > 0 ? tr('Alles is gedaan.') : tr('Nog geen taken.'))
  return (
    <ul>
      {open.slice(0, ROWS[widget.size]).map(task => (
        <TaskLine key={task.id} task={task} home={home} day={widget.size !== 's' && task.date && task.date !== today && shortDay(task.date, home.now)} />
      ))}
    </ul>
  )
}

// Hoeveel dagen je nog hebt, hoe ver je plan staat, en jezelf testen.
function StudyWidget({ widget, home }) {
  const today = dayKey(home.now)
  const { exams = [], cards = [] } = home.study.data || {}
  const due = dueCards(cards, today)
  const coming = exams.filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  if (coming.length + due.length === 0) {
    if (home.study.data && !cards.length) {
      return (
        <Empty icon="focus" action={tr('Studieplan maken')} onAction={home.onNewExam}>
          {tr('Zet je examen erin en je leerstof wordt verdeeld.')}
        </Empty>
      )
    }
    return state(home.study, 'cards', tr('Alles herhaald voor vandaag.'))
  }
  return (
    <ul>
      {coming.slice(0, ROWS[widget.size] - (due.length > 0 ? 1 : 0)).map((exam, i) => {
        const own = (home.tasks.data || []).filter(t => t.exam === exam.id)
        const done = own.filter(t => t.done).length
        const days = Math.round((fromKey(exam.date) - fromKey(today)) / 86400000)
        // De testknop hoort altijd in beeld, dus die staat na het eerste examen.
        return (
          <Fragment key={exam.id}>
            <li>
              <button onClick={() => home.onExam(exam)}>
                <span>
                  <b>{exam.title}</b>
                  {own.length > 0 && <small>{tr('{0} van {1} blokken klaar', done, own.length)}</small>}
                </span>
                <time>{days === 0 ? tr('vandaag') : widget.size === 's' ? tr('{0} d', days) : count(days, 'dag', 'dagen')}</time>
              </button>
            </li>
            {i === 0 && due.length > 0 && <TestLine due={due} home={home} />}
          </Fragment>
        )
      })}
      {coming.length === 0 && <TestLine due={due} home={home} />}
    </ul>
  )
}

// Het vak met de meeste vragen van vandaag eerst.
function TestLine({ due, home }) {
  const { subjects } = home.study.data
  const known = id => (subjects.some(s => s.id === id) ? id : '')
  const counts = new Map()
  for (const card of due) counts.set(known(card.subject), (counts.get(known(card.subject)) || 0) + 1)
  const [[subject, n]] = [...counts].sort((a, b) => b[1] - a[1])
  return (
    <li>
      <button onClick={() => home.onTest(subject)}>
        <span>
          <b>{tr('Test jezelf')}</b>
          <small>{subjects.find(s => s.id === subject)?.name || tr('Zonder vak')}</small>
        </span>
        <time>{count(n, 'vraag', 'vragen')}</time>
      </button>
    </li>
  )
}

const Calm = ({ home }) => <p>{home.calm.until ? tr('Stil tot je sessie klaar is om {0}.', time(home.calm.until)) : tr('Stil tot je sessie klaar is.')}</p>

function MailWidget({ widget, home }) {
  const { mail } = home
  if (home.calm) return <Calm home={home} />
  // Reclame hoort niet op je beginscherm. Belangrijk staat voorop.
  const groups = groupMail(mail.data?.messages || [], home.prefs.mailSenders)
  const all = home.prefs.mailGroups ? [...groups.important, ...groups.normal] : mail.data?.messages || []
  const messages = [...all.filter(m => m.unread), ...all.filter(m => !m.unread)].slice(0, ROWS[widget.size])
  if (mail.data === null && !mail.error) {
    return (
      <Empty icon="mail" action={tr('E-mail koppelen')} onAction={() => home.onSettings('mail')}>
        {tr('Je inbox, zonder je mailapp te openen.')}
      </Empty>
    )
  }
  if (messages.length === 0) return state(mail, 'mail', mail.data?.messages.length > 0 ? tr('Alleen reclame en nieuwsbrieven.') : tr('Je inbox is leeg.'))
  return (
    <ul>
      {messages.map(message => (
        <li key={message.uid}>
          <button className={message.unread ? 'unread' : undefined} onClick={() => home.onMessage(message)}>
            <span>
              <b>{message.from}</b>
              <small>{message.subject}</small>
            </span>
            {widget.size !== 's' && <time>{when(message.date, home.now)}</time>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function NewsWidget({ widget, home }) {
  if (home.calm) return <Calm home={home} />
  const { news, prefs, feeds, now } = home
  const items = visibleNews(news.data?.items || [], prefs.newsHide).slice(0, ROWS[widget.size])
  if (feeds.length === 0) {
    return (
      <Empty icon="news" action={tr('Nieuwssite toevoegen')} onAction={() => home.onSettings('news')}>
        {tr('Koppen van de sites die jij kiest.')}
      </Empty>
    )
  }
  if (items.length === 0) return state(news, 'news', tr('Geen nieuws.'))
  return (
    <ul>
      {items.map(item => (
        <li key={item.link}>
          <a
            href={item.link}
            draggable={false}
            onClick={event => {
              event.preventDefault()
              openLink(item.link)
            }}
          >
            {prefs.newsImages && widget.size !== 's' && item.image && (
              <img src={item.image} alt="" draggable={false} onError={e => e.currentTarget.remove()} />
            )}
            <span>
              <b>{item.title}</b>
              <small>
                {item.source} {when(item.date, now)}
              </small>
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function LinkWidget({ widget }) {
  return (
    <a
      className="link-tile"
      href={widget.url}
      draggable={false}
      onClick={event => {
        event.preventDefault()
        openLink(widget.url)
      }}
    >
      <i>{widget.name.charAt(0).toUpperCase()}</i>
      <span>
        <b>{widget.name}</b>
        <small>{new URL(widget.url).hostname.replace(/^www\./, '')}</small>
      </span>
    </a>
  )
}

function PlanWidget({ home }) {
  const today = dayKey(home.now)
  return (
    <QuickAdd
      label={tr('Afspraak of taak toevoegen')}
      placeholder={tr('Bv. tandarts morgen 14u30')}
      day={today}
      today={today}
      now={home.now}
      duration={home.prefs.duration}
      onAdd={home.onAdd}
      onDetails={home.onDetails}
    />
  )
}

function MonthWidget({ home }) {
  const today = dayKey(home.now)
  const events = home.agenda.data?.events || []
  const start = mondayOf(`${today.slice(0, 8)}01`)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter(
    (key, i, all) => all[i - (i % 7)].slice(0, 7) <= today.slice(0, 7)
  )
  return (
    <div className="mini-month">
      {days.slice(0, 7).map(key => (
        <span key={key}>{shortWeekday(fromKey(key))}</span>
      ))}
      {days.map(key => {
        const busy = eventsOnDay(events, key).length > 0
        const classes = [key === today && 'today', key.slice(0, 7) !== today.slice(0, 7) && 'other', busy && 'busy']
        return (
          <button key={key} className={classes.filter(Boolean).join(' ')} aria-label={dayAndMonth(fromKey(key))} onClick={() => home.onOpenDay(key)}>
            {fromKey(key).getDate()}
          </button>
        )
      })}
    </div>
  )
}

function NoteWidget({ widget, home }) {
  return (
    <button className="note" onClick={() => home.onConfigure(widget)}>
      {widget.text || <span>{tr('Tik om iets te schrijven.')}</span>}
    </button>
  )
}

// Titel, aantal en plusknop boven een widget.
export function heading(widget, home) {
  const today = dayKey(home.now)
  switch (widget.type) {
    case 'agenda':
      return { onAdd: () => home.onNewEvent(), addLabel: tr('Nieuwe afspraak') }
    case 'tasks':
      return { info: groupTasks(home.tasks.data || [], today).today.length, onAdd: () => home.onTask({ date: today }), addLabel: tr('Nieuwe taak') }
    case 'mail':
      return { info: home.calm ? 0 : waiting(home.mail.data, home.prefs) }
    case 'month':
      return { title: capitalize(monthAndYear(home.now)) }
    case 'weather':
      return { title: widget.place || tr('Weer'), onOpen: () => (widget.lat === undefined ? home.onConfigure(widget) : home.onWeather(widget)) }
    case 'smc':
      return { onOpen: () => openLink(widget.url) }
    case 'note':
      return { onOpen: () => home.onConfigure(widget) }
    default:
      return {}
  }
}
