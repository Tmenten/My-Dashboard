const { tr } = require('./i18n')
const { addDays, fromKey } = require('./dates')

const LEARN = 0.6 // het eerste deel van de tijd leer je nieuwe stof, daarna vooral herhalen
const HARD_DAY = 4 // meer blokken per dag houdt bijna niemand vol

// Verdeelt de leerstof over de dagen tot je examen. Elk onderdeel komt drie keer terug: leren, na een paar
// dagen herhalen en later nog eens. Gespreid herhalen en jezelf testen werkt beter dan alles op het einde.
// `weekdays`: de dagen waarop je studeert, met maandag als 0.
function makePlan({ title, parts, examDay, from, weekdays, minutes }) {
  const days = []
  for (let key = from; key < examDay && days.length < 400; key = addDays(key, 1)) {
    if (weekdays.includes((fromKey(key).getDay() + 6) % 7)) days.push(key)
  }
  if (days.length === 0 || parts.length === 0) return { blocks: [], days: days.length, most: 0 }

  const load = days.map(() => 0)
  const blocks = []
  // De rustigste dag van een paar dagen rond het ideale moment, en nooit voor `least`.
  const place = (ideal, least, slack) => {
    const last = days.length - 1
    let best = Math.min(last, Math.max(least, Math.round(ideal)))
    for (let i = Math.max(least, best - slack); i <= Math.min(last, best + slack); i++) if (load[i] < load[best]) best = i
    load[best]++
    return best
  }
  const add = (index, kind, name) => blocks.push({ date: days[index], kind, title: name, minutes })

  const learnDays = Math.max(1, Math.round(days.length * LEARN))
  parts.forEach((part, i) => {
    const first = Math.min(days.length - 1, Math.floor((i * learnDays) / parts.length))
    load[first]++
    add(first, 'learn', tr('{0}: leren', part))
    const room = days.length - 1 - first
    if (room < 1) return
    const second = place(first + Math.max(1, Math.min(3, room * 0.25)), first + 1, 1)
    add(second, 'review', tr('{0}: herhalen', part))
    if (days.length - 1 - second < 2) return
    add(place(second + (days.length - 1 - second) * 0.6, second + 1, 2), 'review', tr('{0}: nog eens herhalen', part))
  })
  if (days.length > 2) {
    load[days.length - 1]++
    add(days.length - 1, 'test', tr('Proefexamen {0}', title.replace(/^(examen|toets|tentamen) /i, '')))
  }
  const order = { learn: 0, review: 1, test: 2 }
  blocks.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind])
  return { blocks, days: days.length, most: Math.max(...load) }
}

// Schuift wat bleef liggen naar de komende studiedagen, met de volgorde zoals ze was.
function replan(tasks, { today, examDay, weekdays }) {
  const days = []
  for (let key = today; key < examDay && days.length < 400; key = addDays(key, 1)) {
    if (weekdays.includes((fromKey(key).getDay() + 6) % 7)) days.push(key)
  }
  const open = tasks.filter(t => !t.done).sort((a, b) => a.date.localeCompare(b.date))
  if (days.length === 0 || open.length === 0) return []
  return open.map((task, i) => ({ ...task, date: days[Math.floor((i * days.length) / open.length)] }))
}

const HINTS = {
  learn: tr('Lees, maak een korte samenvatting en sluit af met drie vragen aan jezelf.'),
  review: tr('Zonder boek: schrijf op wat je nog weet en kijk daarna pas na wat er ontbrak.'),
  test: tr('Doe alsof het echt is: een lege tafel, een klok en geen notities.')
}

module.exports = { makePlan, replan, HINTS, HARD_DAY }
