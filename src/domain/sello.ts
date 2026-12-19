// Sello (D062): fases, lista de tareas de un lanzamiento con fechas orientativas y enlaces.
export const FASES = [
  { id: 'idea', label: 'Idea' },
  { id: 'produccion', label: 'Producción' },
  { id: 'master', label: 'Máster' },
  { id: 'arte', label: 'Arte' },
  { id: 'distribucion', label: 'Distribución' },
  { id: 'promo', label: 'Promo' },
  { id: 'publicado', label: 'Publicado' },
] as const
export const faseLabel = (id: string) => FASES.find((f) => f.id === id)?.label ?? id
export const TIPOS_LANZAMIENTO = [
  { id: 'single', label: 'Single' }, { id: 'ep', label: 'EP' }, { id: 'album', label: 'Álbum' },
  { id: 'remix', label: 'Remix' }, { id: 'recopilatorio', label: 'Recopilatorio' },
] as const

export type Tarea = { texto: string; dias: number; hecho: boolean }

/** Lista habitual: días respecto a la fecha de salida (negativo = antes). Las distribuidoras piden ~4 semanas para optar a playlists. */
export const TAREAS_BASE: Omit<Tarea, 'hecho'>[] = [
  { texto: 'Máster final aprobado', dias: -42 },
  { texto: 'Portada y arte listos', dias: -35 },
  { texto: 'Créditos, metadatos e ISRC', dias: -30 },
  { texto: 'Subido a la distribuidora', dias: -28 },
  { texto: 'Pitch a playlists editoriales', dias: -21 },
  { texto: 'Presave y enlace único', dias: -14 },
  { texto: 'Plan de redes y reels', dias: -14 },
  { texto: 'Nota de prensa y envío a medios', dias: -10 },
  { texto: 'Día de salida: publicar y compartir', dias: 0 },
  { texto: 'Resumen de escuchas y aprendizajes', dias: 7 },
]
export const listaBase = (): Tarea[] => TAREAS_BASE.map((t) => ({ ...t, hecho: false }))

export function limpiarLista(valor: unknown): Tarea[] {
  if (!Array.isArray(valor)) return []
  return valor.slice(0, 40).map((x) => {
    const t = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    return { texto: String(t.texto ?? '').slice(0, 120), dias: Number.isFinite(Number(t.dias)) ? Math.max(-365, Math.min(365, Math.round(Number(t.dias)))) : 0, hecho: t.hecho === true }
  }).filter((t) => t.texto.trim())
}

export function fechaTarea(salida: string, dias: number): string {
  const d = new Date(`${salida}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Cuenta atrás hasta la salida. */
export function cuentaAtras(salida: string | null, hoy: string): string {
  if (!salida) return 'Sin fecha'
  const n = Math.round((Date.parse(`${salida}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000)
  if (n === 0) return '¡Sale hoy!'
  if (n === 1) return 'Sale mañana'
  if (n > 1) return `Sale en ${n} días`
  return `Salió hace ${-n} ${n === -1 ? 'día' : 'días'}`
}

/** Tareas atrasadas: no hechas y con su fecha ya pasada. */
export function atrasadas(lista: Tarea[], salida: string | null, hoy: string): Tarea[] {
  if (!salida) return []
  return lista.filter((t) => !t.hecho && fechaTarea(salida, t.dias) < hoy)
}

export const PLATAFORMAS = [
  { id: 'spotify', label: 'Spotify', host: 'open.spotify.com' },
  { id: 'apple', label: 'Apple Music', host: 'music.apple.com' },
  { id: 'bandcamp', label: 'Bandcamp', host: 'bandcamp.com' },
  { id: 'soundcloud', label: 'SoundCloud', host: 'soundcloud.com' },
  { id: 'beatport', label: 'Beatport', host: 'beatport.com' },
  { id: 'youtube', label: 'YouTube', host: 'youtube.com' },
  { id: 'presave', label: 'Presave', host: '' },
] as const

/** Solo enlaces https; para cada plataforma, de su dominio (el presave puede ser de cualquier web). */
export function limpiarEnlace(plataforma: string, valor: string): string | null {
  const v = valor.trim()
  if (!v) return null
  try {
    const url = new URL(v)
    if (url.protocol !== 'https:') return null
    const p = PLATAFORMAS.find((x) => x.id === plataforma)
    if (!p) return null
    if (p.host && !(url.hostname === p.host || url.hostname.endsWith(`.${p.host}`))) return null
    return url.toString().slice(0, 300)
  } catch {
    return null
  }
}

// ——— A quién le salta y recordatorios (D082) ———
export type Publico = 'todos' | 'areas' | 'personas'
export const RECORDATORIOS = [
  { id: 'semana', label: 'Una semana antes' },
  { id: 'dia', label: 'Un día antes' },
  { id: 'mismo', label: 'El mismo día' },
  { id: 'tareas', label: 'En cada fecha de tarea' },
] as const
export const RECORDATORIOS_DE_SERIE = ['semana', 'dia', 'mismo']

/** Secciones del colectivo: las áreas que tienen los miembros, sin repetir. */
export function secciones(miembros: { areas?: string[] | null }[]): string[] {
  const vistas = new Map<string, string>()
  for (const m of miembros) for (const a of m.areas ?? []) if (a.trim() && !vistas.has(a.toLowerCase())) vistas.set(a.toLowerCase(), a.trim())
  return [...vistas.values()].sort((a, b) => a.localeCompare(b, 'es'))
}

/** A quién le salta, en una frase. */
export function textoPublico(audience: Publico, areas: string[], personas: string[], nombre: (id: string) => string): string {
  if (audience === 'areas') return areas.length ? `Secciones: ${areas.join(', ')}` : 'Ninguna sección elegida'
  if (audience === 'personas') return personas.length ? personas.map(nombre).join(', ') : 'Nadie elegido'
  return 'Todo el colectivo'
}
