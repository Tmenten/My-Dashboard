const { UserError } = require('./errors')

// Controleert een afspraak uit het formulier en geeft een schone versie terug.
function cleanEvent(input) {
  const title = String(input.title || '').trim().slice(0, 200)
  const location = String(input.location || '').trim().slice(0, 200)
  const time = value => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '')
  const start = time(input.start)
  const end = start ? time(input.end) : ''
  if (!title) throw new UserError('Geef de afspraak een naam.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new UserError('Kies een datum.')
  if (end && end < start) throw new UserError('De eindtijd ligt voor de begintijd.')
  return { title, date: input.date, start, end, location }
}

module.exports = { cleanEvent }
