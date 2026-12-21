import { useCallback, useEffect, useRef, useState } from 'react'

// Laadt gegevens en houdt de vorige zichtbaar tijdens verversen of bij een storing.
export function useLoader(load) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true })
  const latest = useRef(0)

  const reload = useCallback(
    async options => {
      const turn = ++latest.current
      setState(s => ({ ...s, loading: true }))
      try {
        const data = await load(options)
        if (turn === latest.current) setState({ data, error: null, loading: false })
      } catch (error) {
        if (turn === latest.current) setState(s => ({ data: s.data, error: error.message, loading: false }))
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

  return { ...state, reload, mutate }
}
