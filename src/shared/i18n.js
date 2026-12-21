// De app is in het Nederlands geschreven. Andere talen vertalen die zinnen in lang/.
const LANGUAGES = { nl: { name: 'Nederlands', locale: 'nl-BE' }, en: { name: 'English', locale: 'en-GB', words: require('./lang/en') } }
const KEY = 'taal'

// In het venster staat de taal op het toestel, zodat de eerste zin al klopt. Op de server zet de app hem zelf.
const stored = () => {
  try {
    return globalThis.localStorage?.getItem(KEY)
  } catch {
    return null
  }
}
let language = LANGUAGES[stored()] ? stored() : 'nl'

const setLanguage = next => {
  if (LANGUAGES[next]) language = next
}
const locale = () => LANGUAGES[language].locale
const lang = () => language

function tr(text, ...values) {
  const known = LANGUAGES[language].words?.[text] ?? text
  return values.length === 0 ? known : known.replace(/\{(\d)\}/g, (_, i) => values[i] || (values[i] === 0 ? '0' : ''))
}

const count = (n, one, many) => `${n} ${tr(n === 1 ? one : many)}`

module.exports = { KEY, LANGUAGES, count, lang, locale, setLanguage, tr }
