const { tr } = require('./i18n')
const { nextDay } = require('./repeat')

// Taken van een dag. Wat bleef liggen, schuift vanzelf mee naar vandaag.
// Wat je bij het plannen voor die dag koos, staat vooraan.
const rankOn = (task, day) => (task.top === day ? task.rank : 9)
const orderOn = day => (a, b) =>
  Number(Boolean(a.done)) - Number(Boolean(b.done)) ||
  rankOn(a, day) - rankOn(b, day) ||
  Number(b.important) - Number(a.important) ||
  a.date.localeCompare(b.date) ||
  a.title.localeCompare(b.title)

const isLate = (task, today) => !task.done && task.date !== '' && task.date < today

function tasksOnDay(tasks, day, today) {
  return tasks
    .filter(t => (t.done ? t.done === day : t.date === day || (day === today && isLate(t, today))))
    .sort(orderOn(day))
}

function groupTasks(tasks, today) {
  const open = tasks.filter(t => !t.done).sort(orderOn(today))
  return {
    today: open.filter(t => t.date && t.date <= today),
    soon: open.filter(t => t.date > today).sort((a, b) => a.date.localeCompare(b.date) || orderOn(a.date)(a, b)),
    someday: open.filter(t => !t.date),
    done: tasks.filter(t => t.done).sort((a, b) => b.done.localeCompare(a.done))
  }
}

// De volgende keer van een taak die terugkomt. Het nummer ligt vast, zodat dezelfde keer nooit dubbel verschijnt.
function nextTask(task, doneOn) {
  if (!task.repeat || !task.date) return null
  // Deed je hem vroeger dan de vaste dag, dan is die keer ook gedaan.
  const date = nextDay(task.repeat, task.since || task.date, [doneOn, task.date, task.since || ''].sort().at(-1))
  if (!date) return null
  return {
    ...task,
    id: `${task.id.split('@')[0]}@${date}`,
    date,
    done: '',
    top: undefined,
    rank: undefined,
    ...(task.steps && { steps: task.steps.map(step => ({ ...step, done: false })) })
  }
}

// Wat er verandert als je een taak afvinkt of weer opent: { save, remove }.
function toggleTask(task, tasks, today) {
  const next = nextTask(task, task.done || today)
  const known = next && tasks.find(t => t.id === next.id)
  if (task.done) return { save: [{ ...task, done: '' }], remove: known && !known.done ? [known] : [] }
  return { save: [{ ...task, done: today }, ...(next && !known ? [next] : [])], remove: [] }
}

// Zet bij elke taak welke velden anders zijn dan in `from`. Een taak die daar niet in staat, is helemaal nieuw.
const FIELDS = ['title', 'note', 'date', 'done', 'important', 'steps', 'subject', 'exam', 'minutes', 'top', 'rank', 'repeat', 'since', 'parked']
const empty = value => !value || (Array.isArray(value) && value.length === 0)
const same = (a, b) => (empty(a) && empty(b)) || JSON.stringify(a) === JSON.stringify(b)
function withChanges(list, from) {
  return list.map(task => {
    const old = task.id && from.find(t => t.id === task.id)
    return old ? { ...task, changed: FIELDS.filter(key => !same(task[key], old[key])) } : task
  })
}

// Voegt alleen de gewijzigde velden samen met wat er al bewaard is.
function mergeChanges({ changed, ...task }, known) {
  if (!known || !Array.isArray(changed)) return task
  return { ...known, ...Object.fromEntries(FIELDS.filter(key => changed.includes(key)).map(key => [key, task[key]])) }
}

const stepsDone = task => (task.steps ? tr('{0} van {1}', task.steps.filter(s => s.done).length, task.steps.length) : '')

module.exports = { isLate, tasksOnDay, groupTasks, nextTask, toggleTask, stepsDone, withChanges, mergeChanges }
