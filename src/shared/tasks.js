// Taken van een dag. Wat bleef liggen, schuift vanzelf mee naar vandaag.
const order = (a, b) =>
  Number(Boolean(a.done)) - Number(Boolean(b.done)) ||
  Number(b.important) - Number(a.important) ||
  a.date.localeCompare(b.date) ||
  a.title.localeCompare(b.title)

const isLate = (task, today) => !task.done && task.date !== '' && task.date < today

function tasksOnDay(tasks, day, today) {
  return tasks
    .filter(t => (t.done ? t.done === day : t.date === day || (day === today && isLate(t, today))))
    .sort(order)
}

function groupTasks(tasks, today) {
  const open = tasks.filter(t => !t.done).sort(order)
  return {
    today: open.filter(t => t.date && t.date <= today),
    soon: open.filter(t => t.date > today).sort((a, b) => a.date.localeCompare(b.date)),
    someday: open.filter(t => !t.date),
    done: tasks.filter(t => t.done).sort((a, b) => b.done.localeCompare(a.done))
  }
}

module.exports = { isLate, tasksOnDay, groupTasks }
