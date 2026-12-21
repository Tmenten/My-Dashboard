import { useSyncExternalStore } from 'react'

// Telefoon en smalle vensters: één onderdeel tegelijk, met een tabbalk.
const query = window.matchMedia('(max-width: 999px)')
const subscribe = notify => {
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

export const useCompact = () => useSyncExternalStore(subscribe, () => query.matches)
