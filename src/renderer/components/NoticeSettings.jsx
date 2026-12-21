import { tr } from '../../shared/i18n'
import { useEffect, useState } from 'react'
import { duration } from '../../shared/focus'
import { CHOICES } from '../../shared/prefs'
import { call, isDesktop } from '../api'
import { blocked, thisDevice, turnOff, turnOn } from '../notify'
import { Failure, Select, Switch, useAction } from './fields.jsx'

const times = values => [...values].sort().map(value => [value, value || tr('Uit')])
const before = [...CHOICES.noticeEvents].sort((a, b) => a - b).map(n => [n, n ? tr('{0} vooraf', duration(n)) : tr('Uit')])

export default function NoticeSettings({ prefs, onPrefs }) {
  const [state, setState] = useState(null)
  const [sent, setSent] = useState(false)
  const { busy, error, run } = useAction()
  const reason = blocked()
  useEffect(() => {
    run(async () => setState(await call('notices')))
  }, [])

  const devices = state?.devices || []
  const own = devices.find(d => (isDesktop ? true : d.id === thisDevice()))
  const others = devices.filter(d => d !== own)
  const pick = (label, name, values) => <Select label={label} value={prefs[name]} values={values} onChange={value => onPrefs({ [name]: value })} />

  return (
    <>
      <div className="group">
        <Switch
          label={isDesktop ? tr('Meldingen op deze computer') : tr('Meldingen op dit toestel')}
          checked={Boolean(own)}
          disabled={busy || !state || (Boolean(reason) && !own)}
          onChange={on => {
            setSent(false)
            run(async () => setState(await (on ? turnOn(state.key) : turnOff(own.id))))
          }}
        />
        {own && (
          <button className="text" disabled={busy} onClick={() => run(async () => setSent(await call('testNotice', own.id)))}>
            {tr('Proefmelding sturen')}
          </button>
        )}
      </div>
      {reason && !own && <p className="hint">{reason}</p>}
      {isDesktop && <p className="hint">{tr('Je krijgt meldingen zolang de app open staat.')}</p>}
      {sent && !error && <p className="hint" role="status">{tr('Verstuurd. Zie je niets, kijk dan of je toestel op stil of Niet storen staat.')}</p>}
      <Failure error={error} />

      <div className="group">
        {pick(tr('Afspraken'), 'noticeEvents', before)}
        {pick(tr('Je dag plannen'), 'noticeMorning', times(CHOICES.noticeMorning))}
        {pick(tr('Je dag afsluiten'), 'noticeEvening', times(CHOICES.noticeEvening))}
        <Switch label={tr('Einde van een sessie of pauze')} checked={prefs.noticeFocus} onChange={noticeFocus => onPrefs({ noticeFocus })} />
        <Switch label={tr('Toon wat erin staat')} checked={prefs.noticeDetails} onChange={noticeDetails => onPrefs({ noticeDetails })} />
      </div>
      <p className="hint">{tr('Zet je de inhoud uit, dan staan er geen titels of namen op je vergrendelde scherm.')}</p>

      {others.length > 0 && (
        <section>
          <h3>{tr('Andere toestellen')}</h3>
          <div className="group">
            {others.map(device => (
              <div className="row" key={device.id}>
                {device.name}
                <button className="danger" disabled={busy} aria-label={tr('{0} verwijderen', device.name)} onClick={() => run(async () => setState(await turnOff(device.id)))}>
                  {tr('Verwijder')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
