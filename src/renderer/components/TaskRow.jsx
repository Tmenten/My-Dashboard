import { REPEATS } from '../../shared/repeat'
import { isLate, stepsDone } from '../../shared/tasks'
import { shortDay } from '../format'
import { useSubject } from '../subjects.jsx'
import Icon from './Icon.jsx'

export default function TaskRow({ task, now, today, showDate, onToggle, onEdit, onPostpone, onFocus }) {
  const subject = useSubject(task.subject)
  const late = isLate(task, today)
  const details = [
    subject?.name,
    task.date && !task.done && (late || showDate) && `${late ? 'Van ' : ''}${shortDay(task.date, now)}`,
    !task.done && REPEATS[task.repeat],
    stepsDone(task),
    !task.exam && task.note.split('\n')[0]
  ].filter(Boolean)
  return (
    <li className={task.done ? 'task done' : 'task'} data-color={subject?.color}>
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
      {onFocus && !task.done && (
        <button className="play" aria-label={`Focus op ${task.title}`} title="Start focus" onClick={() => onFocus(task)}>
          <Icon name="play" />
        </button>
      )}
      {onPostpone && !task.done && (
        <button className="postpone" aria-label={`${task.title} naar morgen`} title="Naar morgen" onClick={() => onPostpone(task)}>
          <span>Morgen</span>
          <Icon name="later" />
        </button>
      )}
    </li>
  )
}
