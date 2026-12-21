import { tr } from '../../shared/i18n'
import { isEvening } from '../../shared/dayplan'
import { groupTasks } from '../../shared/tasks'
import Empty from './Empty.jsx'
import Problems from './Problems.jsx'
import QuickAdd from './QuickAdd.jsx'
import TaskRow from './TaskRow.jsx'

export default function Tasks({ data, error, loading, reload, now, today, duration, actions, onAdd, onDetails, onPlan, full }) {
  const groups = groupTasks(data || [], today)
  const rows = (tasks, options) => (
    <ul className="tasks">
      {tasks.map(task => (
        <TaskRow key={task.id} task={task} now={now} today={today} {...actions} {...options} />
      ))}
    </ul>
  )
  const list = (title, tasks, options) =>
    tasks.length > 0 && (
      <section>
        <h3>
          {title} <span className="unread-count">{tasks.length}</span>
        </h3>
        {rows(tasks, options)}
      </section>
    )
  const evening = isEvening(now)
  const open = groups.today.length + groups.soon.length + groups.someday.length

  return (
    <section className="panel todo" aria-labelledby="tasks-title">
      <h2 id="tasks-title">{tr('Taken')}</h2>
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
      <div className="task-lists">
        {(data || loading) && (
          <section>
            <header className="panel-head">
              <h3>
                {tr('Vandaag')} {groups.today.length > 0 && <span className="unread-count">{groups.today.length}</span>}
              </h3>
              <button className="text" onClick={() => onPlan(evening ? 'close' : 'plan')}>
                {evening ? tr('Dag afsluiten') : tr('Plan je dag')}
              </button>
            </header>
            {groups.today.length > 0 ? (
              rows(groups.today)
            ) : !data ? (
              <p className="quiet">{tr('Taken laden')}</p>
            ) : open + groups.done.length === 0 ? (
              <Empty icon="tasks">{tr('Typ hierboven wat je wilt doen. Zet er een dag of uur bij en het staat op de juiste plek.')}</Empty>
            ) : (
              <p className="quiet">{open === 0 ? tr('Je hebt geen open taken.') : tr('Niets meer voor vandaag.')}</p>
            )}
          </section>
        )}
        {list(tr('Binnenkort'), groups.soon, { showDate: true, onPostpone: undefined })}
        {list(tr('Ooit'), groups.someday, { onPostpone: undefined })}
        {groups.done.length > 0 && (
          <details open={full || undefined}>
            <summary>{tr('Klaar ({0})', groups.done.length)}</summary>
            {rows(groups.done.slice(0, 100))}
            <button className="text danger" onClick={() => actions.onDelete(groups.done)}>
              {tr('Klare taken wissen')}
            </button>
          </details>
        )}
      </div>
    </section>
  )
}
