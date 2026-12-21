const { addDays, dayKey, eventsOnDay, fromKey } = require('./dates')

const STEP = 5 * 60 * 1000

// Vrije stukken op een dag tussen `dayStart` en `dayEnd` uur, van minstens `minutes`. Vandaag begint vanaf nu.
function freeSlots(events, day, { now, minutes, dayStart, dayEnd }) {
  const at = hour => fromKey(day).setHours(hour, 0, 0, 0)
  let from = Math.max(at(dayStart), Math.ceil(now / STEP) * STEP)
  const end = at(dayEnd)
  const slots = []
  const add = until => {
    if (until - from >= minutes * 60000) slots.push([from, until])
  }
  const busy = eventsOnDay(events, day).filter(e => !e.allDay && e.end > e.start).sort((a, b) => a.start - b.start)
  for (const event of busy) {
    add(Math.min(event.start, end))
    from = Math.max(from, event.end)
  }
  add(end)
  return slots
}

// Het eerste moment waarop het past, tot `ahead` dagen vooruit: { date, start } of null.
function findSlot(events, day, options, ahead = 14) {
  for (let i = 0; i <= ahead; i++) {
    const key = addDays(day, i)
    const [slot] = freeSlots(events, key, options)
    if (slot) {
      const date = new Date(slot[0])
      return { date: dayKey(date), start: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }
    }
  }
  return null
}

// Waar je nu in zit, en tot wanneer je vrij bent.
function currentMoment(events, now) {
  const timed = eventsOnDay(events, dayKey(new Date(now))).filter(e => !e.allDay)
  return { busy: timed.find(e => e.start <= now && e.end > now) || null, next: timed.find(e => e.start > now) || null }
}

module.exports = { freeSlots, findSlot, currentMoment }
