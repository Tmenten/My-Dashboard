import { tr } from '../../shared/i18n'
import { useRef, useState } from 'react'
import { call } from '../api'
import { fileSize, give, received } from '../files'
import Icon from './Icon.jsx'

// Een lange naam wordt in het midden korter, zodat je het soort bestand blijft zien.
const TAIL = 9
export const FileName = ({ name }) => name.length <= 2 * TAIL ? name : (
  <span className="name" title={name}>
    <span aria-hidden="true">{name.slice(0, -TAIL)}</span>
    <span aria-hidden="true">{name.slice(-TAIL)}</span>
    <i className="visually-hidden">{name}</i>
  </span>
)

// De bijlagen van een mail. Een bijlage komt pas binnen als je erop tikt.
export default function Attachments({ uid, files }) {
  const got = useRef(new Map())
  const [state, setState] = useState({}) // per bijlage: 'busy', 'ready' of een fout
  if (files.length === 0) return null

  const open = async file => {
    const mark = value => setState(all => ({ ...all, [file.part]: value }))
    if (state[file.part] === 'busy') return
    try {
      if (!got.current.has(file.part)) {
        mark('busy')
        got.current.set(file.part, received(await call('attachment', { uid, part: file.part }), file))
      }
      mark(undefined)
      await give(got.current.get(file.part))
    } catch (error) {
      if (error.name === 'AbortError') return // je sloot het deelmenu
      // Duurde het ophalen lang, dan wil de telefoon een nieuwe tik voor het deelmenu opent.
      mark(error.name === 'NotAllowedError' ? 'ready' : { error: error.message })
    }
  }

  return (
    <ul className="group files" aria-label={tr('Bijlagen')}>
      {files.map(file => {
        const now = state[file.part]
        return (
          <li key={file.part}>
            <button className="link" aria-busy={now === 'busy' || undefined} onClick={() => open(file)}>
              <Icon name="clip" />
              <span className="grow">
                <FileName name={file.name} />
                {(now === 'ready' || now?.error) && <small role="status">{now.error || tr('Klaar. Tik nog eens om te openen.')}</small>}
              </span>
              <small>{now === 'busy' ? tr('Ophalen') : fileSize(file.size)}</small>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
