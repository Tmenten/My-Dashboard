// Zet de gekozen weergave op de pagina. De laatste keuze staat ook op het toestel zelf,
// zodat het dashboard meteen in de juiste kleuren opent.
const KEY = 'weergave'
const dark = window.matchMedia('(prefers-color-scheme: dark)')
let look = {}

function paint() {
  const root = document.documentElement
  const { theme = 'auto', accent = 'blue', background = 'color', textSize = 'normal', solid = false } = look
  const isDark = theme === 'dark' || (theme === 'auto' && dark.matches)
  Object.assign(root.dataset, { theme: isDark ? 'dark' : 'light', accent, background, text: textSize, solid })
  const base = getComputedStyle(root).getPropertyValue('--base').trim()
  document.querySelector('meta[name="theme-color"]').content = base
}

export function applyLook({ theme, accent, background, textSize, solid }) {
  look = { theme, accent, background, textSize, solid }
  localStorage.setItem(KEY, JSON.stringify(look))
  paint()
}

export function startLook() {
  try {
    look = JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    look = {}
  }
  paint()
}

// Het toestel wisselt zelf tussen licht en donker.
export function followDevice() {
  dark.addEventListener('change', paint)
}
