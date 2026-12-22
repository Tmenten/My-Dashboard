import { locale } from '../shared/i18n'

export function fileSize(bytes) {
  if (!(bytes > 0)) return ''
  const [value, unit] = bytes < 1024 * 1024 ? [Math.max(1, Math.round(bytes / 1024)), 'kB'] : [bytes / 1024 / 1024, 'MB']
  return `${value.toLocaleString(locale(), { maximumFractionDigits: 1 })} ${unit}`
}

export function received(data, { name, type }) {
  const text = atob(data)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return new File([bytes], name, { type })
}

const byTouch = () => window.matchMedia('(pointer: coarse)').matches

// Op een telefoon opent het deelmenu (bekijken, bewaren, doorsturen), op een computer wordt het bestand gedownload.
// Een bestand van een onbekende afzender openen we nooit in het dashboard zelf.
export async function give(file) {
  if (byTouch() && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] })
  const url = URL.createObjectURL(new Blob([file], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return undefined
}
