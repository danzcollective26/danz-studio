// Lógica pura de la sincronización del sello con Google Calendar (D081), probada en tests/calendario.test.ts.

export const FASES: Record<string, string> = {
  idea: 'Idea', produccion: 'Producción', master: 'Máster', arte: 'Arte', distribucion: 'Distribución', promo: 'Promo', publicado: 'Publicado',
}

/** Título del evento en Google: «🎵 Artista — Título». */
export function tituloEvento(artist: string, title: string): string {
  return `🎵 ${artist.trim()} — ${title.trim()}`.slice(0, 200)
}

/** Lee un título escrito en Google: «Artista — Título», «Artista - Título» o solo «Título». */
export function leerTitulo(texto: string, artistaPorDefecto = 'DANZ'): { artist: string; title: string } {
  const limpio = (texto ?? '').replace(/^[\s🎵🎶💿]+/u, '').replace(/\s+/g, ' ').trim()
  const m = limpio.match(/^(.{1,80}?)\s+[—–-]\s+(.{1,120})$/u)
  if (m) return { artist: m[1].trim().slice(0, 80), title: m[2].trim().slice(0, 120) }
  return { artist: artistaPorDefecto, title: (limpio || 'Lanzamiento').slice(0, 120) }
}

/** Fecha válida AAAA-MM-DD, o null. */
export function fechaValida(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T12:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v
}

export type Lanzamiento = {
  id: string; title: string; artist: string; kind: string; stage: string; catalog_no: string | null
  release_date: string | null; notes: string | null; updated_at: string
  gcal_event_id: string | null; gcal_synced_at: string | null; gcal_off: boolean
  audience?: 'todos' | 'areas' | 'personas'; audience_areas?: string[]; audience_members?: string[]
}

/** Descripción del evento: lo que hay en la app (se reescribe desde la app). */
export function descripcionEvento(l: Lanzamiento): string {
  const lineas = [
    `Fase: ${FASES[l.stage] ?? l.stage} · Tipo: ${l.kind}${l.catalog_no ? ` · ${l.catalog_no}` : ''}`,
  ]
  if (l.notes) lineas.push('', l.notes.slice(0, 6000))
  lineas.push('', 'Gestionado con DANZ Studio: https://danz-studio.vercel.app', 'Puedes cambiar aquí la fecha y el título; lo demás, en la app.')
  return lineas.join('\n')
}

/** Comparación de secretos sin filtrar por tiempos. */
export function mismoSecreto(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export type Cuenta = { member_id: string; email: string; areas: string[] | null }

/** Correos invitados a un evento: solo cuando el lanzamiento es para secciones o personas concretas (D082). */
export function invitados(l: Pick<Lanzamiento, 'audience' | 'audience_areas' | 'audience_members'>, cuentas: Cuenta[]): string[] {
  if (l.audience === 'personas') return cuentas.filter((c) => (l.audience_members ?? []).includes(c.member_id)).map((c) => c.email)
  if (l.audience === 'areas') {
    const areas = new Set((l.audience_areas ?? []).map((a) => a.toLowerCase()))
    return cuentas.filter((c) => (c.areas ?? []).some((a) => areas.has(a.toLowerCase()))).map((c) => c.email)
  }
  return []
}
