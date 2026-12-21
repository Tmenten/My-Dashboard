import { KEY, lang, setLanguage, tr } from '../shared/i18n'
import { isDesktop } from './api'
import { remember } from './remember'

document.documentElement.lang = lang()
document.title = tr('Mijn Dashboard')
const slow = document.querySelector('#splash p')
if (slow) slow.textContent = tr('Dit duurt langer dan normaal. Controleer je verbinding.')

// Een andere taal gekozen, hier of op een ander toestel: onthoud hem en teken alles opnieuw.
export function speak(settings) {
  const { language } = settings.prefs
  if (language === lang()) return
  setLanguage(language)
  if (!isDesktop) remember('settings', undefined, settings)
  try {
    localStorage.setItem(KEY, language)
    if (localStorage.getItem(KEY) === language) window.location.reload()
  } catch {
    // Geen opslag op dit toestel: dan komt de taal pas mee bij wat je daarna opent.
  }
}
