import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { TYPES, webAddress } from '../../shared/widgets'
import { call } from '../api'
import Dialog from '../components/Dialog.jsx'
import Icon from '../components/Icon.jsx'
import { KINDS } from './content.jsx'
import { SmcHelp } from './smc.jsx'

const SIZES = { s: tr('Klein'), m: tr('Breed'), l: tr('Groot') }

function PlacePicker({ widget, onPick }) {
  const [name, setName] = useState('')
  const [places, setPlaces] = useState([])
  const [status, setStatus] = useState(null)
  const search = async () => {
    setStatus({ text: tr('Zoeken') })
    try {
      setPlaces(await call('findPlace', name))
      setStatus(null)
    } catch (error) {
      setPlaces([])
      setStatus({ text: error.message, failed: true })
    }
  }
  return (
    <>
      <div className="group">
        <div className="row">
          <input
            aria-label={tr('Plaats')}
            placeholder={widget.place ? tr('Nu: {0}', widget.place) : tr('Zoek je gemeente')}
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              search()
            }}
          />
          <button type="button" className="text" onClick={search}>
            {tr('Zoeken')}
          </button>
        </div>
        {places.map(p => (
          <button type="button" className="link" key={`${p.lat},${p.lon}`} onClick={() => onPick({ place: p.place, lat: p.lat, lon: p.lon })}>
            <span className="grow">
              {p.place} <small>{p.region}</small>
            </span>
          </button>
        ))}
      </div>
      {status && <p className={status.failed ? 'problem' : 'hint'} role="status">{status.text}</p>}
      <p className="hint">{tr('De plaats gaat naar Open-Meteo om het weer op te halen. Verder niets.')}</p>
    </>
  )
}

// Nieuwe widget kiezen, of een bestaande aanpassen.
export default function WidgetDialog({ widget: start, isNew, onSave, place, onMove, onRemove, onClose }) {
  const [widget, setWidget] = useState(start)
  const [error, setError] = useState(null)
  const set = changes => setWidget({ ...widget, ...changes })

  if (!widget) {
    return (
      <Dialog title={tr('Widget toevoegen')} onClose={onClose}>
        <div className="group">
          {Object.entries(KINDS).map(([type, kind]) => (
            <button
              key={type}
              className="link gallery"
              onClick={() => {
                const next = { id: crypto.randomUUID?.() || String(Date.now()), type, size: TYPES[type][0] }
                if (['weather', 'smc', 'link', 'note'].includes(type) || TYPES[type].length > 1) setWidget(next)
                else onSave(next)
              }}
            >
              <Icon name={kind.icon} />
              <span className="grow">
                {kind.title}
                <small>{kind.about}</small>
              </span>
              <Icon name="plus" />
            </button>
          ))}
        </div>
      </Dialog>
    )
  }

  const { type } = widget
  return (
    <Dialog title={KINDS[type].title} onClose={onClose} onBack={isNew && !start ? () => setWidget(null) : undefined} form="widget-form">
      <form
        id="widget-form"
        onSubmit={event => {
          event.preventDefault()
          if ((type === 'link' || type === 'smc') && !webAddress(widget.url)) return setError(tr('Dit is geen geldig webadres.'))
          if (type === 'weather' && widget.lat === undefined) return setError(tr('Zoek eerst een plaats en tik erop.'))
          onSave(widget.url ? { ...widget, url: webAddress(widget.url) } : widget)
        }}
      >
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {type === 'link' && (
          <div className="group">
            <input aria-label={tr('Naam')} placeholder={tr('Naam')} value={widget.name || ''} maxLength={60} onChange={e => set({ name: e.target.value })} />
            <input
              aria-label={tr('Webadres')}
              placeholder={tr('Adres, bv. www.vrt.be')}
              value={widget.url || ''}
              onChange={e => set({ url: e.target.value })}
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
              required
            />
          </div>
        )}
        {type === 'smc' && (
          <>
            <div className="group">
              <input
                aria-label={tr('Webadres')}
                placeholder={tr('Adres van SMC Terminal')}
                value={widget.url || ''}
                onChange={e => set({ url: e.target.value })}
                autoCapitalize="none"
                autoCorrect="off"
                inputMode="url"
                required
              />
            </div>
            <SmcHelp url={start?.url} />
          </>
        )}
        {type === 'weather' &&
          (widget.lat === undefined ? (
            <PlacePicker widget={widget} onPick={set} />
          ) : (
            <div className="group">
              <div className="row">
                {widget.place}
                <button type="button" className="text" onClick={() => set({ lat: undefined, lon: undefined })}>
                  {tr('Andere plaats')}
                </button>
              </div>
            </div>
          ))}
        {type === 'note' && (
          <div className="group">
            <textarea aria-label={tr('Notitie')} placeholder={tr('Schrijf iets')} rows={6} maxLength={2000} value={widget.text || ''} onChange={e => set({ text: e.target.value })} />
          </div>
        )}
        {TYPES[type].length > 1 && (
          <div className="segments" role="group" aria-label={tr('Formaat')}>
            {Object.entries(SIZES)
              .filter(([size]) => TYPES[type].includes(size))
              .map(([size, name]) => (
                <button key={size} type="button" aria-pressed={widget.size === size} onClick={() => set({ size })}>
                  {name}
                </button>
              ))}
          </div>
        )}
        {!isNew && (
          <div className="group">
            <div className="row">
              <span className="grow">
                {tr('Verplaatsen')}
                <small role="status">{tr('Plek {0} van {1}', ...place)}</small>
              </span>
              <button type="button" className="move" aria-label={tr('Naar voren')} disabled={place[0] === 1} onClick={() => onMove(widget.id, -1)}>
                <Icon name="up" />
              </button>
              <button type="button" className="move" aria-label={tr('Naar achteren')} disabled={place[0] === place[1]} onClick={() => onMove(widget.id, 1)}>
                <Icon name="down" />
              </button>
            </div>
            <button type="button" className="danger" onClick={() => onRemove(widget.id)}>
              {tr('Widget verwijderen')}
            </button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
