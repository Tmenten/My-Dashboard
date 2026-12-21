import { tr } from '../shared/i18n'
import { call, isDesktop } from './api'

const KEY = 'meldingen' // het nummer van dit toestel bij de server
const agent = navigator.userAgent
const isPhone = /iPhone|iPad/.test(agent) || (/Mac/.test(agent) && navigator.maxTouchPoints > 1)
const installed = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

export const thisDevice = () => localStorage.getItem(KEY)

// Waarom meldingen hier niet kunnen, of null als het wel kan.
export function blocked() {
  if (isDesktop) return null
  if (isPhone && !installed()) {
    return tr('Op een iPhone of iPad werken meldingen alleen vanaf je beginscherm. Tik in Safari op Deel en kies Zet op beginscherm. Open het dashboard daar en kom terug naar deze pagina.')
  }
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) return tr('Deze browser kan geen meldingen tonen.')
  if (Notification.permission === 'denied') {
    return tr('Je hebt meldingen voor het dashboard geblokkeerd. Sta ze toe in de instellingen van je toestel of browser, bij Meldingen.')
  }
  return null
}

function deviceName() {
  if (/iPhone/.test(agent)) return 'iPhone'
  if (isPhone) return 'iPad'
  const system = /Mac/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : 'Linux'
  const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox/.test(agent) ? 'Firefox' : /Chrome/.test(agent) ? 'Chrome' : 'Safari'
  return isDesktop ? system : `${browser}, ${system}`
}

const bytes = key => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

// Moet meteen na een tik komen: alleen dan vraagt een telefoon om toestemming.
export async function turnOn(key) {
  let subscription
  if (!isDesktop) {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error(tr('Zonder toestemming kan het dashboard je niets melden.'))
    const { pushManager } = await navigator.serviceWorker.ready
    await (await pushManager.getSubscription())?.unsubscribe()
    try {
      subscription = (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })).toJSON()
    } catch {
      throw new Error(tr('Dit toestel kon zich niet aanmelden voor meldingen. Controleer je verbinding en probeer het opnieuw.'))
    }
  }
  const state = await call('addDevice', { name: deviceName(), subscription })
  localStorage.setItem(KEY, state.id)
  return state
}

export async function turnOff(id) {
  if (id === thisDevice()) {
    localStorage.removeItem(KEY)
    if (!isDesktop) {
      const registration = await navigator.serviceWorker.getRegistration()
      await (await registration?.pushManager.getSubscription())?.unsubscribe()
    }
  }
  return call('removeDevice', id)
}

// Tik je op een melding, dan opent het scherm dat erbij hoort.
export function onNotice(go) {
  if (isDesktop) return window.dashboard.onGo(go)
  navigator.serviceWorker?.addEventListener('message', event => event.data?.go && go(event.data.go))
  return undefined
}
