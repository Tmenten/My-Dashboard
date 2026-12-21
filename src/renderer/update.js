// Het venster komt uit het geheugen van het toestel (sw.js). Staat er een nieuwe versie op de server,
// dan haalt de browser die op de achtergrond op, en laden we hem zodra dat niemand stoort.
const HOUR = 60 * 60 * 1000
const START = 20 * 1000

const inUse = () => {
  const field = document.activeElement
  return Boolean(document.querySelector('dialog[open], .editing') || (field?.matches('input, textarea') && field.value))
}

export async function keepUpToDate() {
  const worker = navigator.serviceWorker
  const hadVersion = Boolean(worker.controller)
  let waiting = false
  const refresh = () => {
    if (waiting && !inUse()) window.location.reload()
  }
  worker.addEventListener('controllerchange', () => {
    waiting = hadVersion
    if (performance.now() < START) refresh()
  })

  let registration
  try {
    registration = await worker.register('sw.js')
  } catch {
    return // geen verbinding, of de browser staat het niet toe: dan gewoon zonder
  }
  let checked = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    refresh()
    if (Date.now() - checked > HOUR) {
      checked = Date.now()
      registration.update().catch(() => {})
    }
  })
}
