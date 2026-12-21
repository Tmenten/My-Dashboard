// In de Mac-app praat het venster met de app zelf, in de browser met de server.
export const isDesktop = Boolean(window.dashboard)

async function askServer(name, input) {
  let response
  try {
    response = await fetch(`api/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dashboard': '1' },
      body: input === undefined ? undefined : JSON.stringify(input)
    })
  } catch {
    throw new Error('Geen verbinding met je dashboard. Controleer of Tailscale aanstaat.')
  }
  if (!response.ok) throw new Error(`Je dashboard geeft een fout (code ${response.status}). Laad de pagina opnieuw.`)
  return response.json()
}

export async function call(name, input) {
  const result = await (isDesktop ? window.dashboard.call(name, input) : askServer(name, input))
  if (!result.ok) throw new Error(result.error)
  return result.data
}

export function openLink(url) {
  if (isDesktop) window.dashboard.open(url)
  else window.open(url, '_blank', 'noopener')
}
