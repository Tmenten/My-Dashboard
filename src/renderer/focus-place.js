// Waar het toetsenbord en de schermlezer staan als een venster opent of sluit.
let byPointer = false
window.addEventListener('pointerdown', () => { byPointer = true }, true)
window.addEventListener('keydown', () => { byPointer = false }, true)

// Tikte je, dan hoort er geen ring rond wat de focus terugkrijgt.
function quietly(element) {
  if (byPointer) {
    element.classList.add('quiet-focus')
    element.addEventListener('blur', () => element.classList.remove('quiet-focus'), { once: true })
  }
  element.focus({ preventScroll: true })
}

// Begin in het veld dat daarvoor bedoeld is.
export function focusStart(dialog) {
  dialog.querySelector('[data-autofocus]')?.focus()
}

// Terug naar de knop die het venster opende. Bestaat die niet meer, dan naar het begin van de pagina.
export function giveBack(opener) {
  if (document.querySelector('dialog[open]')?.contains(document.activeElement)) return
  const target = opener?.isConnected && opener !== document.body ? opener : document.querySelector('main')
  if (target) quietly(target)
}

// Verdwijnt een taak na het afvinken, dan ga je door met de volgende.
export function afterTick(tick) {
  if (document.activeElement !== tick) return
  const all = [...document.querySelectorAll('main .tick')]
  const at = all.indexOf(tick)
  const next = all[at + 1] || all[at - 1]
  requestAnimationFrame(() => {
    if (tick.isConnected || document.activeElement !== document.body) return
    const place = next?.isConnected ? next : document.querySelector('main')
    if (place) quietly(place)
  })
}

// Een rij keuzes is één stop met Tab. Met de pijltjes kies je de volgende of de vorige.
export function radioKeys(event) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
  if (!step || event.target.getAttribute('role') !== 'radio') return
  event.preventDefault()
  const all = [...event.currentTarget.querySelectorAll('[role="radio"]')]
  const next = all[(all.indexOf(event.target) + step + all.length) % all.length]
  next.click()
  next.focus()
}
