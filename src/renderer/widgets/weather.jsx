import { tr } from '../../shared/i18n'
import { useCallback, useEffect } from 'react'
import { call, openLink } from '../api'
import { shortWeekday, time } from '../format'
import { useLoader } from '../useLoader'
import Empty from '../components/Empty.jsx'
import Icon from '../components/Icon.jsx'
import Loading from './Loading.jsx'

// WMO-weercodes naar een icoon en een woord.
const SKY = [
  [[0], 'sun', tr('Helder')],
  [[1, 2], 'partly', tr('Licht bewolkt')],
  [[3], 'cloud', tr('Bewolkt')],
  [[45, 48], 'fog', tr('Mist')],
  [[51, 53, 55, 56, 57], 'rain', tr('Motregen')],
  [[61, 63, 65, 66, 67], 'rain', tr('Regen')],
  [[80, 81, 82], 'rain', tr('Buien')],
  [[71, 73, 75, 77], 'snow', tr('Sneeuw')],
  [[85, 86], 'snow', tr('Sneeuwbuien')],
  [[95, 96, 99], 'storm', tr('Onweer')]
]
function sky(code, night) {
  const [, icon, label] = SKY.find(([codes]) => codes.includes(code)) || SKY[2]
  return { icon: night && icon === 'sun' ? 'moon' : icon, label }
}

export function useWeather({ lat, lon }, stamp) {
  const loader = useLoader(useCallback(() => (lat === undefined ? null : call('weather', { lat, lon })), [lat, lon]))
  const { reload } = loader
  useEffect(() => {
    if (stamp) reload()
  }, [stamp, reload])
  return loader
}

const Hours = ({ hours }) => (
  <ol className="weather-hours">
    {hours.map(h => (
      <li key={h.time}>
        <time>{tr('{0}u', time(h.time).slice(0, 2))}</time>
        <Icon name={sky(h.code, h.night).icon} />
        <b>{h.temp}°</b>
      </li>
    ))}
  </ol>
)
const Days = ({ days }) => (
  <ol className="weather-days">
    {days.map((d, i) => (
      <li key={d.time}>
        <b>{i === 0 ? tr('Vandaag') : shortWeekday(d.time)}</b>
        <Icon name={sky(d.code).icon} />
        <span>{d.rain}%</span>
        <span>{d.min}°</span>
        <b>{d.max}°</b>
      </li>
    ))}
  </ol>
)

export function WeatherWidget({ widget, home, stamp }) {
  const { data, error } = useWeather(widget, stamp)
  if (widget.lat === undefined) return (
      <Empty icon="partly" action={tr('Plaats kiezen')} onAction={() => home.onConfigure(widget)}>
        {tr('Het weer waar jij bent.')}
      </Empty>
    )
  if (!data) return error ? <p>{tr('Laden is niet gelukt.')}</p> : <Loading />
  const { icon, label } = sky(data.code, data.night)
  return (
    <>
      <div className="weather-now">
        <strong>{data.temp}°</strong>
        <Icon name={icon} />
        <span>
          {label}
          <small>
            {tr('{0}° tot {1}°', data.days[0].min, data.days[0].max)}
          </small>
        </span>
      </div>
      {widget.size !== 's' && <Hours hours={data.hours.slice(1, 7)} />}
      {widget.size === 'l' && <Days days={data.days.slice(0, 5)} />}
    </>
  )
}

export function WeatherDetails({ widget }) {
  const { data, error } = useWeather(widget)
  if (!data) return <p className="quiet">{error || tr('Weer laden')}</p>
  const { icon, label } = sky(data.code, data.night)
  return (
    <div className="weather-page">
      <div className="weather-now">
        <strong>{data.temp}°</strong>
        <Icon name={icon} />
        <span>
          {label}
          <small>
            {tr('Voelt als {0}°, wind {1} km/u', data.feels, data.wind)}
          </small>
        </span>
      </div>
      <div className="card">
        <Hours hours={data.hours} />
      </div>
      <div className="card">
        <Days days={data.days} />
      </div>
      <p className="hint">
        {tr('Weergegevens van')}{' '}
        <a
          href="https://open-meteo.com/"
          onClick={event => {
            event.preventDefault()
            openLink('https://open-meteo.com/')
          }}
        >
          Open-Meteo.com
        </a>
        {tr('. Het percentage is de kans op neerslag.')}
      </p>
    </div>
  )
}
