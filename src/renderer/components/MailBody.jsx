import { tr } from '../../shared/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { openLink } from '../api'
import { prepareMail } from '../mail-html'

const MAX_HEIGHT = 40000

// Een opgemaakte mail in een eigen, afgeschermd frame. Is hij breder dan het scherm, dan wordt hij
// verkleind tot hij past, zoals in de mailapp van iOS.
function MailFrame({ page }) {
  const box = useRef(null)
  const frame = useRef(null)
  const [size, setSize] = useState({ width: null, height: 120, scale: 1 })

  useEffect(() => {
    let width = null
    const measure = () => {
      const doc = frame.current?.contentDocument
      const space = box.current?.clientWidth
      if (!doc?.body || !space) return
      width = Math.max(width ?? space, space)
      frame.current.style.width = `${width}px`
      const needed = doc.documentElement.scrollWidth
      if (needed > width + 1) {
        width = Math.min(needed, 2000)
        frame.current.style.width = `${width}px`
      }
      const height = Math.min(MAX_HEIGHT, Math.ceil(doc.documentElement.getBoundingClientRect().height))
      const next = { width, height, scale: space / width }
      setSize(old => (old.width === width && old.height === height && old.scale === next.scale ? old : next))
    }
    const restart = () => {
      width = null
      measure()
    }
    // Foto's komen later binnen en maken de mail langer, dus blijf even meten.
    let turns = 0
    const timer = setInterval(() => {
      measure()
      if (++turns > 40) clearInterval(timer)
    }, 250)
    const element = frame.current
    element.addEventListener('load', measure)
    window.addEventListener('resize', restart)
    return () => {
      clearInterval(timer)
      element.removeEventListener('load', measure)
      window.removeEventListener('resize', restart)
    }
  }, [page])

  return (
    <div className="mail-frame" ref={box} style={{ height: size.height * size.scale }}>
      {/* allow-same-origin is er om de hoogte te meten. Zonder allow-scripts kan de mail er niets mee. */}
      <iframe
        ref={frame}
        title={tr('Inhoud van de e-mail')}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        srcDoc={page}
        style={{ width: size.width ?? '100%', height: size.height, transform: `scale(${size.scale})` }}
      />
    </div>
  )
}

// Gewone tekst: adressen worden links, en eindeloze volgadressen worden ingekort tot de site.
function MailText({ text }) {
  const parts = text.split(/(https?:\/\/[^\s<>"'\])]+)/g)
  return (
    <div className="message-text">
      {parts.map((part, i) => {
        if (i % 2 === 0) return part
        const url = part.replace(/[.,;:!?]+$/, '')
        let label = url
        if (url.length > 60) {
          try {
            label = `${new URL(url).hostname.replace(/^www\./, '')}/...`
          } catch {
            label = `${url.slice(0, 57)}...`
          }
        }
        return (
          <span key={i}>
            <a
              href={url}
              title={url}
              onClick={event => {
                event.preventDefault()
                openLink(url)
              }}
            >
              {label}
            </a>
            {part.slice(url.length)}
          </span>
        )
      })}
    </div>
  )
}

export default function MailBody({ html, text, images }) {
  const [show, setShow] = useState(images)
  const mail = useMemo(() => html && prepareMail(html, { images: show }), [html, show])
  if (!mail) return <MailText text={text || tr('Deze e-mail bevat geen leesbare tekst.')} />
  return (
    <>
      {mail.remote && !show && (
        <p className="hint">
          {tr('Afbeeldingen zijn verborgen.')}{' '}
          <button className="inline" onClick={() => setShow(true)}>
            {tr('Afbeeldingen tonen')}
          </button>
        </p>
      )}
      <MailFrame key={String(show)} page={mail.page} />
    </>
  )
}
