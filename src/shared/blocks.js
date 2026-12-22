const { fromKey } = require('./dates')

// Een blok is een afspraak die bij een taak hoort (`event.task`). Elke taak heeft er hoogstens één.
const blockId = task => `blok-${task.id}`

// Hoort deze afspraak bij de taak? Een afspraak zonder taak telt mee als ze dezelfde naam heeft.
const isBlockOf = (event, task) => (event.form?.task ? event.form.task === task.id : event.title === task.title)

// De taken die je op deze dag niet al als blok ziet staan.
const withoutBlock = (tasks, dayEvents) => tasks.filter(t => !dayEvents.some(e => e.form?.task === t.id))

// Houdt de blokken gelijk met hun taak, nadat de taken `ids` veranderden. Een blok dat niet meer klopt, gaat uit
// (`off`) en niet weg: haal je de wijziging terug, dan staat het er weer. Wat al voorbij is, blijft staan.
function syncBlocks(events, tasks, ids, now) {
  if (!events.some(e => e.task && ids.includes(e.task))) return events
  return events.flatMap(event => {
    if (!event.task || !ids.includes(event.task)) return [event]
    const task = tasks.find(t => t.id === event.task)
    const start = +fromKey(event.date, event.start || '00:00')
    const end = +fromKey(event.date, event.end || event.start || '23:59')
    if (end <= now) return event.off ? [] : [event]
    const off = !task || (task.done ? start > now : task.date !== event.date)
    return [{ ...event, title: task ? task.title : event.title, off: off || undefined }]
  })
}

// Wat er te zien is, met erbij of de taak al klaar is.
const shownBlocks = (events, tasks) =>
  events.filter(e => !e.off).map(e => (e.task && tasks.find(t => t.id === e.task)?.done ? { ...e, done: true } : e))

module.exports = { blockId, isBlockOf, withoutBlock, syncBlocks, shownBlocks }
