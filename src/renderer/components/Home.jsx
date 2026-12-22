import { scroller } from '../scroller'
import { tr } from '../../shared/i18n'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { KINDS, heading } from '../widgets/content.jsx'
import { useArrange } from '../widgets/useArrange'
import { WeatherDetails } from '../widgets/weather.jsx'
import WidgetDialog from '../widgets/WidgetDialog.jsx'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'

function Widget({ widget, home, editing, onRemove }) {
  const { title, icon, section, Body } = KINDS[widget.type]
  const head = { title, onOpen: section && (() => home.onTab(section)), ...heading(widget, home) }
  const name = widget.type === 'link' ? widget.name : head.title
  const label = (
    <>
      <Icon name={icon} />
      <span className="widget-title">{head.title}</span>
      {head.info > 0 && <span>{head.info}</span>}
    </>
  )
  const body = useRef(null)
  // Regels die niet meer passen, staan buiten beeld en horen dan ook niet in de tabvolgorde.
  useLayoutEffect(() => {
    for (const list of body.current.querySelectorAll('ul')) {
      for (const row of list.children) row.inert = row.offsetLeft - list.offsetLeft >= list.clientWidth
    }
  })
  return (
    <section className="widget" data-widget={widget.id} data-kind={widget.type} data-size={widget.size} aria-label={name}>
      <div className="widget-body" ref={body} inert={editing}>
        {widget.type !== 'link' && (
          <header>
            <h2>{head.onOpen ? <button onClick={head.onOpen}>{label}</button> : <span className="static">{label}</span>}</h2>
            {head.onAdd && (
              <button className="round" aria-label={head.addLabel} title={head.addLabel} onClick={head.onAdd}>
                <Icon name="plus" />
              </button>
            )}
          </header>
        )}
        <Body widget={widget} home={home} stamp={home.stamp} />
      </div>
      {editing && (
        <>
          <button className="cover" aria-label={tr('{0} aanpassen', name)} onClick={() => home.onConfigure(widget)} />
          <button className="remove" aria-label={tr('{0} verwijderen', name)} onClick={() => onRemove(widget.id)}>
            <i />
          </button>
        </>
      )}
    </section>
  )
}

// Je eigen beginscherm: widgets toevoegen, verslepen, vergroten en verwijderen.
export default function Home({ items, top, onChange, onRemoved, ...given }) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(null) // { widget } aanpassen, { add } kiezen, { weather } bekijken
  const { grid, shown, wasDragged } = useArrange({ items, editing, onEdit: () => setEditing(true), onOrder: onChange })
  const close = () => setOpen(null)
  const page = useRef(null)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (editing === wasEditing.current) return undefined
    wasEditing.current = editing
    if (!editing) return page.current.querySelector('.edit-home')?.focus({ preventScroll: true })
    page.current.querySelector('.edit-bar .tinted').focus({ preventScroll: true })
    return undefined
  }, [editing])
  useEffect(() => {
    if (!editing) return undefined
    const onKey = event => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing])
  const home = { ...given, onConfigure: widget => setOpen({ widget }), onWeather: weather => setOpen({ weather }) }
  const remove = id => {
    close()
    onChange(items.filter(w => w.id !== id))
    onRemoved(items)
  }
  const move = (id, step) => {
    const from = items.findIndex(w => w.id === id)
    const to = Math.min(items.length - 1, Math.max(0, from + step))
    const next = [...items]
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }

  return (
    <div ref={page} className={editing ? 'home-page editing' : 'home-page'}>
      <div inert={editing}>{top}</div>
      {editing && (
        <div className="edit-bar glass">
          <button aria-label={tr('Widget toevoegen')} onClick={() => setOpen({ add: true })}>
            <Icon name="plus" />
            {tr('Widget')}
          </button>
          <p>{tr('Sleep om te verplaatsen, tik om aan te passen.')}</p>
          <button className="tinted" onClick={() => setEditing(false)}>
            {tr('Klaar')}
          </button>
        </div>
      )}
      <div
        className="widgets"
        ref={grid}
        onClickCapture={event => {
          if (!wasDragged()) return
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {shown.map(widget => (
          <Widget key={widget.id} widget={widget} home={home} editing={editing} onRemove={remove} />
        ))}
      </div>
      {!editing && (
        <button
          className="edit-home"
          onClick={() => {
            setEditing(true)
            for (const box of [scroller(), page.current.closest('main')]) box.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          {items.length > 0 ? tr('Home aanpassen') : tr('Widgets toevoegen')}
        </button>
      )}

      {(open?.widget || open?.add) && (
        <WidgetDialog
          widget={open.widget}
          isNew={Boolean(open.add)}
          onClose={close}
          place={[items.findIndex(w => w.id === open.widget?.id) + 1, items.length]}
          onMove={move}
          onRemove={remove}
          onSave={widget => {
            close()
            onChange(open.add ? [...items, widget] : items.map(w => (w.id === widget.id ? widget : w)))
          }}
        />
      )}
      {open?.weather && (
        <Dialog title={open.weather.place} onClose={close}>
          <WeatherDetails widget={open.weather} />
        </Dialog>
      )}
    </div>
  )
}
