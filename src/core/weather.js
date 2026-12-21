const { tr } = require('../shared/i18n')
const { UserError } = require('./errors')
const { fetchText } = require('./fetch-text')

// Open-Meteo is gratis voor eigen gebruik en vraagt geen account. Het krijgt alleen de plaats.
const KEEP = 15 * 60 * 1000
const cache = new Map()

async function ask(host, path, query, fetchImpl) {
  try {
    return JSON.parse(await fetchText(`https://${host}.open-meteo.com/v1/${path}?${new URLSearchParams(query)}`, fetchImpl))
  } catch (error) {
    if (error instanceof UserError) throw error
    throw new UserError(tr('Het weer is nu niet beschikbaar. Probeer het later opnieuw.'))
  }
}

async function findPlace(name, fetchImpl) {
  const query = String(name || '').trim().slice(0, 80)
  if (query.length < 2) throw new UserError(tr('Typ de naam van een plaats.'))
  const { results = [] } = await ask('geocoding-api', 'search', { name: query, count: 6, language: 'nl', format: 'json' }, fetchImpl)
  if (results.length === 0) throw new UserError(tr('Deze plaats is niet gevonden.'))
  return results.map(r => ({
    place: r.name,
    region: [...new Set([r.admin2 || r.admin1, r.country])].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude
  }))
}

async function getWeather({ lat, lon } = {}, fetchImpl) {
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new UserError(tr('Kies eerst een plaats.'))
  const key = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`
  const known = cache.get(key)
  if (known && Date.now() - known.at < KEEP) return known.data
  const { current, hourly, daily } = await ask(
    'api',
    'forecast',
    {
      latitude: Number(lat).toFixed(2),
      longitude: Number(lon).toFixed(2),
      current: 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m',
      hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'auto',
      timeformat: 'unixtime',
      forecast_days: 7,
      forecast_hours: 24
    },
    fetchImpl
  )
  if (!current || !hourly?.time || !daily?.time) throw new UserError(tr('Het weer is nu niet beschikbaar. Probeer het later opnieuw.'))
  const data = {
    temp: Math.round(current.temperature_2m),
    feels: Math.round(current.apparent_temperature),
    wind: Math.round(current.wind_speed_10m),
    code: current.weather_code,
    night: current.is_day === 0,
    hours: hourly.time.map((time, i) => ({
      time: time * 1000,
      temp: Math.round(hourly.temperature_2m[i]),
      code: hourly.weather_code[i],
      rain: hourly.precipitation_probability[i] ?? 0,
      night: hourly.is_day[i] === 0
    })),
    days: daily.time.map((time, i) => ({
      time: time * 1000,
      max: Math.round(daily.temperature_2m_max[i]),
      min: Math.round(daily.temperature_2m_min[i]),
      code: daily.weather_code[i],
      rain: daily.precipitation_probability_max[i] ?? 0
    }))
  }
  if (cache.size > 50) cache.clear()
  cache.set(key, { at: Date.now(), data })
  return data
}

module.exports = { findPlace, getWeather }
