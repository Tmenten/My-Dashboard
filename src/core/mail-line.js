// De verbinding met je mailserver. Aanmelden kost de meeste tijd, dus we doen het één keer en houden de lijn even open.
const { ImapFlow } = require('imapflow')

const KEEP = 10 * 60 * 1000 // zo lang na de laatste vraag blijft de lijn open
const FRESH = 15 * 1000 // zo kort geleden gebruikt: dan leeft ze zeker nog
const ANSWER = 4000 // zo lang mag een oude lijn over een teken van leven doen

const keyOf = ({ host, port, user, password }) => JSON.stringify([host, port, user, password])

async function connect(account) {
  const client = new ImapFlow({
    host: account.host,
    port: account.port,
    secure: account.secure !== false,
    auth: { user: account.user, pass: account.password },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
  })
  client.on('error', () => {}) // de fout komt ook uit de lopende opdracht
  try {
    await client.connect()
    return client
  } catch (error) {
    client.close()
    throw error
  }
}

const hangUp = client => client.logout().catch(() => client.close())

let line = null // { key, client: belofte, used, timer }

function drop(old = line) {
  if (!old) return
  if (line === old) line = null
  clearTimeout(old.timer)
  old.client.then(hangUp, () => {})
}

function alive(client) {
  let timer
  const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error('geen antwoord')), ANSWER)))
  return Promise.race([client.noop(), late]).then(() => client.usable, () => false).finally(() => clearTimeout(timer))
}

// Geeft de open lijn, of legt een nieuwe. `reused` zegt of ze er al lag.
async function getLine(account) {
  const key = keyOf(account)
  if (line?.key !== key) drop()
  const known = line
  if (known) {
    const client = await known.client.catch(() => null)
    // Een lijn die al even stil ligt, kan intussen dood zijn zonder dat we het merkten.
    const good = client?.usable && (Date.now() - known.used < FRESH || (await (known.check ||= alive(client).finally(() => (known.check = null)))))
    if (good) return { client, reused: true }
    if (client) client.close()
    if (line === known) line = null
    clearTimeout(known.timer)
    if (line) return getLine(account) // iemand anders legde intussen al een nieuwe
  }
  const next = { key, client: connect(account), used: Date.now() }
  line = next
  try {
    return { client: await next.client, reused: false }
  } catch (error) {
    if (line === next) line = null
    throw error
  }
}

// Net gebruikt: de lijn mag weer even open blijven.
function touch() {
  const current = line
  if (!current) return
  current.used = Date.now()
  clearTimeout(current.timer)
  current.timer = setTimeout(() => drop(current), KEEP)
  current.timer.unref()
}

// Doet `work` op de open lijn. Lezen mag opnieuw als de lijn net wegviel; iets veranderen niet, want dat kan al gebeurd zijn.
async function onLine(account, work, { again = false } = {}) {
  const { client, reused } = await getLine(account)
  // Valt de lijn weg tijdens het lezen, dan kan het antwoord leeg zijn in plaats van fout: ook dat telt niet.
  const whole = async (on, first) => {
    const result = await work(on, first)
    if (again && !on.usable) throw new Error('de verbinding viel weg')
    return result
  }
  try {
    return await whole(client, reused)
  } catch (error) {
    if (!again || client.usable) throw error
    const next = await getLine(account)
    return await whole(next.client, next.reused)
  } finally {
    touch()
  }
}

// Een eigen lijn, voor wat lang kan duren: zo wacht de rest niet op een grote bijlage.
async function onOwnLine(account, work) {
  const client = await connect(account)
  try {
    return await work(client, false)
  } finally {
    hangUp(client)
  }
}

module.exports = { hangUpAll: () => drop(), onLine, onOwnLine }
