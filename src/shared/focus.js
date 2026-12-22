// De focustimer, los van scherm en server. Beide rekenen met dezelfde regels, zodat je telefoon en je
// computer hetzelfde tonen, en een sessie ook doorloopt als je het venster sluit.
const { dayKey } = require('./dates')
const { tr } = require('./i18n')

const MINUTE = 60 * 1000
const OPEN_MAX = 4 * 60 // een sessie zonder einde stopt na vier uur, voor als je hem vergeet
const FORGOTTEN = 12 * 60 * MINUTE // zo lang gepauzeerd: dan was het gedaan

// Hoeveel er al gewerkt is, en wat er nog rest (null bij een sessie zonder einde).
const spent = (timer, now) => timer.ran + (timer.since ? Math.max(0, now - timer.since) : 0)
const left = (timer, now) => (timer.length ? Math.max(0, timer.length - spent(timer, now)) : null)
const endsAt = timer => (timer.since && timer.length ? timer.since + timer.length - timer.ran : null)
const isRunning = timer => Boolean(timer?.since) && timer.phase !== 'done'

function startTimer({ phase, minutes, task, title, subject, round, work }, now) {
  return {
    phase, // focus, break of done
    length: minutes * MINUTE, // 0: zonder einde
    ran: 0,
    since: now, // null: gepauzeerd
    startedAt: now,
    task: task || '',
    title: title || '',
    subject: subject || '',
    round: round || 1,
    work: work ?? minutes // hoe lang een ronde duurt, voor na de pauze
  }
}

const pause = (timer, now) => (isRunning(timer) ? { ...timer, ran: spent(timer, now), since: null, pausedAt: now } : timer)
const resume = (timer, now) => (timer.phase !== 'done' && !timer.since ? { ...timer, since: now, pausedAt: undefined } : timer)
const extend = (timer, minutes) => (timer.length && timer.phase !== 'done' ? { ...timer, length: timer.length + minutes * MINUTE } : timer)

// Wat er in je logboek komt. Minder dan een minuut telt niet mee.
function logOf(timer, now) {
  const minutes = Math.round(Math.min(spent(timer, now), timer.length || OPEN_MAX * MINUTE) / MINUTE)
  if (timer.phase !== 'focus' || minutes < 1) return null
  return { start: timer.startedAt, day: dayKey(new Date(timer.startedAt)), minutes, task: timer.task, title: timer.title, subject: timer.subject }
}

// Sluit af wat intussen voorbij is: { timer, log }. `log` is de sessie die erbij komt, of null.
function settle(timer, now) {
  if (!timer || timer.phase === 'done') return { timer, log: null }
  if (!timer.since) {
    return now - timer.pausedAt > FORGOTTEN ? { timer: null, log: logOf(timer, now) } : { timer, log: null }
  }
  const limit = timer.length || OPEN_MAX * MINUTE
  if (spent(timer, now) < limit) return { timer, log: null }
  const end = timer.since + limit - timer.ran
  return { timer: { ...timer, phase: 'done', was: timer.phase, ran: limit, since: null, endedAt: end }, log: logOf(timer, end) }
}

// Zelf gekozen, of automatisch (0): hoe langer je werkte, hoe langer de pauze.
const shortBreak = (prefs, worked) => prefs.breakMinutes || (worked >= 75 ? 15 : worked >= 40 ? 10 : 5)
// Na zoveel rondes is een lange pauze aan de beurt.
const breakAfter = (round, prefs, worked = 0) =>
  round % prefs.focusRounds === 0 ? Math.max(prefs.longBreakMinutes, shortBreak(prefs, worked)) : shortBreak(prefs, worked)

const total = sessions => sessions.reduce((sum, s) => sum + s.minutes, 0)

function duration(minutes) {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  if (hours === 0) return tr('{0} min', rest)
  return rest ? tr('{0} u {1}', hours, rest) : tr('{0} u', hours)
}

// 25:00, 4:59, en 1:05:00 vanaf een uur
function clock(ms, up) {
  const seconds = up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000)
  const pad = n => String(n).padStart(2, '0')
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

module.exports = { MINUTE, spent, left, endsAt, isRunning, startTimer, pause, resume, extend, settle, logOf, shortBreak, breakAfter, total, duration, clock }
