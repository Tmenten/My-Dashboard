import { tr } from '../../shared/i18n'
import { useState } from 'react'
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
  return (
    <section className="widget" data-widget={widget.id} data-kind={widget.type} data-size={widget.size} aria-label={name}>
      <div className="widget-body" inert={editing}>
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
    <div className={editing ? 'home-page editing' : 'home-page'}>
      <div inert={editing}>{top}</div>
      {editing && (
        <div className="edit-bar">
          <button className="glass" onClick={() => setOpen({ add: true })}>
            <Icon name="plus" />
            {tr('Widget')}
          </button>
          <button className="glass tinted" onClick={() => setEditing(false)}>
            {tr('Klaar')}
          </button>
        </div>
      )}
      {editing && <p className="edit-hint">{tr('Sleep om te verplaatsen, tik om aan te passen.')}</p>}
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
        <button className="edit-home" onClick={() => setEditing(true)}>
          {items.length > 0 ? tr('Home aanpassen') : tr('Widgets toevoegen')}
        </button>
      )}

      {(open?.widget || open?.add) && (
        <WidgetDialog
          widget={open.widget}
          isNew={Boolean(open.add)}
          onClose={close}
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
