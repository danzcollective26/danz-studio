// La app se actualiza sola (D069): al volver a ella tras un rato fuera, mira si hay una versión
// nueva publicada y, si la hay, recarga. Así nadie se queda con una Mesa o un menú antiguos.
const FUERA_MIN = 30_000

function guionActual(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')
  return s ? new URL(s.src, location.href).pathname : null
}

async function hayNueva(): Promise<boolean> {
  const actual = guionActual()
  if (!actual) return false
  try {
    const html = await (await fetch('/', { cache: 'no-store' })).text()
    const m = html.match(/<script[^>]+type="module"[^>]+src="([^"]*\/assets\/[^"]+)"/)
    return Boolean(m && new URL(m[1], location.href).pathname !== actual)
  } catch {
    return false
  }
}

export function vigilarVersiones() {
  let ocultaDesde = 0
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { ocultaDesde = Date.now(); return }
    if (!ocultaDesde || Date.now() - ocultaDesde < FUERA_MIN) return
    void hayNueva().then((nueva) => { if (nueva) location.reload() })
  })
}
