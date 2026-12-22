import { tr } from '../../shared/i18n'
import Dialog from './Dialog.jsx'

const command = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

// Wat je met het toetsenbord kunt. De toetsen zelf staan in App.jsx.
export default function Shortcuts({ sections, onClose }) {
  const keys = [
    [tr('Nieuwe taak'), 'N'],
    [tr('Nieuwe afspraak'), 'A'],
    [tr('Naar focus, of terug naar je sessie'), 'F'],
    [tr('Je dag plannen of afsluiten'), 'P'],
    [tr('Zoeken'), '/', `${command} K`],
    [tr('Laatste actie ongedaan maken'), `${command} Z`],
    ...[tr('Home'), ...sections].map((name, i) => [name, String(i + 1)])
  ]
  const focus = [
    [tr('Pauzeren of verdergaan'), tr('Spatie')],
    [tr('Focusscherm verkleinen'), 'Esc'],
    [tr('Bij een test: nog niet, of wist ik'), '1', '2']
  ]
  const list = rows => (
    <dl className="group shortcuts">
      {rows.map(([name, ...all]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            {all.map(key => (
              <kbd key={key}>{key}</kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
  return (
    <Dialog title={tr('Sneltoetsen')} onClose={onClose}>
      {list(keys)}
      <h3>{tr('Tijdens een sessie')}</h3>
      {list(focus)}
    </Dialog>
  )
}
