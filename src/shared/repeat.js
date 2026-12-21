const { addDays, occursOn } = require('./dates')

// Hoe een afspraak of taak kan terugkomen.
const REPEATS = {
  day: 'Elke dag',
  workday: 'Elke werkdag',
  week: 'Elke week',
  twoweeks: 'Om de twee weken',
  month: 'Elke maand',
  year: 'Elk jaar'
}
const LONGEST = 366 * 4 + 1

// De eerstvolgende dag na `after` waarop de reeks valt die op `since` begon.
function nextDay(repeat, since, after) {
  for (let key = addDays(after < since ? since : after, after < since ? 0 : 1), i = 0; i < LONGEST; i++, key = addDays(key, 1)) {
    if (occursOn({ date: since, repeat }, key)) return key
  }
  return null
}

module.exports = { REPEATS, nextDay }
