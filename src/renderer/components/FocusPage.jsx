import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { addDays, dayKey, fromKey, mondayOf } from '../../shared/dates'
import { duration, total } from '../../shared/focus'
import { groupTasks } from '../../shared/tasks'
import { radioKeys } from '../focus-place'
import { capitalize, dayAndMonth, shortDate, shortWeekday, time, weekday } from '../format'
import { SubjectSelect, SubjectTag } from '../subjects.jsx'
import { useCompact } from '../useCompact'
import { Decks } from './Cards.jsx'
import Empty from './Empty.jsx'
import { Arc } from './FocusScreen.jsx'
import Icon from './Icon.jsx'
import Nudge from './Nudge.jsx'
import Problems from './Problems.jsx'

const SUGGESTED = 5
const SMALL = 5 // beginnen is het moeilijkste, dus maak het klein
const SUGGESTED_COMPACT = 3
const LOW = 720 // op een laag scherm blijft de startknop zo in beeld

// Kies één ding, kies hoe lang, en begin.
function Start({ tasks, today, prefs, focus, onStart, onOpen, onNewSubject }) {
  const groups = groupTasks(tasks, today)
  const choices = [...groups.today, ...groups.soon, ...groups.someday].slice(0, useCompact() ? (window.innerHeight < LOW ? 2 : SUGGESTED_COMPACT) : SUGGESTED)
  const [picked, setPicked] = useState(null)
  const [own, setOwn] = useState(null) // een eigen onderwerp, zonder taak
  const [subject, setSubject] = useState('')
  const [minutes, setMinutes] = useState(null)
  const task = own === null ? choices.find(t => t.id === picked) || choices[0] : undefined
  const lengths = [...new Set([prefs.focusMinutes, 50, 90])].sort((a, b) => a - b)
  if (task?.minutes && !lengths.includes(task.minutes) && task.minutes <= 240) lengths.push(task.minutes)
  const length = minutes ?? (task?.minutes && lengths.includes(task.minutes) ? task.minutes : prefs.focusMinutes)

  if (focus.timer) {
    const { timer } = focus
    return (
      <div className="running">
        <p>{timer.phase === 'done' ? tr('Je sessie is klaar.') : timer.phase === 'break' ? tr('Je hebt pauze.') : tr('Je werkt aan {0}.', timer.title || tr('iets'))}</p>
        <button className="filled" onClick={onOpen}>
          {tr('Focusscherm openen')}
        </button>
      </div>
    )
  }
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        onStart(task || { title: own?.trim() || '', subject }, length)
      }}
    >
      <div className="choices" role="radiogroup" aria-label={tr('Waar werk je aan?')} onKeyDown={radioKeys}>
        {choices.map(t => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={task === t}
            tabIndex={task === t || (!task && t === choices[0]) ? 0 : -1}
            onClick={() => {
              setPicked(t.id)
              setOwn(null)
              setMinutes(null)
            }}
          >
            <i />
            <span>
              {t.title}
              <SubjectTag id={t.subject} />
            </span>
            {t.minutes && <small>{duration(t.minutes)}</small>}
          </button>
        ))}
        <div className="choice-own" data-on={own !== null || choices.length === 0}>
          <input
            aria-label={tr('Iets anders')}
            placeholder={choices.length > 0 ? tr('Iets anders') : tr('Waar ga je aan werken?')}
            value={own ?? ''}
            maxLength={200}
            onFocus={() => setOwn(own ?? '')}
            onBlur={() => !own?.trim() && setOwn(null)}
            onChange={event => setOwn(event.target.value)}
          />
        </div>
      </div>
      {own !== null && own.trim() && (
        <div className="group">
          <SubjectSelect value={subject} onChange={setSubject} onNew={onNewSubject} />
        </div>
      )}
      <div className="segments" role="group" aria-label={tr('Hoe lang?')}>
        {lengths.map(n => (
          <button key={n} type="button" aria-pressed={length === n} onClick={() => setMinutes(n)}>
            {n} min
          </button>
        ))}
        <button type="button" aria-pressed={length === 0} onClick={() => setMinutes(0)}>
          {tr('Zonder einde')}
        </button>
      </div>
      <button className="start wide">
        <Icon name="play" />
        {length ? tr('Start {0}', duration(length)) : tr('Start')}
      </button>
      {length !== SMALL && (
        <button type="button" className="text small-start" onClick={() => onStart(task || { title: own?.trim() || '', subject }, SMALL, length || prefs.focusMinutes)}>
          {tr('Geen zin? Begin met {0} minuten', SMALL)}
        </button>
      )}
    </form>
  )
}

function Exams({ exams, tasks, today, onExam, onNewExam, onReplan, onClean }) {
  const shown = exams.filter(e => e.date >= addDays(today, -1)).sort((a, b) => a.date.localeCompare(b.date))
  const past = exams.filter(e => e.date < addDays(today, -1)).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <section aria-labelledby="exams-title">
      <header className="section-head">
        <h3 id="exams-title">{tr('Examens en deadlines')}</h3>
        <button className="round" aria-label={tr('Examen of deadline toevoegen')} title={tr('Toevoegen')} onClick={onNewExam}>
          <Icon name="plus" />
        </button>
      </header>
      <Nudge tasks={tasks} exams={exams} today={today} onReplan={onReplan} onClean={onClean} />
      {shown.length === 0 && (
        <Empty icon="calendar" action={tr('Studieplan maken')} onAction={onNewExam}>
          {tr('Zet je examen erin, dan verdeelt het dashboard je leerstof over de dagen die je nog hebt.')}
        </Empty>
      )}
      <ul className="exams">
        {shown.map(exam => {
          const own = tasks.filter(t => t.exam === exam.id)
          const done = own.filter(t => t.done).length
          const days = Math.round((fromKey(exam.date) - fromKey(today)) / 86400000)
          return (
            <li key={exam.id}>
              <button onClick={() => onExam(exam)}>
                <span className="exam-days">
                  <b>{days <= 0 ? (days === 0 ? tr('nu') : '') : days}</b>
                  <small>{days < 0 ? tr('voorbij') : days === 0 ? tr('vandaag') : days === 1 ? tr('dag') : tr('dagen')}</small>
                </span>
                <span className="grow">
                  <strong>{exam.title}</strong>
                  <small>
                    {weekday(fromKey(exam.date))} {dayAndMonth(fromKey(exam.date))}{exam.start && ` ${tr('om {0}', exam.start)}`} <SubjectTag id={exam.subject} />
                  </small>
                  {own.length > 0 && (
                    <span className="meter" role="img" aria-label={tr('{0} van {1} blokken klaar', done, own.length)}>
                      <i style={{ width: `${(done / own.length) * 100}%` }} />
                    </span>
                  )}
                </span>
                {own.length > 0 && <small className="exam-count">{done}/{own.length}</small>}
              </button>
            </li>
          )
        })}
      </ul>
      {past.length > 0 && (
        <details className="past">
          <summary>{tr('Voorbij ({0})', past.length)}</summary>
          <div className="group">
            {past.map(exam => (
              <button key={exam.id} onClick={() => onExam(exam)}>
                <span className="grow">{exam.title}</span>
                <small>{shortDate(fromKey(exam.date))}</small>
              </button>
            ))}
          </div>
        </details>
      )}
    </section>
  )
}

// Focustijd per dag. De stippellijn is je dagdoel.
function Week({ sessions, monday, today, goal, picked, onPick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const minutes = days.map(key => total(sessions.filter(s => s.day === key)))
  const top = Math.max(goal * 1.15, ...minutes)
  return (
    <ol className="week-bars" data-goal={tr('doel {0}', duration(goal))} style={{ '--goal': goal / top }}>
      {days.map((key, i) => (
        <li key={key} className={[key === today && 'today', key > today && 'ahead'].filter(Boolean).join(' ') || undefined}>
          <button
            type="button"
            disabled={key > today}
            aria-pressed={key === picked}
            aria-label={`${weekday(fromKey(key))} ${dayAndMonth(fromKey(key))}: ${duration(minutes[i])}`}
            onClick={() => onPick(key)}
          >
            <span className="bar-space">
              {minutes[i] > 0 && <small>{duration(minutes[i])}</small>}
              <i style={{ height: `${(minutes[i] / top) * 100}%` }} />
            </span>
            <span>{shortWeekday(fromKey(key))}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function Progress({ study, focus, prefs, now, onSubject, onNewSubject, onSession }) {
  const today = dayKey(now)
  const thisWeek = mondayOf(today)
  const [monday, setMonday] = useState(thisWeek)
  const { subjects, sessions } = study
  const week = sessions.filter(s => s.day >= monday && s.day < addDays(monday, 7))
  const [picked, setPicked] = useState(null) // een dag uit de week, anders vandaag
  const day = picked && picked >= monday && picked < addDays(monday, 7) ? picked : today
  const listed = sessions.filter(s => s.day === day).reverse()
  const bySubject = [...subjects, { id: '', name: tr('Zonder vak') }]
    .map(s => ({ ...s, minutes: total(week.filter(x => (s.id ? x.subject === s.id : !subjects.some(y => y.id === x.subject)))) }))
    .filter(s => s.id || s.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
  const all = Math.max(1, total(week))
  const part = Math.min(1, focus.today / prefs.dailyGoal)

  return (
    <section className="panel progress" aria-labelledby="progress-title">
      <h2 id="progress-title">{tr('Je voortgang')}</h2>
      <p className="today-total">
        <Arc progress={part} />
        <strong>{duration(focus.today)}</strong>
        <span>{part >= 1 ? tr('vandaag, je dagdoel is gehaald') : tr('vandaag, nog {0} tot je dagdoel', duration(prefs.dailyGoal - focus.today).replaceAll(' ', '\u00a0'))}</span>
      </p>

      <header className="section-head">
        <h3>{monday === thisWeek ? tr('Deze week') : tr('Week van {0}', shortDate(fromKey(monday)))}</h3>
        <span className="week-total">{duration(total(week))}</span>
        <button className="round" aria-label={tr('Vorige week')} disabled={monday <= addDays(thisWeek, -112)} onClick={() => setMonday(addDays(monday, -7))}>
          <Icon name="left" />
        </button>
        <button className="round" aria-label={tr('Volgende week')} disabled={monday >= thisWeek} onClick={() => setMonday(addDays(monday, 7))}>
          <Icon name="right" />
        </button>
      </header>
      <Week sessions={sessions} monday={monday} today={today} goal={prefs.dailyGoal} picked={day} onPick={setPicked} />

      <header className="section-head">
        <h3>{tr('Vakken en projecten')}</h3>
        <button className="round" aria-label={tr('Vak of project toevoegen')} title={tr('Toevoegen')} onClick={() => onNewSubject()}>
          <Icon name="plus" />
        </button>
      </header>
      {bySubject.length === 0 && <p className="quiet">{tr('Maak een vak of project en zie waar je tijd naartoe gaat.')}</p>}
      <ul className="subject-list">
        {bySubject.map(s => {
          const row = (
            <>
              <span className="subject" data-color={s.color ?? 5}>
                {s.name}
              </span>
              <small>{duration(s.minutes)}</small>
              <span className="meter" data-color={s.color ?? 5} aria-hidden="true">
                <i style={{ width: `${(s.minutes / all) * 100}%` }} />
              </span>
            </>
          )
          return <li key={s.id || 'none'}>{s.id ? <button onClick={() => onSubject(s)}>{row}</button> : <div>{row}</div>}</li>
        })}
      </ul>

      <header className="section-head">
        <h3>
          {day === today ? tr('Vandaag') : `${capitalize(weekday(fromKey(day)))} ${shortDate(fromKey(day))}`}
        </h3>
        <button className="round" aria-label={tr('Studietijd toevoegen')} title={tr('Studietijd toevoegen')} onClick={() => onSession({ day })}>
          <Icon name="plus" />
        </button>
      </header>
      {listed.length === 0 && <p className="quiet">{tr('Geen sessies. Vergat je de timer, voeg je tijd dan hier toe.')}</p>}
      <ul className="sessions">
        {listed.map(s => (
          <li key={s.start}>
            <button onClick={() => onSession(s)}>
              <time>{time(s.start)}</time>
              <span className="grow">{s.title || tr('Focus')}</span>
              <small>{duration(s.minutes)}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function FocusPage({ study, tasks, focus, prefs, now, error, onRetry, onStart, onOpen, onExam, onNewExam, onReplan, onClean, onSession, onSubject, onNewSubject, onDeck, onTest, onNewCards }) {
  const today = dayKey(now)
  return (
    <>
      <section className="panel focus-start" aria-labelledby="focus-title">
        <h2 id="focus-title">{tr('Waar werk je aan?')}</h2>
        <Problems error={error} onRetry={onRetry} />
        <Start tasks={tasks} today={today} prefs={prefs} focus={focus} onStart={onStart} onOpen={onOpen} onNewSubject={onNewSubject} />
        <Exams exams={study.exams} tasks={tasks} today={today} onExam={onExam} onNewExam={onNewExam} onReplan={onReplan} onClean={onClean} />
        <Decks cards={study.cards || []} subjects={study.subjects} today={today} onOpen={onDeck} onTest={onTest} onNew={onNewCards} />
      </section>
      <Progress study={study} focus={focus} prefs={prefs} now={now} onSubject={onSubject} onNewSubject={onNewSubject} onSession={onSession} />
    </>
  )
}
