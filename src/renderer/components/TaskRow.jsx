import { REPEATS } from '../../shared/repeat'
import { isLate, stepsDone } from '../../shared/tasks'
import { shortDay } from '../format'
import Icon from './Icon.jsx'

export default function TaskRow({ task, now, today, showDate, onToggle, onEdit, onPostpone }) {
  const late = isLate(task, today)
  const details = [
    task.date && !task.done && (late || showDate) && `${late ? 'Van ' : ''}${shortDay(task.date, now)}`,
    !task.done && REPEATS[task.repeat],
    stepsDone(task),
    task.note.split('\n')[0]
  ].filter(Boolean)
  return (
    <li className={task.done ? 'task done' : 'task'}>
      <button
        className="tick"
        role="checkbox"
        aria-checked={Boolean(task.done)}
        aria-label={`${task.title} klaar`}
        onClick={() => onToggle(task)}
      >
        <i>{task.done && <Icon name="check" />}</i>
      </button>
      <button className="task-text" title="Taak wijzigen" onClick={() => onEdit(task)}>
        <span>
          {task.important && <b className="important">Belangrijk </b>}
          {task.title}
        </span>
        {details.length > 0 && <small className={late ? 'late' : undefined}>{details.join(' · ')}</small>}
      </button>
      {onPostpone && !task.done && (
        <button className="postpone" aria-label={`${task.title} naar morgen`} title="Naar morgen" onClick={() => onPostpone(task)}>
          Morgen
          <Icon name="later" />
        </button>
      )}
    </li>
  )
}
