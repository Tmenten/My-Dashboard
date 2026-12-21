const { UserError } = require('./errors')
const { REPEATS } = require('../shared/repeat')

const MAX_STEPS = 50
const COLORS = 6
const isDay = value => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)
const text = (value, max) => String(value || '').trim().slice(0, max)
const color = value => (Number.isInteger(value) && value >= 0 && value < COLORS ? value : null)

// Controleert een afspraak uit het formulier en geeft een schone versie terug.
function cleanEvent(input) {
  const title = text(input.title, 200)
  const time = value => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '')
  const start = time(input.start)
  const end = start ? time(input.end) : ''
  if (!title) throw new UserError('Geef de afspraak een naam.')
  if (!isDay(input.date)) throw new UserError('Kies een datum.')
  if (end && end < start) throw new UserError('De eindtijd ligt voor de begintijd.')
  const event = { title, date: input.date, start, end, location: text(input.location, 200), note: text(input.note, 5000) }
  if (color(input.color) !== null) event.color = input.color
  if (Object.hasOwn(REPEATS, input.repeat)) {
    event.repeat = input.repeat
    event.until = isDay(input.until) ? input.until : ''
    event.skip = (Array.isArray(input.skip) ? input.skip : []).filter(isDay)
    if (event.until && event.until < event.date) throw new UserError('De herhaling stopt voor de eerste keer.')
  }
  return event
}

function cleanTask(input) {
  const title = text(input.title, 200)
  if (!title) throw new UserError('Geef de taak een naam.')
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
  if (steps.length > 0) task.steps = steps.slice(0, MAX_STEPS)
  if (task.date && Object.hasOwn(REPEATS, input.repeat)) {
    task.repeat = input.repeat
    // De dag waar de reeks op steunt. Schuif je één keer door, dan blijft de volgende keer op haar vaste dag.
    task.since = isDay(input.since) && input.since <= task.date ? input.since : task.date
  }
  return task
}

module.exports = { cleanEvent, cleanTask, cleanColor: color }
