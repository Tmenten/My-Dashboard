const { tr } = require('./i18n')
const { addDays, dayKey, eventsOnDay, fromKey } = require('./dates')
const { freeSlots } = require('./slots')

const LEARN = 0.6 // het eerste deel van de tijd leer je nieuwe stof, daarna vooral herhalen
const HARD_DAY = 4 // meer blokken per dag houdt bijna niemand vol
const USABLE = 0.6 // van je vrije tijd: de rest is eten, reizen en even niets
const EXAM_DAY = 1 // op de dag van een ander examen past er hoogstens één blok bij

const kindOrder = { learn: 0, review: 1, test: 2 }

// De studiedagen tot je examen. `weekdays`: de dagen waarop je studeert, met maandag als 0.
function studyDays(from, examDay, weekdays) {
  const days = []
  for (let key = from; key < examDay && days.length < 400; key = addDays(key, 1)) {
    if (weekdays.includes((fromKey(key).getDay() + 6) % 7)) days.push(key)
  }
  return days
}

// Een studieblok dat al een uur in je agenda heeft, telt mee als taak en niet ook nog als afspraak.
const isStudyBlock = (event, tasks) => Boolean(event.form?.task) && tasks.some(t => t.id === event.form.task && t.exam && !t.done)

// Hoeveel blokken er op een dag nog bij kunnen, naast je afspraken en het studiewerk voor andere examens.
function roomOn({ events, tasks, exams, exam, now, minutes, dayStart, dayEnd }) {
  const others = tasks.filter(t => !t.done && t.exam && t.exam !== exam)
  const busy = events.filter(e => !isStudyBlock(e, tasks))
  const taken = new Map()
  for (const task of others) {
    const known = taken.get(task.date) || { blocks: 0, minutes: 0 }
    taken.set(task.date, { blocks: known.blocks + 1, minutes: known.minutes + (task.minutes || minutes) })
  }
  return day => {
    const work = taken.get(day) || { blocks: 0, minutes: 0 }
    const slots = freeSlots(eventsOnDay(busy, day), day, { now, minutes: Math.min(minutes, 25), dayStart, dayEnd })
    const free = slots.reduce((sum, [a, b]) => sum + b - a, 0) / 60000
    const most = exams.some(e => e.id !== exam && e.date === day) ? EXAM_DAY : HARD_DAY
    return Math.max(0, Math.min(most - work.blocks, Math.floor((free * USABLE - work.minutes) / minutes)))
  }
}

// Houdt bij hoe vol elke dag al is.
function planner(days, room) {
  const rooms = days.map(room)
  const load = days.map(() => 0)
  const sums = []
  let sum = 0
  for (const n of rooms) sums.push((sum += n))
  return {
    load,
    // De dag waarop dit deel (0 tot 1) van alle ruimte op is.
    at: part => {
      const index = sum > 0 ? sums.findIndex(n => n > part * sum) : Math.floor(part * days.length)
      return index < 0 ? days.length - 1 : index
    },
    // De rustigste dag dicht bij het ideale moment, en nooit voor `least`. Is alles vol, dan komt er niets
    // uit, tenzij het blok er echt bij moet (`must`).
    place: (ideal, least, slack, must) => {
      const wanted = Math.min(days.length - 1, Math.max(least, Math.round(ideal)))
      let best = -1
      let lowest = Infinity
      for (let i = Math.max(0, least); i < days.length; i++) {
        const full = load[i] >= rooms[i]
        if (full && !must) continue
        const away = Math.abs(i - wanted)
        const cost = (full ? 1000 * (1 + load[i] - rooms[i]) : 0) + (away > slack ? 20 + away : load[i]) + away * 0.01
        if (cost < lowest) [best, lowest] = [i, cost]
      }
      if (best >= 0) load[best]++
      return best
    }
  }
}

// Verdeelt de leerstof over de dagen tot je examen. Elk onderdeel komt drie keer terug: leren, na een paar
// dagen herhalen en later nog eens. Gespreid herhalen en jezelf testen werkt beter dan alles op het einde.
// Past niet alles, dan valt eerst herhaling weg (`short`); nieuwe leerstof blijft er altijd in.
function makePlan({ title, parts, examDay, from, weekdays, minutes, room = () => HARD_DAY }) {
  const days = studyDays(from, examDay, weekdays)
  if (days.length === 0 || parts.length === 0) return { blocks: [], days: days.length, most: 0, short: 0 }

  const plan = planner(days, room)
  const blocks = []
  let short = 0
  const add = (index, kind, name) => {
    if (index < 0) short++
    else blocks.push({ date: days[index], kind, title: name, minutes })
    return index
  }
  const last = days.length - 1

  let previous = 0
  const learned = parts.map((part, i) => {
    previous = plan.place(plan.at((i / parts.length) * LEARN), previous, 0, true)
    return add(previous, 'learn', tr('{0}: leren', part))
  })
  if (days.length > 2) add(plan.place(last, Math.max(previous, last - 1), 0, true), 'test', tr('Proefexamen {0}', title.replace(/^(examen|toets|tentamen|exam|test) /i, '')).trim())
  const again = parts.map((part, i) => {
    const left = last - learned[i]
    return left < 1 ? -1 : add(plan.place(learned[i] + Math.max(1, Math.min(3, left * 0.25)), learned[i] + 1, 1), 'review', tr('{0}: herhalen', part))
  })
  parts.forEach((part, i) => {
    const left = last - again[i]
    if (again[i] >= 0 && left >= 2) add(plan.place(again[i] + left * 0.6, again[i] + 1, 2), 'review', tr('{0}: nog eens herhalen', part))
  })
  blocks.sort((a, b) => a.date.localeCompare(b.date) || kindOrder[a.kind] - kindOrder[b.kind])
  return { blocks, days: days.length, most: Math.max(...plan.load), short }
}

const partOf = task => (task.title || '').split(': ').slice(0, -1).join(': ') || task.id

// Verdeelt open blokken opnieuw over de studiedagen die er nog zijn. De volgorde blijft, en twee blokken van
// hetzelfde onderdeel komen niet op dezelfde dag zolang dat kan.
function replan(tasks, { today, examDay, weekdays, room = () => HARD_DAY }) {
  const days = studyDays(today, examDay, weekdays)
  const open = tasks.filter(t => !t.done).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
  if (days.length === 0 || open.length === 0) return []
  const plan = planner(days, room)
  const seen = new Map()
  let previous = 0
  return open.map((task, i) => {
    const part = partOf(task)
    const least = Math.min(days.length - 1, Math.max(previous, seen.has(part) ? seen.get(part) + 1 : 0))
    const index = plan.place(plan.at(i / open.length), least, 0, true)
    seen.set(part, index)
    previous = Math.max(previous, Math.min(index, plan.at(i / open.length)))
    return { ...task, date: days[index] }
  })
}

// Alle examens samen: het dichtste examen kiest eerst, de rest vult aan.
function replanAll(tasks, exams, { today, events, now, prefs, only }) {
  let all = tasks
  events = events.filter(e => !isStudyBlock(e, tasks))
  const moved = []
  const coming = exams.filter(e => e.date > today && (!only || only.includes(e.id))).sort((a, b) => a.date.localeCompare(b.date))
  const waiting = new Set(coming.map(e => e.id))
  for (const exam of coming) {
    waiting.delete(exam.id)
    const own = all.filter(t => t.exam === exam.id && !t.done)
    const minutes = own.find(t => t.minutes)?.minutes || prefs.focusMinutes
    const others = all.filter(t => !waiting.has(t.exam))
    const next = replan(own, {
      today,
      examDay: exam.date,
      weekdays: exam.weekdays,
      room: roomOn({ events, tasks: others, exams, exam: exam.id, now, minutes, dayStart: prefs.dayStart, dayEnd: prefs.dayEnd })
    })
    all = all.map(t => next.find(n => n.id === t.id) || t)
    moved.push(...next.filter(n => n.date !== own.find(t => t.id === n.id).date))
  }
  return moved
}

// Wat er van je studieplannen bleef liggen, en wat overbleef van examens die voorbij zijn.
function studyLate(tasks, exams, today) {
  const dates = new Map(exams.map(e => [e.id, e.date]))
  const open = tasks.filter(t => !t.done && dates.has(t.exam))
  return {
    late: open.filter(t => t.date && t.date < today && dates.get(t.exam) > today),
    over: open.filter(t => dates.get(t.exam) < today)
  }
}

// Een onderdeel dat moeilijk ging, komt na twee dagen nog eens terug, altijd voor het examen.
function extraReview(task, exam, today) {
  const date = addDays(today, 2) < exam.date ? addDays(today, 2) : addDays(today, 1)
  if (date >= exam.date) return null
  const { subject, minutes } = task
  return { title: tr('{0}: extra herhalen', partOf(task) === task.id ? task.title : partOf(task)), date, subject, minutes, exam: exam.id, note: HINTS.review }
}

const HINTS = {
  learn: tr('Lees, maak een korte samenvatting en sluit af met drie vragen aan jezelf.'),
  review: tr('Zonder boek: schrijf op wat je nog weet en kijk daarna pas na wat er ontbrak.'),
  test: tr('Doe alsof het echt is: een lege tafel, een klok en geen notities.')
}

// Een examen als afspraak, zodat het overal in je agenda staat. Zonder uur is het de hele dag.
const EXAM_HOURS = 2
function examEvents(exams, subjects) {
  return exams.map(exam => {
    const start = exam.start || ''
    const hour = Number(start.slice(0, 2)) + EXAM_HOURS
    const end = start && (exam.end || (hour > 23 ? '23:59' : `${String(hour).padStart(2, '0')}${start.slice(2)}`))
    return {
      id: `exam:${exam.id}`,
      exam: exam.id,
      title: exam.title,
      date: exam.date,
      start,
      end,
      location: exam.location || '',
      note: '',
      color: subjects.find(s => s.id === exam.subject)?.color ?? 0
    }
  })
}

// Het examen van vandaag dat nog moet komen, of dat van morgen.
function examNear(exams, now) {
  const today = dayKey(now)
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const on = day => exams.filter(e => e.date === day).sort((a, b) => (a.start || '').localeCompare(b.start || ''))
  return {
    today: on(today).find(e => !e.start || (e.end || e.start) > clock) || null,
    tomorrow: on(addDays(today, 1))[0] || null
  }
}

module.exports = { makePlan, replan, replanAll, roomOn, studyLate, extraReview, examEvents, examNear, HINTS, HARD_DAY }
