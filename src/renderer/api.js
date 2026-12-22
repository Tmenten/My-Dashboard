import { tr } from '../shared/i18n'
import { forget, recall as fromDevice, remember } from './remember'

// In de Mac-app praat het venster met de app zelf, in de browser met de server.
export const isDesktop = Boolean(window.dashboard)

// Weg of terug: het venster toont dan één melding in plaats van een fout per onderdeel.
let listener = () => {}
export const onConnection = next => {
  listener = next
}
export class Offline extends Error {}

// Deze komen direct uit het geheugen van de server. Duurt dat zo lang, dan is er geen verbinding.
const QUICK = { settings: 8000, tasks: 8000 }
for (const name of ['savePrefs', 'saveTasks', 'deleteTasks', 'saveEvent', 'deleteEvent', 'study', 'saveSubject', 'deleteSubject', 'saveExam', 'deleteExam', 'saveSession', 'deleteSession', 'saveCards', 'deleteCards', 'gradeCard']) QUICK[name] = 15000

async function askServer(name, input) {
  let response
  try {
    response = await fetch(`api/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dashboard': '1' },
      body: input === undefined ? undefined : JSON.stringify(input),
      signal: QUICK[name] && AbortSignal.timeout(QUICK[name])
    })
  } catch {
    listener(false)
    throw new Offline(tr('Geen verbinding met je dashboard. Controleer of Tailscale aanstaat.'))
  }
  // Geen toegang meer: dan hoort er ook niets op dit toestel te blijven staan.
  if (response.status === 403) forget()
  if (!response.ok) throw new Error(tr('Je dashboard geeft een fout (code {0}). Laad de pagina opnieuw.', response.status))
  const result = await response.json()
  listener(true)
  if (result.ok) remember(name, input, result.data)
  return result
}

export async function call(name, input) {
  const result = await (isDesktop ? window.dashboard.call(name, input) : askServer(name, input))
  if (!result.ok) throw new Error(result.error)
  return result.data
}

// Het vorige antwoord op dezelfde vraag, als dit toestel dat nog heeft.
export const recall = (name, input) => (isDesktop ? undefined : fromDevice(name, input))

export function openLink(url) {
  if (isDesktop) window.dashboard.open(url)
  else window.open(url, '_blank', 'noopener')
}
