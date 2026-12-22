import { useCallback, useEffect, useRef, useState } from 'react'
import { Offline } from './api'

// Laadt gegevens en houdt de vorige zichtbaar tijdens verversen of bij een storing.
// `first` geeft wat het toestel nog weet, zodat er bij het openen meteen iets staat.
export function useLoader(load, first) {
  const [state, setState] = useState(() => {
    const data = first?.()
    return { data, from: data === undefined ? undefined : load, error: null, loading: true }
  })
  const latest = useRef(0)

  const reload = useCallback(
    async options => {
      const turn = ++latest.current
      if (!options?.quiet) setState(s => ({ ...s, loading: true }))
      try {
        const data = await load(options)
        if (turn === latest.current) setState({ data, from: load, error: null, loading: false })
      } catch (error) {
        if (turn !== latest.current) return
        // Zonder verbinding staat er al één melding bovenaan. Alleen wat we helemaal niet hebben, meldt zich zelf.
        setState(s => ({ ...s, error: error instanceof Offline && s.from === load ? null : error.message, loading: false }))
      }
    },
    [load]
  )

  useEffect(() => {
    reload()
  }, [reload])

  // Past de getoonde gegevens meteen aan. Een antwoord dat nog onderweg was, telt dan niet meer.
  const mutate = useCallback(change => {
    latest.current++
    setState(s => ({ ...s, data: s.data && change(s.data), loading: false }))
  }, [])

  // Een ouder antwoord, om te tonen tot het verse er is.
  const offer = useCallback(data => setState(s => (s.data === undefined && s.loading ? { ...s, data, from: load } : s)), [load])

  return { ...state, reload, mutate, offer }
}
