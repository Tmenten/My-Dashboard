import { useEffect, useRef, useState } from 'react'
import { afterTick } from './focus-place'

const STAY = 650

// Een afgevinkte taak blijft even staan, zodat je ziet dat ze klaar is. Nog eens tikken maakt het ongedaan.
export function useTick(task, onToggle) {
  const [ticked, setTicked] = useState(false)
  const timer = useRef(null)
  const toggle = useRef()
  toggle.current = () => onToggle(task)
  useEffect(
    () => () => {
      if (!timer.current) return
      clearTimeout(timer.current) // je opende intussen een ander onderdeel: dan telt je vinkje meteen
      toggle.current()
    },
    []
  )
  const onClick = event => {
    if (task.done) return toggle.current()
    if (timer.current) {
      if (event.detail > 1) return undefined // een dubbele tik is één vinkje
      clearTimeout(timer.current)
      timer.current = null
      return setTicked(false)
    }
    const button = event.currentTarget
    setTicked(true)
    timer.current = setTimeout(() => {
      timer.current = null
      afterTick(button)
      setTicked(false)
      toggle.current()
    }, STAY)
    return undefined
  }
  return { checked: ticked || Boolean(task.done), ticked, onClick }
}
