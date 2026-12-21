const { tr } = require('../shared/i18n')
const os = require('node:os')
const { UserError } = require('./errors')
const { fetchText } = require('./fetch-text')
const { webAddress } = require('../shared/widgets')

// SMC Terminal geeft op /api/widget een korte samenvatting, zonder wachtwoord. Je eigen totalen zitten er
// alleen bij als dit dashboard daar met zijn Tailscale-adres aan je account gekoppeld is.
const number = value => (Number.isFinite(value) ? value : null)
const PARTS = { handelen: 'Zelf handelen', bot: 'Auto-trader' }

function tailscaleAddress(interfaces = os.networkInterfaces()) {
  const isTailscale = ip => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  return Object.values(interfaces).flat().find(i => i.family === 'IPv4' && isTailscale(i.address))?.address || null
}

async function getSmc({ url } = {}, fetchImpl) {
  const address = webAddress(url)
  if (!address) throw new UserError(tr('Dit is geen geldig webadres.'))
  let data
  try {
    data = JSON.parse(await fetchText(new URL('/api/widget', address).href, fetchImpl))
  } catch (error) {
    if (error instanceof UserError) throw error
  }
  if (data?.online !== true) throw new UserError(tr('Op dit adres antwoordt geen SMC Terminal.'))
  return {
    address: tailscaleAddress(),
    chances: (Array.isArray(data.kansen) ? data.kansen : []).slice(0, 12).map(k => ({
      ticker: String(k?.ticker ?? '').slice(0, 20),
      short: /short/i.test(k?.actie),
      change: number(k?.change_pct)
    })),
    totals: Object.entries(PARTS).flatMap(([key, name]) => {
      const part = data.eigen?.[key]
      return part ? [{ name: tr(name), value: number(part.saldo), change: number(part.rendement_pct), positions: number(part.posities) ?? 0 }] : []
    })
  }
}

module.exports = { getSmc, tailscaleAddress }
