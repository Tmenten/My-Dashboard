import { tr } from '../../shared/i18n'
import { useState } from 'react'
import { openLink } from '../api'
import { when } from '../format'
import Problems from './Problems.jsx'

// Laat berichten weg met een woord dat je bij Instellingen verbergt.
export function visibleNews(items, newsHide) {
  const hidden = newsHide.toLowerCase().split(',').map(word => word.trim()).filter(Boolean)
  return items.filter(item => !hidden.some(word => `${item.title} ${item.summary || ''}`.toLowerCase().includes(word)))
}

export default function News({ data, error, loading, reload, now, feeds = [], prefs, onSettings }) {
  const [source, setSource] = useState(null)
  const active = feeds.some(f => f.name === source) ? source : null
  const items = visibleNews(data?.items || [], prefs.newsHide).filter(item => !active || item.source === active)

  return (
    <section className="panel news" aria-labelledby="news-title">
      <h2 id="news-title">{tr('Nieuws')}</h2>
      {feeds.length > 1 && (
        <div className="segments" role="group" aria-label={tr('Kies een nieuwsbron')}>
          <button aria-pressed={!active} onClick={() => setSource(null)}>
            {tr('Alles')}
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
            <li key={item.link} className={index === 0 && item.image && prefs.newsImages ? 'lead' : undefined}>
              <a
                href={item.link}
                onClick={event => {
                  event.preventDefault()
                  openLink(item.link)
                }}
              >
                {prefs.newsImages && item.image && <img src={item.image} alt="" loading="lazy" onError={e => e.currentTarget.remove()} />}
                <div>
                  <small>
                    {item.source} <time>{when(item.date, now)}</time>
                  </small>
                  <h3>{item.title}</h3>
                  {prefs.newsSummaries && item.summary && <p>{item.summary}</p>}
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : loading ? (
        <p className="quiet">{tr('Nieuws laden')}</p>
      ) : feeds.length === 0 ? (
        <div className="empty">
          <p>{tr('Voeg een nieuwssite toe om hier koppen te zien.')}</p>
          <button className="filled" onClick={onSettings}>{tr('Nieuwssite toevoegen')}</button>
        </div>
      ) : (
        !error && !data?.errors.length && <p className="quiet">{tr('Geen nieuws van deze bron.')}</p>
      )}
    </section>
  )
}
