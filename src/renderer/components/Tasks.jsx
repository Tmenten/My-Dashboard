import { tr } from '../../shared/i18n'
import { isEvening } from '../../shared/dayplan'
import { groupTasks } from '../../shared/tasks'
import { count, shortDay } from '../format'
import Empty from './Empty.jsx'
import Icon from './Icon.jsx'
import Nudge from './Nudge.jsx'
import Problems from './Problems.jsx'
import QuickAdd from './QuickAdd.jsx'
import TaskRow from './TaskRow.jsx'

export default function Tasks({ data, error, loading, reload, now, today, duration, actions, onAdd, onDetails, onPlan, exams, onExam, onReplan, onClean }) {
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
  // Een studieplan is lang: van elk examen staat er één regel, met het eerstvolgende blok.
  const soon = groups.soon.filter(t => !exams.some(e => e.id === t.exam))
  const plans = exams.map(exam => ({ exam, blocks: [...groups.today, ...groups.soon].filter(t => t.exam === exam.id) })).filter(p => p.blocks.length > 0)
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
        <div>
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
              <Nudge tasks={data || []} exams={exams} today={today} onReplan={onReplan} onClean={onClean} />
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
        </div>
        <div>
          {list(tr('Binnenkort'), soon, { showDate: true, onPostpone: undefined })}
          {plans.length > 0 && (
            <section>
              <h3>{tr('Studieplannen')}</h3>
              <ul className="tasks plans">
                {plans.map(({ exam, blocks }) => (
                  <li key={exam.id} className="task">
                    <button className="task-text" onClick={() => onExam(exam)}>
                      <span>{exam.title}</span>
                      <small>{tr('nog {0}, volgende {1}: {2}', count(blocks.length, 'blok', 'blokken'), shortDay(blocks[0].date, now), blocks[0].title)}</small>
                    </button>
                    <Icon name="right" />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div>
          {list(tr('Ooit'), groups.someday, { onPostpone: undefined })}
          {groups.done.length > 0 && (
            <details>
              <summary>{tr('Klaar ({0})', groups.done.length)}</summary>
              {rows(groups.done.slice(0, 100))}
              <button className="text danger" onClick={() => actions.onDelete(groups.done)}>
                {tr('Klare taken wissen')}
              </button>
            </details>
          )}
        </div>
      </div>
    </section>
  )
}
