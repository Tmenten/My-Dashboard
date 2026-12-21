import { useState } from 'react'
import { openLink } from '../api'
import { when } from '../format'
import Problems from './Problems.jsx'

export default function News({ data, error, loading, reload, now, feeds = [], onSettings }) {
  const [source, setSource] = useState(null)
  const active = feeds.some(f => f.name === source) ? source : null
  const items = (data?.items || []).filter(item => !active || item.source === active)

  return (
    <section className="panel news" aria-labelledby="news-title">
      <h2 id="news-title">Nieuws</h2>
      {feeds.length > 1 && (
        <div className="segments" role="group" aria-label="Kies een nieuwsbron">
          <button aria-pressed={!active} onClick={() => setSource(null)}>
            Alles
          </button>
          {feeds.map(feed => (
            <button key={feed.id} aria-pressed={active === feed.name} onClick={() => setSource(feed.name)}>
              {feed.name}
            </button>
          ))}
        </div>
      )}
      <Problems error={error} errors={data?.errors} onRetry={reload} />

      {items.length > 0 ? (
        <ul className="stories">
          {items.map((item, index) => (
            <li key={item.link} className={index === 0 && item.image ? 'lead' : undefined}>
              <a
                href={item.link}
                onClick={event => {
                  event.preventDefault()
                  openLink(item.link)
                }}
              >
                {item.image && <img src={item.image} alt="" loading="lazy" onError={e => e.currentTarget.remove()} />}
                <div>
                  <small>
                    {item.source} <time>{when(item.date, now)}</time>
                  </small>
                  <h3>{item.title}</h3>
                  {item.summary && <p>{item.summary}</p>}
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : loading ? (
        <p className="quiet">Nieuws laden</p>
      ) : feeds.length === 0 ? (
        <div className="empty">
          <p>Voeg een nieuwssite toe om hier koppen te zien.</p>
          <button className="filled" onClick={onSettings}>Nieuwssite toevoegen</button>
        </div>
      ) : (
        !error && !data?.errors.length && <p className="quiet">Geen nieuws van deze bron.</p>
      )}
    </section>
  )
}
