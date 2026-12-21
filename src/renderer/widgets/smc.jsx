import { locale, tr } from '../../shared/i18n'
import { useCallback, useEffect } from 'react'
import { call, openLink } from '../api'
import { count } from '../format'
import { useLoader } from '../useLoader'
import Loading from './Loading.jsx'

const money = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 })
const percent = new Intl.NumberFormat(locale(), { style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function useSmc(url, stamp) {
  const loader = useLoader(useCallback(() => (url ? call('smc', { url }) : null), [url]))
  const { reload } = loader
  useEffect(() => {
    if (stamp) reload()
  }, [stamp, reload])
  return loader
}

const Change = ({ value }) =>
  value === null ? null : <time className={value > 0 ? 'gain' : value < 0 ? 'loss' : undefined}>{percent.format(value / 100)}</time>

export function SmcWidget({ widget, stamp }) {
  const { data, error } = useSmc(widget.url, stamp)
  if (!data) return error ? <p>{error}</p> : <Loading />
  const small = widget.size === 's'
  const open = ticker => openLink(new URL(`/?tab=chart&sym=${encodeURIComponent(ticker)}`, widget.url).href)
  return (
    <>
      {data.totals.length + data.chances.length === 0 && <p>{tr('Nu geen kansen.')}</p>}
      <ul>
        {data.totals.map(t => (
          <li key={t.name}>
            <button onClick={() => openLink(widget.url)}>
              <span>
                <b>{t.value === null ? '-' : money.format(t.value)}</b>
                <small>{small ? t.name : `${t.name}, ${count(t.positions, 'open positie', 'open posities')}`}</small>
              </span>
              <Change value={t.change} />
            </button>
          </li>
        ))}
        {data.chances.map(c => (
          <li key={c.ticker}>
            <button onClick={() => open(c.ticker)}>
              <span>
                <b>{c.ticker}</b>
                <small>{c.short ? tr('Kans: shorten') : tr('Kans: kopen')}</small>
              </span>
              <Change value={c.change} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

// Uitleg bij het instellen: hoe je je eigen saldo erbij krijgt.
export function SmcHelp({ url }) {
  const { data } = useSmc(url)
  if (!data) return <p className="hint">{tr('Je ziet de kansen van de scanner, en je eigen totalen als dit dashboard aan je account is gekoppeld.')}</p>
  if (data.totals.length > 0) return <p className="hint">{tr('Dit dashboard is gekoppeld aan je account in SMC Terminal.')}</p>
  return (
    <p className="hint">
      {data.address
        ? tr('Je eigen saldo erbij? Open SMC Terminal en koppel bij Account, iPhone-widget het adres {0}.', data.address)
        : tr('Je eigen saldo erbij? Open SMC Terminal en koppel bij Account, iPhone-widget dit toestel.')}
    </p>
  )
}
