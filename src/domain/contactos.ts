// Red de contactos (D060): tipos, enlaces de un toque y media de estrellas.
export const TIPOS = [
  { id: 'foto_video', label: 'Foto y vídeo' },
  { id: 'sala', label: 'Salas' },
  { id: 'promotor', label: 'Promotores' },
  { id: 'proveedor', label: 'Proveedores' },
  { id: 'taller', label: 'Talleres' },
  { id: 'artista', label: 'Artistas' },
  { id: 'prensa', label: 'Prensa' },
  { id: 'marca', label: 'Marcas' },
  { id: 'otro', label: 'Otros' },
] as const
export const tipoLabel = (id: string) => TIPOS.find((t) => t.id === id)?.label ?? 'Otros'

/** Deja solo lo que vale para un teléfono. */
export function limpiarTelefono(valor: string): string | null {
  const t = valor.replace(/[^0-9+()\- ]/g, '').trim()
  return t.replace(/\D/g, '').length >= 6 ? t.slice(0, 25) : null
}

/** Enlace de WhatsApp: si el número es español de 9 cifras, se le pone el 34. */
export function enlaceWhatsapp(telefono: string | null): string | null {
  if (!telefono) return null
  let d = telefono.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.length === 9 && /^[6789]/.test(d)) d = `34${d}`
  return d.length >= 10 ? `https://wa.me/${d}` : null
}

export function limpiarInstagram(valor: string): string | null {
  const h = valor.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, '')
  return /^[A-Za-z0-9._]{1,40}$/.test(h) ? h : null
}

export function limpiarWeb(valor: string): string | null {
  const v = valor.trim()
  if (!v) return null
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : `https://${v}`)
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.toString().slice(0, 200) : null
  } catch {
    return null
  }
}

export function limpiarEmail(valor: string): string | null {
  const v = valor.trim()
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && v.length <= 120 ? v : null
}

export function media(estrellas: number[]): number | null {
  if (!estrellas.length) return null
  return Math.round((estrellas.reduce((s, n) => s + n, 0) / estrellas.length) * 10) / 10
}

export function textoEstrellas(n: number | null): string {
  if (n === null) return 'Sin valorar'
  const llenas = Math.min(5, Math.floor(n + 0.25))
  return `${'★'.repeat(llenas)}${'☆'.repeat(5 - llenas)} ${n.toFixed(1).replace('.', ',')}`
}
