import { groupTasks } from '../../shared/tasks'
import Problems from './Problems.jsx'
import QuickAdd from './QuickAdd.jsx'
import TaskRow from './TaskRow.jsx'

export default function Tasks({ data, error, loading, reload, now, today, duration, actions, onAdd, onDetails, full }) {
  const groups = groupTasks(data || [], today)
  const list = (title, tasks, options) =>
    tasks.length > 0 && (
      <section>
        <h3>
          {title} <span className="unread-count">{tasks.length}</span>
        </h3>
        <ul className="tasks">
          {tasks.map(task => (
            <TaskRow key={task.id} task={task} now={now} today={today} {...actions} {...options} />
          ))}
        </ul>
      </section>
    )
  const open = groups.today.length + groups.soon.length + groups.someday.length

  return (
    <section className="panel todo" aria-labelledby="tasks-title">
      <h2 id="tasks-title">
        Taken
      </h2>
      <QuickAdd
        label="Taak toevoegen"
        placeholder="Bv. bellen vrijdag"
        day=""
        today={today}
        now={now}
        duration={duration}
        onAdd={onAdd}
        onDetails={onDetails}
      />
      <Problems error={error} onRetry={reload} />
      {open === 0 && !error && (
        <p className="quiet">{loading && !data ? 'Taken laden' : 'Je hebt geen open taken.'}</p>
      )}
      <div className="task-lists">
        {list('Vandaag', groups.today)}
        {list('Binnenkort', groups.soon, { showDate: true, onPostpone: undefined })}
        {list('Ooit', groups.someday, { onPostpone: undefined })}
        {groups.done.length > 0 && (
          <details open={full || undefined}>
            <summary>Klaar ({groups.done.length})</summary>
            <ul className="tasks">
              {groups.done.slice(0, 100).map(task => (
                <TaskRow key={task.id} task={task} now={now} today={today} {...actions} />
              ))}
            </ul>
            <button className="text danger" onClick={() => actions.onDelete(groups.done)}>
              Klare taken wissen
            </button>
          </details>
        )}
      </div>
    </section>
  )
}
