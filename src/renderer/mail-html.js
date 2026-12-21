// Maakt een opgemaakte e-mail klaar om te tonen. Mails komen van iedereen, dus er zijn drie sloten:
// hier gaat alles eruit wat iets kan uitvoeren of laden, het frame waarin de mail staat heeft een
// eigen strenge policy, en dat frame mag geen scripts draaien (sandbox in MailBody).
const REMOVE = 'script, noscript, iframe, frame, frameset, object, embed, applet, base, link, meta, title, video, audio, input, select, textarea'
const secure = url => url.replace(/^\s*http:\/\//i, 'https://')
const secureCss = css => css.replace(/(url\(\s*['"]?)http:\/\//gi, '$1https://')
const small = value => /^\s*[0-2](px)?\s*$/.test(value || '')

export function prepareMail(html, { images }) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll(REMOVE).forEach(element => element.remove())

  let remote = false
  for (const element of doc.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      if (/^on/i.test(name) || ['srcset', 'ping', 'srcdoc', 'action', 'formaction', 'autofocus'].includes(name)) {
        element.removeAttribute(name)
      } else if (name === 'src' || name === 'background') {
        element.setAttribute(name, secure(value))
        if (/^\s*https?:/i.test(value)) remote = true
      } else if (name === 'style') {
        element.setAttribute(name, secureCss(value))
        if (/url\(\s*['"]?https?:/i.test(value)) remote = true
      }
    }
  }
  doc.querySelectorAll('style').forEach(style => {
    if (/url\(\s*['"]?https?:/i.test(style.textContent)) remote = true
    style.textContent = secureCss(style.textContent)
  })

  // Onzichtbare plaatjes van één punt vertellen de afzender alleen dat je de mail opende.
  doc.querySelectorAll('img').forEach(img => {
    const size = side => img.getAttribute(side) ?? img.style[side]
    if (small(size('width')) && small(size('height'))) img.remove()
  })

  doc.querySelectorAll('[href]').forEach(link => {
    const href = link.getAttribute('href').trim()
    if (/^(https?|mailto|tel):/i.test(href)) {
      link.setAttribute('target', '_blank')
      link.setAttribute('rel', 'noopener noreferrer')
      if (!link.title) link.title = href.length > 120 ? `${href.slice(0, 120)}...` : href
    } else {
      link.removeAttribute('href')
    }
  })

  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${images ? ' https:' : ''}`
  doc.head.insertAdjacentHTML(
    'afterbegin',
    `<meta http-equiv="Content-Security-Policy" content="${policy}">
    <meta name="referrer" content="no-referrer">
    <style>
      :where(html) { font: 16px/1.45 -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif; color: #111; color-scheme: light; }
      :where(body) { margin: 14px; overflow-wrap: break-word; }
      html { overflow: hidden !important; height: auto !important; }
      body { height: auto !important; min-height: 0 !important; }
    </style>`
  )
  return { page: `<!doctype html>${doc.documentElement.outerHTML}`, remote }
}
