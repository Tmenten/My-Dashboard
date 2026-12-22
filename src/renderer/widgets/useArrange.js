import { scroller } from '../scroller'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const HOLD = 450 // zo lang drukken opent de bewerkstand
const HOLD_EDIT = 160 // daarna is kort vasthouden genoeg; sneller bewegen is scrollen
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')

// Widgets verslepen met vinger of muis. Vasthouden start het bewerken, zoals op een iPhone.
export function useArrange({ items, editing, onEdit, onOrder }) {
  const grid = useRef(null)
  const [order, setOrder] = useState(null) // alleen tijdens het slepen
  const shown = order ? order.map(id => items.find(w => w.id === id)).filter(Boolean) : items
  const live = useRef({})
  Object.assign(live.current, { shown, editing, onEdit, onOrder })
  const drag = useRef(null)
  const places = useRef(new Map())
  const suppress = useRef(false)

  const follow = () => {
    const d = drag.current
    if (!d?.active) return
    const box = grid.current.getBoundingClientRect()
    d.element.style.translate = `${d.x - d.grabX - box.left - d.element.offsetLeft}px ${d.y - d.grabY - box.top - d.element.offsetTop}px`
  }

  // De andere widgets schuiven soepel naar hun nieuwe plek.
  useLayoutEffect(() => {
    const next = new Map()
    for (const element of grid.current.querySelectorAll('[data-widget]')) {
      const id = element.dataset.widget
      const place = [element.offsetLeft, element.offsetTop]
      const old = places.current.get(id)
      next.set(id, place)
      if (old && id !== drag.current?.id && (old[0] !== place[0] || old[1] !== place[1]) && (editing || drag.current) && !calm.matches) {
        element.animate([{ translate: `${old[0] - place[0]}px ${old[1] - place[1]}px` }, { translate: '0px 0px' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' })
      }
    }
    places.current = next
    follow()
  })

  useEffect(() => {
    const node = grid.current
    const begin = () => {
      const d = drag.current
      if (!d) return
      const box = d.element.getBoundingClientRect()
      Object.assign(d, { active: true, grabX: d.x - box.left, grabY: d.y - box.top, turned: 0 })
      d.element.classList.add('dragging')
      suppress.current = true
      setOrder(live.current.shown.map(w => w.id))
      if (!live.current.editing) {
        navigator.vibrate?.(10)
        live.current.onEdit()
      }
      d.scroll = setInterval(() => {
        const box = node.closest('main')
        const wide = box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== 'visible'
        const speed = d.y < 90 ? -9 : d.y > innerHeight - 110 ? 9 : 0
        if (!speed) return
        ;(wide ? box : scroller()).scrollBy(0, speed)
        follow()
      }, 16)
    }
    const down = event => {
      const element = event.target.closest('[data-widget]')
      if (!element || event.button || !event.isPrimary || drag.current || event.target.closest('input, .remove')) return
      suppress.current = false
      const d = { id: element.dataset.widget, element, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, mouse: event.pointerType === 'mouse' }
      drag.current = d
      d.timer = setTimeout(begin, live.current.editing ? HOLD_EDIT : HOLD)
    }
    const move = event => {
      const d = drag.current
      if (!d) return
      d.x = event.clientX
      d.y = event.clientY
      if (!d.active) {
        if (Math.hypot(d.x - d.startX, d.y - d.startY) < 8) return
        clearTimeout(d.timer)
        if (d.mouse && live.current.editing) begin()
        else drag.current = null
        return
      }
      follow()
      const now = performance.now()
      const target = document.elementsFromPoint(d.x, d.y).map(e => e.closest?.('[data-widget]')).find(e => e && e !== d.element)
      if (!target || now - d.turned < 280) return
      const box = target.getBoundingClientRect()
      const inside = (v, from, size) => v > from + size * 0.15 && v < from + size * 0.85
      if (!inside(d.x, box.left, box.width) || !inside(d.y, box.top, box.height)) return
      d.turned = now
      setOrder(current => {
        const next = current.filter(id => id !== d.id)
        next.splice(current.indexOf(target.dataset.widget), 0, d.id)
        return next
      })
    }
    const up = event => {
      const d = drag.current
      if (!d) return
      clearTimeout(d.timer)
      clearInterval(d.scroll)
      drag.current = null
      if (!d.active) return
      d.element.classList.remove('dragging')
      d.element.style.translate = ''
      if (event.type !== 'pointercancel') live.current.onOrder(live.current.shown)
      setOrder(null)
    }
    // Zonder dit zou de pagina meescrollen met de vinger.
    const hold = event => drag.current?.active && event.cancelable && event.preventDefault()
    const menu = event => (drag.current || live.current.editing) && event.preventDefault()
    node.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    node.addEventListener('touchmove', hold, { passive: false })
    node.addEventListener('contextmenu', menu)
    return () => {
      clearTimeout(drag.current?.timer)
      clearInterval(drag.current?.scroll)
      drag.current = null
      node.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      node.removeEventListener('touchmove', hold)
      node.removeEventListener('contextmenu', menu)
    }
  }, [])

  // Een klik na het slepen hoort bij het slepen.
  const wasDragged = () => {
    const was = suppress.current
    suppress.current = false
    return was
  }
  return { grid, shown, wasDragged }
}
