const { tr } = require('../shared/i18n')
const { UserError } = require('./errors')

const MAX_BYTES = 20 * 1024 * 1024

function parseUrl(input) {
  let text = String(input || '').trim().replace(/^(webcal|feed):\/\//i, 'https://')
  if (text && !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`
  let url
  try {
    url = new URL(text)
  } catch {
    throw new UserError(tr('Dit is geen geldig webadres. Kopieer het hele adres en plak het opnieuw.'))
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new UserError(tr('Gebruik een adres dat begint met https://'))
  }
  return url.href
}

async function fetchText(url, fetchImpl) {
  let response
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(15000),
      headers: { Accept: 'application/rss+xml, application/atom+xml, text/calendar, application/xml, text/html;q=0.8, */*;q=0.5' }
    })
    if (response.ok) {
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length > MAX_BYTES) throw new UserError(tr('Dit bestand is te groot om te openen.'))
      const type = response.headers.get('content-type') || ''
      const declared =
        /charset=["']?([\w-]+)/i.exec(type)?.[1] ||
        /<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(bytes.subarray(0, 200).toString('latin1'))?.[1]
      return decode(bytes, declared)
    }
  } catch (error) {
    if (error instanceof UserError) throw error
    throw new UserError(tr('Geen verbinding. Controleer je internet en probeer het opnieuw.'))
  }
  if ([401, 403, 404, 410].includes(response.status)) {
    throw new UserError(tr('Dit adres werkt niet of is niet toegankelijk (code {0}).', response.status))
  }
  throw new UserError(tr('De website geeft een fout (code {0}). Probeer het later opnieuw.', response.status))
}

function decode(bytes, charset = 'utf-8') {
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

module.exports = { fetchText, parseUrl }
