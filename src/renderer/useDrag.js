import { useRef, useState } from 'react'
import { addMinutes } from '../shared/quick'

const STEP = 15
const minutesOf = clock => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))

// Slepen in de grote kalender, met de muis. `onMove(event of taak, dag, uur)`; zonder uur blijft het uur zoals het was.
export function useDrag({ duration, onMove }) {
  const dragged = useRef(null)
  const [over, setOver] = useState(null) // waar het terechtkomt: { day, start, minutes }

  const grab = (kind, item) => {
    const { form } = item
    if (kind === 'event' && !form) return {}
    return {
      draggable: true,
      onDragStart: event => {
        const box = event.currentTarget.getBoundingClientRect()
        const timed = kind === 'event' && form.start
        const minutes = timed && form.end ? Math.max(STEP, minutesOf(form.end) - minutesOf(form.start)) : (kind === 'task' && item.minutes) || duration
        const inBlock = event.currentTarget.classList.contains('block')
        dragged.current = { kind, item, minutes, grip: inBlock ? (event.clientY - box.top) / box.height : 0 }
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', item.title)
      },
      onDragEnd: () => {
        dragged.current = null
        setOver(null)
      }
    }
  }

  // `hours` is [eerste, laatste] uur van een kolom; zonder is het vak een hele dag.
  const target = (day, hours) => {
    const at = event => {
      if (!hours) return { day }
      const box = event.currentTarget.getBoundingClientRect()
      const { minutes, grip } = dragged.current
      const wanted = (hours[0] + ((event.clientY - box.top) / box.height) * (hours[1] - hours[0])) * 60 - grip * minutes
      const start = Math.max(hours[0] * 60, Math.min(Math.round(wanted / STEP) * STEP, 24 * 60 - Math.max(minutes, STEP)))
      return { day, start: addMinutes('00:00', start), from: start / 60 - hours[0], length: Math.min(minutes / 60, hours[1] - start / 60) }
    }
    return {
      onDragOver: event => {
        if (!dragged.current) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const next = at(event)
        setOver(old => (old?.day === next.day && old.start === next.start && Boolean(old.length) === Boolean(hours) ? old : next))
      },
      onDragLeave: event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOver(null)
      },
      onDrop: event => {
        if (!dragged.current) return
        event.preventDefault()
        const { kind, item, minutes } = dragged.current
        const { start } = at(event)
        dragged.current = null
        setOver(null)
        onMove(kind, item, day, start, minutes)
      }
    }
  }
  return { grab, target, over }
}
