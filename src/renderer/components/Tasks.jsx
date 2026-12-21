import { tr } from '../../shared/i18n'
import { isEvening } from '../../shared/dayplan'
import { groupTasks } from '../../shared/tasks'
import Problems from './Problems.jsx'
import QuickAdd from './QuickAdd.jsx'
import TaskRow from './TaskRow.jsx'

export default function Tasks({ data, error, loading, reload, now, today, duration, actions, onAdd, onDetails, onPlan, full }) {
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
  const evening = isEvening(now)
  const open = groups.today.length + groups.soon.length + groups.someday.length

  return (
    <section className="panel todo" aria-labelledby="tasks-title">
      <header className="panel-head">
        <h2 id="tasks-title">{tr('Taken')}</h2>
        <button className="text" onClick={() => onPlan(evening ? 'close' : 'plan')}>
          {evening ? tr('Dag afsluiten') : tr('Plan je dag')}
        </button>
      </header>
      <QuickAdd
        label={tr('Taak toevoegen')}
        placeholder={tr('Bv. bellen vrijdag')}
        day=""
        today={today}
        now={now}
        duration={duration}
        onAdd={onAdd}
        onDetails={onDetails}
      />
      <Problems error={error} onRetry={reload} />
      {open === 0 && !error && (
        <p className="quiet">{loading && !data ? tr('Taken laden') : tr('Je hebt geen open taken.')}</p>
      )}
      <div className="task-lists">
        {list(tr('Vandaag'), groups.today)}
        {list(tr('Binnenkort'), groups.soon, { showDate: true, onPostpone: undefined })}
        {list(tr('Ooit'), groups.someday, { onPostpone: undefined })}
        {groups.done.length > 0 && (
          <details open={full || undefined}>
            <summary>{tr('Klaar ({0})', groups.done.length)}</summary>
            <ul className="tasks">
              {groups.done.slice(0, 100).map(task => (
                <TaskRow key={task.id} task={task} now={now} today={today} {...actions} />
              ))}
            </ul>
            <button className="text danger" onClick={() => actions.onDelete(groups.done)}>
              {tr('Klare taken wissen')}
            </button>
          </details>
        )}
      </div>
    </section>
  )
}
