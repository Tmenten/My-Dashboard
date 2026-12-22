// Je dag beginnen en afsluiten: wat bleef liggen, wat doe je eerst, en past het in de dag?
const { addDays, dayKey, eventsOnDay, fromKey } = require('./dates')
const { tasksOnDay } = require('./tasks')
const { freeSlots } = require('./slots')
const { isBlockOf } = require('./blocks')
const { shortBreak } = require('./focus')

const EVENING = 17
const MORNING = 5
const MAX_PICKS = 3

const isEvening = now => now.getHours() >= EVENING || now.getHours() < MORNING

// Waar je dag staat: night, morning (nog niet gepland), day, evening of closed (afgesloten).
function dayPhase(now, { plannedDay, closedDay }) {
  const hour = now.getHours()
  const today = dayKey(now)
  if (hour < MORNING) return 'night'
  if (hour >= EVENING) return closedDay === today ? 'closed' : 'evening'
  return plannedDay === today ? 'day' : 'morning'
}

// Welke dag je plant of afsluit. Na middernacht sluit je nog de vorige dag af.
function planDays(part, now) {
  const today = dayKey(now)
  if (part === 'plan') return { from: today, target: today }
  const from = now.getHours() < MORNING ? addDays(today, -1) : today
  return { from, target: addDays(from, 1) }
}

// Open taken die een nieuwe dag nodig hebben: bij het plannen die van vroeger, bij het afsluiten ook die van vandaag.
const leftovers = (tasks, target) => tasksOnDay(tasks, target, target).filter(t => !t.done && t.date < target)

// Gedachten die je tijdens het focussen opzij zette en die nog geen dag hebben.
const parkedOn = (tasks, from) => tasks.filter(t => !t.done && !t.date && t.parked >= from)

// De taken van de dag, met je keuzes voor wat bleef liggen ({ nummer: dag of '' }).
const planned = (tasks, target, moves) => [
  ...tasksOnDay(tasks, target, target).filter(t => !t.done && (moves[t.id] ?? target) === target),
  ...tasks.filter(t => !t.done && !t.date && moves[t.id] === target)
]

// Alleen wat verandert: andere dagen, en je eerste, tweede en derde taak.
function applyPlan(tasks, target, { moves, picks }) {
  const late = new Set(leftovers(tasks, target).map(t => t.id))
  const changed = []
  for (const task of tasks) {
    if (task.done) continue
    const next = { ...task }
    if (late.has(task.id)) next.date = moves[task.id] ?? target
    else if (!task.date && moves[task.id]) next.date = moves[task.id]
    if (!next.date) Object.assign(next, { repeat: undefined, since: undefined })
    else if (next.parked) next.parked = undefined
    const rank = next.date === target ? picks.indexOf(task.id) + 1 : 0
    if (rank > 0) Object.assign(next, { top: target, rank })
    else if (task.top === target) Object.assign(next, { top: undefined, rank: undefined })
    if (next.date !== task.date || next.top !== task.top || next.rank !== task.rank) changed.push(next)
  }
  return changed
}

// Hoeveel minuten werk er staat en hoeveel er vrij is. Een taak zonder duur telt als één focussessie.
function budget(tasks, events, target, now, { focusMinutes, dayStart, dayEnd }) {
  const free = freeSlots(eventsOnDay(events, target), target, { now, minutes: 5, dayStart, dayEnd })
  return {
    work: tasks.reduce((sum, t) => sum + (t.minutes || focusMinutes), 0),
    free: Math.round(free.reduce((sum, [a, b]) => sum + b - a, 0) / 60000),
    guessed: tasks.some(t => !t.minutes)
  }
}

const clock = ms => new Date(ms).toTimeString().slice(0, 5)

// Geeft elke taak een plek in je dag, in deze volgorde en met een korte pauze ertussen: { nummer: { start, end } }.
// Je begint niet voor `workStart`, tenzij het later niet meer past. Staat een taak al in je agenda (`there`), dan blijft ze daar. Wat niet meer past, ontbreekt.
function placeTasks(tasks, events, day, now, { focusMinutes, breakMinutes, dayStart, dayEnd, workStart = dayStart }) {
  const listed = eventsOnDay(events, day).filter(e => !e.allDay)
  const taken = [...listed]
  const places = {}
  let from = Math.max(now, fromKey(day).setHours(workStart, 0, 0, 0))
  for (const task of tasks) {
    const there = listed.find(e => e.end > now && isBlockOf(e, task))
    if (there) listed.splice(listed.indexOf(there), 1) // twee taken met dezelfde naam zijn twee blokken
    const minutes = task.minutes || focusMinutes
    const pause = shortBreak({ breakMinutes }, minutes)
    const slot = after => freeSlots(taken, day, { now: after, minutes, dayStart, dayEnd })[0]
    // Past het niet meer na de vorige taak, dan mag het ook ervoor. `after`: liever niet vroeger dan dit.
    const start = there ? there.start : (slot(Math.max(from, task.after || 0)) || slot(from) || slot(now))?.[0]
    if (!start) continue
    const end = there ? there.end : start + minutes * 60000
    if (!there) {
      taken.push({ title: task.title, start, end, allDay: false })
      from = end + pause * 60000
    }
    // Een afspraak tot middernacht eindigt nog op dezelfde dag.
    places[task.id] = { start: clock(start), end: clock(end) === '00:00' ? '23:59' : clock(end), ...(there && { there: true }) }
  }
  return places
}

const BEHIND = 10 * 60000

// Loop je achter op je blokken van vandaag? Dan schuiven de open blokken op vanaf nu, in dezelfde volgorde. Wat later op de
// dag staat en nog past, blijft staan: { moves: [{ event, start, end }], lost: [event] }. Anders null.
function catchUp(tasks, events, now, prefs) {
  const today = dayKey(new Date(now))
  const open = eventsOnDay(events, today).filter(e => !e.allDay && e.form?.task && tasks.some(t => t.id === e.form.task && !t.done))
  if (!open.some(e => e.start <= now - BEHIND)) return null
  const list = open.map(e => ({ id: e.form.id, title: e.form.id, after: e.start, minutes: Math.max(5, Math.round((e.end - e.start) / 60000)) }))
  const places = placeTasks(list, events.filter(e => !open.includes(e)), today, now, prefs)
  return {
    moves: open
      .filter(e => places[e.form.id])
      .map(event => ({ event, start: places[event.form.id].start, end: places[event.form.id].end }))
      .filter(m => m.start !== m.event.form.start),
    lost: open.filter(e => !places[e.form.id])
  }
}

module.exports = { catchUp, MAX_PICKS, placeTasks, applyPlan, parkedOn, budget, dayPhase, isEvening, leftovers, planDays, planned }
