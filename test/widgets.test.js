const test = require('node:test')
const assert = require('node:assert/strict')
const { cleanHomes, webAddress } = require('../src/shared/widgets')
const { getSmc, tailscaleAddress } = require('../src/core/smc')
const { findPlace, getWeather } = require('../src/core/weather')

test('zonder eigen indeling krijgt elk scherm de beginindeling, zonder verborgen onderdelen', () => {
  const homes = cleanHomes(undefined, ['mail'])
  assert.deepEqual(homes.phone.map(w => w.type), ['agenda', 'tasks', 'study', 'weather', 'news'])
  assert.ok(homes.desk.every(w => w.type !== 'mail'))
  assert.ok(cleanHomes(undefined, ['focus']).phone.every(w => w.type !== 'study'))
})

test('een eigen indeling blijft staan, ook als hij leeg is, en foute widgets vallen weg', () => {
  const homes = cleanHomes({
    phone: [],
    desk: [
      { id: 'a', type: 'link', size: 'reus', url: 'voorbeeld.be', name: '' },
      { id: 'a', type: 'note', size: 's', text: 'dubbel' },
      { id: 'b', type: 'link', url: 'javascript:alert(1)' },
      { id: 'c', type: 'toString' },
      { id: 'd', type: 'weather', size: 'l', place: 'Nergens', lat: 200, lon: 3 },
      null
    ]
  })
  assert.deepEqual(homes.phone, [])
  assert.deepEqual(homes.desk, [
    { id: 'a', type: 'link', size: 's', name: 'voorbeeld.be', url: 'https://voorbeeld.be/' },
    { id: 'd', type: 'weather', size: 'l' }
  ])
  assert.deepEqual(cleanHomes(homes), homes)
})

test('alleen gewone webadressen mogen een link worden', () => {
  assert.equal(webAddress('http://server:8080/x'), 'http://server:8080/x')
  for (const bad of ['', 'file:///etc/passwd', 'data:text/html,x', 'javascript:alert(1)']) assert.equal(webAddress(bad), null)
})

const now = 1766300400
const forecast = {
  current: { temperature_2m: 6.6, apparent_temperature: 3.5, weather_code: 3, is_day: 0, wind_speed_10m: 16.2 },
  hourly: { time: [now], temperature_2m: [6.4], weather_code: [61], precipitation_probability: [null], is_day: [1] },
  daily: { time: [now], weather_code: [0], temperature_2m_max: [9.4], temperature_2m_min: [2.6], precipitation_probability_max: [30] }
}

test('het weer wordt afgerond, bewaard en krijgt alleen een ruwe plaats', async () => {
  const asked = []
  const web = async url => (asked.push(new URL(url)), new Response(JSON.stringify(forecast)))
  const place = { place: 'Gent', lat: 51.054321, lon: 3.717424 }
  const data = await getWeather(place, web)
  assert.deepEqual([data.temp, data.feels, data.wind, data.night], [7, 4, 16, true])
  assert.deepEqual(data.hours, [{ time: now * 1000, temp: 6, code: 61, rain: 0, night: false }])
  assert.deepEqual(data.days, [{ time: now * 1000, max: 9, min: 3, code: 0, rain: 30 }])
  await getWeather(place, web)
  assert.equal(asked.length, 1)
  assert.equal(asked[0].searchParams.get('latitude'), '51.05')
  assert.ok(!asked[0].href.includes('Gent'))
  await assert.rejects(getWeather({}, web), /Kies eerst een plaats/)
})

test('plaatsen zoeken geeft een duidelijke fout als er niets is', async () => {
  const web = body => async () => new Response(body)
  const [first] = await findPlace('Gent', web(JSON.stringify({ results: [{ name: 'Gent', admin2: 'Oost-Vlaanderen', country: 'België', latitude: 51, longitude: 3 }] })))
  assert.deepEqual(first, { place: 'Gent', region: 'Oost-Vlaanderen, België', lat: 51, lon: 3 })
  await assert.rejects(findPlace('Xyz', web('{}')), /niet gevonden/)
  await assert.rejects(findPlace('Xyz', web('<html>')), /niet beschikbaar/)
})

test('SMC Terminal: kansen voor iedereen, totalen alleen als ze er zijn', async () => {
  const asked = []
  const web = body => async url => (asked.push(url), new Response(JSON.stringify(body)))
  const chances = [{ ticker: 'NVDA', actie: 'KOPEN (limit)', change_pct: 1.5 }, { ticker: 'X', actie: 'SHORTEN (limit)' }]
  const open = await getSmc({ url: 'smc.voorbeeld.be/pagina' }, web({ online: true, kansen: chances }))
  assert.deepEqual(asked, ['https://smc.voorbeeld.be/api/widget'])
  assert.deepEqual(open.chances, [{ ticker: 'NVDA', short: false, change: 1.5 }, { ticker: 'X', short: true, change: null }])
  assert.deepEqual(open.totals, [])
  const own = await getSmc({ url: 'smc.voorbeeld.be' }, web({ online: true, eigen: { bot: { saldo: 10234.5, rendement_pct: 2.3, posities: 3 } } }))
  assert.deepEqual(own.totals, [{ name: 'Auto-trader', value: 10234.5, change: 2.3, positions: 3 }])
  await assert.rejects(getSmc({ url: 'smc.voorbeeld.be' }, web({ iets: 1 })), /geen SMC Terminal/)
  await assert.rejects(getSmc({ url: 'smc.voorbeeld.be' }, async () => new Response('<html>')), /geen SMC Terminal/)
  await assert.rejects(getSmc({}, web({})), /geldig webadres/)
})

test('het Tailscale-adres is het enige adres dat telt', () => {
  const ip = address => ({ family: 'IPv4', address })
  assert.equal(tailscaleAddress({ lo: [ip('127.0.0.1')], eth0: [ip('100.128.0.1'), ip('192.168.1.5')] }), null)
  assert.equal(tailscaleAddress({ eth0: [ip('10.0.0.2')], tailscale0: [ip('100.101.102.103')] }), '100.101.102.103')
})
