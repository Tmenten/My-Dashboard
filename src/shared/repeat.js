const { tr } = require('./i18n')
const { addDays, occursOn } = require('./dates')

// Hoe een afspraak of taak kan terugkomen.
const REPEATS = {
  day: tr('Elke dag'),
  workday: tr('Elke werkdag'),
  week: tr('Elke week'),
  twoweeks: tr('Om de twee weken'),
  month: tr('Elke maand'),
  year: tr('Elk jaar')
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
