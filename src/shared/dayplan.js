// Je dag beginnen en afsluiten: wat bleef liggen, wat doe je eerst, en past het in de dag?
const { addDays, dayKey, eventsOnDay } = require('./dates')
const { tasksOnDay } = require('./tasks')
const { freeSlots } = require('./slots')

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

module.exports = { MAX_PICKS, applyPlan, parkedOn, budget, dayPhase, isEvening, leftovers, planDays, planned }
