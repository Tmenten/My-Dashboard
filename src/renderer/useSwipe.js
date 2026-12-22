import { useEffect, useRef } from 'react'

const START = 12 // vanaf hier is het vegen en geen tik
const ENOUGH = 84 // vanaf hier gebeurt het als je loslaat
const EDGE = 24 // de rand van het scherm is van de telefoon zelf: daar ga je terug mee

// Vegen over een rij op een telefoon: `right` en `left` zijn wat er gebeurt als je ver genoeg veegt.
// De rij krijgt --swipe (hoe ver) en data-swipe ('left', 'right', met 'on' erbij als het genoeg is).
export function useSwipe({ left, right }) {
  const ref = useRef(null)
  const actions = useRef({})
  actions.current = { left, right }

  useEffect(() => {
    const row = ref.current
    let from = null
    let moved = 0
    let swiped = false
    const show = x => {
      moved = x
      row.style.setProperty('--swipe', `${x}px`)
      row.style.setProperty('--swiped', `${Math.abs(x)}px`)
      if (x === 0) delete row.dataset.swipe
      else row.dataset.swipe = `${x > 0 ? 'right' : 'left'}${Math.abs(x) >= ENOUGH ? ' on' : ''}`
    }
    const down = event => {
      swiped = false
      if (event.pointerType !== 'touch' || !event.isPrimary || event.clientX < EDGE || event.clientX > window.innerWidth - EDGE) return
      from = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }
    const move = event => {
      if (from?.id !== event.pointerId) return
      const x = event.clientX - from.x
      if (!swiped) {
        if (Math.abs(event.clientY - from.y) > START) return void (from = null)
        if (Math.abs(x) < START || !actions.current[x > 0 ? 'right' : 'left']) return
        swiped = true
        row.setPointerCapture(event.pointerId)
        row.dataset.swiping = ''
      }
      const known = actions.current[x > 0 ? 'right' : 'left']
      show(known ? Math.sign(x) * Math.max(0, Math.abs(x) - START) : 0)
    }
    const up = event => {
      if (from?.id !== event.pointerId) return
      from = null
      delete row.dataset.swiping
      const run = event.type === 'pointerup' && Math.abs(moved) >= ENOUGH && actions.current[moved > 0 ? 'right' : 'left']
      show(0)
      if (run) run()
    }
    // Na het vegen komt er soms nog een tik: die telt niet.
    const click = event => {
      if (!swiped) return
      swiped = false
      event.preventDefault()
      event.stopPropagation()
    }
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up }
    for (const [name, run] of Object.entries(events)) row.addEventListener(name, run)
    row.addEventListener('click', click, true)
    return () => {
      for (const [name, run] of Object.entries(events)) row.removeEventListener(name, run)
      row.removeEventListener('click', click, true)
    }
  }, [])
  return ref
}
