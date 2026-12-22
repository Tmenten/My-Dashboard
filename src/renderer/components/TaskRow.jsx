import { tr } from '../../shared/i18n'
import { REPEATS } from '../../shared/repeat'
import { isLate, stepsDone } from '../../shared/tasks'
import { shortDay } from '../format'
import { useSubject } from '../subjects.jsx'
import { useSwipe } from '../useSwipe'
import { useTick } from '../useTick'
import Icon from './Icon.jsx'
import SwipeHint from './SwipeHint.jsx'

export default function TaskRow({ task, now, today, showDate, onToggle, onEdit, onPostpone, onFocus }) {
  const subject = useSubject(task.subject)
  const { checked, ticked, onClick } = useTick(task, onToggle)
  const later = onPostpone && !task.done
  const swipe = useSwipe({ right: ticked ? undefined : () => onToggle(task), left: later && (() => onPostpone(task)) })
  const late = isLate(task, today)
  const rank = !task.done && task.top === today ? task.rank : 0
  const details = [
    subject?.name,
    task.date && !task.done && (late || showDate) && `${late ? tr('Van ') : ''}${shortDay(task.date, now)}`,
    !task.done && REPEATS[task.repeat],
    stepsDone(task),
    // Bij een studieblok staat eerst een vaste tip; toon alleen wat je er zelf bij schreef.
    task.exam ? task.note.split('\n').slice(1).at(-1) : task.note.split('\n')[0]
  ].filter(Boolean)
  return (
    <li ref={swipe} className={checked ? 'task done' : 'task'} data-ticked={ticked || undefined} data-color={subject?.color}>
      <button
        className="tick"
        role="checkbox"
        aria-checked={checked}
        aria-label={tr('{0} klaar', task.title)}
        onClick={onClick}
      >
        <i>{checked && <Icon name="check" />}</i>
      </button>
      <button className="task-text" title={tr('Taak wijzigen')} onClick={() => onEdit(task)}>
        <span>
          {rank > 0 && (
            <b className="rank" aria-label={tr('Keuze {0} van vandaag', rank)}>
              {rank}
            </b>
          )}
          {task.important && (
            <b className="important" role="img" aria-label={tr('Belangrijk')} title={tr('Belangrijk')}>
              !
            </b>
          )}
          {task.title}
        </span>
        {details.length > 0 && <small className={late ? 'late' : undefined}>{details.join(' · ')}</small>}
      </button>
      {onFocus && !task.done && (
        <button className="play" aria-label={tr('Focus op {0}', task.title)} title={tr('Start focus')} onClick={() => onFocus(task)}>
          <Icon name="play" />
        </button>
      )}
      {later && (
        <button className="postpone" aria-label={tr('{0} naar morgen', task.title)} title={tr('Naar morgen')} onClick={() => onPostpone(task)}>
          <span>{tr('Morgen')}</span>
          <Icon name="later" />
        </button>
      )}
      <SwipeHint right={task.done ? ['refresh', tr('Weer open')] : ['check', tr('Klaar')]} left={later && ['later', tr('Morgen')]} />
    </li>
  )
}
