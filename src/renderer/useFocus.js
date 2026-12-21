import { useCallback, useEffect, useRef, useState } from 'react'
import { endsAt, isRunning, settle } from '../shared/focus'
import { call, recall } from './api'
import { chime } from './sound'
import { useLoader } from './useLoader'

// Het verschil met de klok van de server, zodat elk toestel op dezelfde seconde telt.
const synced = state => ({ ...state, offset: state.now - Date.now() })

// De tijd van de server, elke seconde ververst zolang er iets loopt.
export function useClock({ timer, offset }) {
  const [, tick] = useState(0)
  const running = isRunning(timer)
  useEffect(() => {
    if (!running) return undefined
    const interval = setInterval(() => tick(n => n + 1), 500)
    return () => clearInterval(interval)
  }, [running])
  return Date.now() + offset
}

// De focustimer. `onLogged` meldt dat er een sessie bijkwam.
export function useFocus({ sound, onLogged }) {
  const loader = useLoader(
    useCallback(async () => synced(await call('focus')), []),
    () => {
      const known = recall('focus')
      return known && { ...known, offset: 0 }
    }
  )
  const { data, mutate, reload } = loader
  const [, wake] = useState(0)
  const offset = data?.offset || 0
  // Ook zonder verbinding loopt de timer af: het toestel rekent zelf mee.
  const { timer, log } = settle(data?.timer || null, Date.now() + offset)
  const today = (data?.today || 0) + (log?.minutes || 0)

  const options = useRef({})
  options.current = { sound, onLogged }
  const end = timer && endsAt(timer)
  useEffect(() => {
    if (!end) return undefined
    const wait = end - (Date.now() + offset)
    const done = setTimeout(() => {
      wake(n => n + 1)
      if (options.current.sound) chime()
      setTimeout(async () => {
        await reload()
        options.current.onLogged()
      }, 1000)
    }, Math.max(0, wait) + 50)
    return () => clearTimeout(done)
  }, [end, offset, reload])

  const send = async (name, input) => {
    const state = synced(await call(name, input))
    if (data) mutate(() => state)
    else await reload()
    options.current.onLogged()
    return state
  }
  return {
    timer,
    offset,
    today,
    reload,
    start: input => send('startFocus', input),
    act: (action, minutes) => send('focusAction', { action, minutes })
  }
}
