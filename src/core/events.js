const { tr } = require('../shared/i18n')
const { UserError } = require('./errors')
const { REPEATS } = require('../shared/repeat')
const { addDays } = require('../shared/dates')

const MAX_STEPS = 50
const COLORS = 6
const isDay = value => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)
const clock = value => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '')
const text = (value, max) => String(value || '').trim().slice(0, max)
const color = value => (Number.isInteger(value) && value >= 0 && value < COLORS ? value : null)

// Controleert een afspraak uit het formulier en geeft een schone versie terug.
function cleanEvent(input) {
  const title = text(input.title, 200)
  const start = clock(input.start)
  const end = start ? clock(input.end) : ''
  if (!title) throw new UserError(tr('Geef de afspraak een naam.'))
  if (!isDay(input.date)) throw new UserError(tr('Kies een datum.'))
  if (end && end < start) throw new UserError(tr('De eindtijd ligt voor de begintijd.'))
  const event = { title, date: input.date, start, end, location: text(input.location, 200), note: text(input.note, 5000) }
  if (color(input.color) !== null) event.color = input.color
  if (text(input.task, 60) && !input.repeat) event.task = text(input.task, 60) // een blok voor een taak
  if (event.task && input.off === true) event.off = true // zie shared/blocks.js
  if (Object.hasOwn(REPEATS, input.repeat)) {
    event.repeat = input.repeat
    event.until = isDay(input.until) ? input.until : ''
    event.skip = (Array.isArray(input.skip) ? input.skip : []).filter(isDay)
    if (event.until && event.until < event.date) throw new UserError(tr('De herhaling stopt voor de eerste keer.'))
  }
  return event
}

function cleanTask(input) {
  const title = text(input.title, 200)
  if (!title) throw new UserError(tr('Geef de taak een naam.'))
  const task = {
    title,
    note: text(input.note, 5000),
    date: isDay(input.date) ? input.date : '', // leeg: ooit
    done: isDay(input.done) ? input.done : '', // de dag waarop hij klaar was
    important: input.important === true
  }
  const steps = (Array.isArray(input.steps) ? input.steps : [])
    .map(step => ({ title: text(step?.title, 200), done: step?.done === true }))
    .filter(step => step.title)
  if (text(input.subject, 60)) task.subject = text(input.subject, 60)
  if (text(input.exam, 60)) task.exam = text(input.exam, 60)
  if (Number.isInteger(input.minutes) && input.minutes >= 5 && input.minutes <= 600) task.minutes = input.minutes
  // Bij het plannen gekozen als eerste, tweede of derde taak van die dag.
  if (isDay(input.top)) Object.assign(task, { top: input.top, rank: [1, 2, 3].includes(input.rank) ? input.rank : 3 })
  if (isDay(input.parked) && !task.date) task.parked = input.parked // een gedachte van tijdens het focussen
  if (steps.length > 0) task.steps = steps.slice(0, MAX_STEPS)
  if (task.date && Object.hasOwn(REPEATS, input.repeat)) {
    task.repeat = input.repeat
    // De dag waar de reeks op steunt. Verschuif je één keer, dan blijft de volgende keer op haar vaste dag.
    task.since = isDay(input.since) && input.since <= addDays(task.date, 6) ? input.since : task.date
  }
  return task
}

// Een vak of project, om taken en focustijd bij elkaar te houden.
function cleanSubject(input) {
  const name = text(input.name, 60)
  if (!name) throw new UserError(tr('Geef het vak of project een naam.'))
  return { name, color: color(input.color) ?? 0 }
}

// Een examen of deadline. Het studieplan zelf bestaat uit gewone taken met dit nummer erbij.
function cleanExam(input) {
  const title = text(input.title, 100)
  if (!title) throw new UserError(tr('Geef het examen of de deadline een naam.'))
  if (!isDay(input.date)) throw new UserError(tr('Kies de dag van het examen.'))
  const weekdays = [0, 1, 2, 3, 4, 5, 6].filter(day => !Array.isArray(input.weekdays) || input.weekdays.includes(day))
  const exam = { title, date: input.date, subject: text(input.subject, 60), weekdays }
  const start = clock(input.start)
  const end = start ? clock(input.end) : ''
  if (end && end <= start) throw new UserError(tr('De eindtijd ligt voor de begintijd.'))
  if (start) Object.assign(exam, { start, end })
  if (text(input.location, 200)) exam.location = text(input.location, 200)
  return exam
}

// Een vraag met antwoord. `level` zegt hoe goed je hem kent, `due` wanneer hij terugkomt.
function cleanCard(input, today) {
  const front = text(input.front, 500)
  const back = text(input.back, 1000)
  if (!front || !back) throw new UserError(tr('Vul een vraag en een antwoord in.'))
  const level = Number.isInteger(input.level) && input.level >= 0 && input.level <= 6 ? input.level : 0
  return { front, back, subject: text(input.subject, 60), level, due: isDay(input.due) ? input.due : today }
}

// Een afgeronde focussessie uit een back-up; ongeldige regels vallen weg.
function cleanSession(input) {
  const { start, minutes } = input || {}
  if (!Number.isInteger(start) || !Number.isInteger(minutes) || minutes < 1 || minutes > 600 || !isDay(input.day)) return null
  return { start, day: input.day, minutes, task: text(input.task, 60), title: text(input.title, 200), subject: text(input.subject, 60) }
}

module.exports = { cleanEvent, cleanTask, cleanSubject, cleanExam, cleanCard, cleanSession, cleanColor: color }
