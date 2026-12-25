// Agenda del colectivo (D061): tipos, agrupar por días y archivo de calendario (.ics).
export const TIPOS_EVENTO = [
  { id: 'bolo', label: 'Bolo' },
  { id: 'fiesta', label: 'Fiesta' },
  { id: 'sesion', label: 'Sesión de fotos o vídeo' },
  { id: 'entrega', label: 'Entrega' },
  { id: 'lanzamiento', label: 'Lanzamiento' },
  { id: 'viaje', label: 'Viaje' },
  { id: 'reunion', label: 'Reunión' },
  { id: 'otro', label: 'Otro' },
] as const
export const tipoEvento = (id: string) => TIPOS_EVENTO.find((t) => t.id === id)?.label ?? 'Otro'

export type EventoAgenda = {
  id: string
  title: string
  kind: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  place: string | null
  notes: string | null
  origen: 'evento' | 'reunion' | 'lanzamiento'
}

/** Un bolo, ¿sale en la app pública? Lo decide un administrador (D087). */
export type EstadoPublico = 'pendiente' | 'publicado' | 'interno'
export function estadoPublico(e: { kind: string; public_at?: string | null; public_reviewed_at?: string | null }): EstadoPublico | null {
  if (e.kind !== 'bolo') return null
  return e.public_at ? 'publicado' : e.public_reviewed_at ? 'interno' : 'pendiente'
}

export const diaMadrid = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(iso))

/** Agrupa por día (hora de Madrid), en orden. */
export function porDias(eventos: EventoAgenda[]): { dia: string; eventos: EventoAgenda[] }[] {
  const grupos = new Map<string, EventoAgenda[]>()
  for (const e of [...eventos].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const d = diaMadrid(e.starts_at)
    grupos.set(d, [...(grupos.get(d) ?? []), e])
  }
  return [...grupos.entries()].map(([dia, lista]) => ({ dia, eventos: lista }))
}

export function cabeceraDia(dia: string, hoy: string): { numero: string; mes: string; semana: string; etiqueta: string | null } {
  const d = new Date(`${dia}T12:00:00Z`)
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-ES', { ...o, timeZone: 'UTC' }).format(d)
  const diff = Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000)
  return { numero: f({ day: 'numeric' }), mes: f({ month: 'short' }).replace('.', ''), semana: f({ weekday: 'long' }), etiqueta: diff === 0 ? 'Hoy' : diff === 1 ? 'Mañana' : null }
}

export function hora(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

const escapar = (t: string) => t.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Las líneas de un .ics no pueden pasar de 75 octetos: se doblan con un espacio. */
function doblar(linea: string): string {
  const bytes = new TextEncoder().encode(linea)
  if (bytes.length <= 75) return linea
  const partes: string[] = []
  let actual = ''
  for (const ch of linea) {
    if (new TextEncoder().encode(actual + ch).length > (partes.length ? 74 : 75)) { partes.push(actual); actual = '' }
    actual += ch
  }
  partes.push(actual)
  return partes.join('\r\n ')
}

/** Archivo de calendario para «Añadir a mi calendario». */
export function ics(e: EventoAgenda, ahora = new Date()): string {
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DANZ Studio//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${e.id}@danz-studio`, `DTSTAMP:${utc(ahora.toISOString())}`]
  if (e.all_day) {
    const inicio = diaMadrid(e.starts_at)
    const fin = new Date(`${e.ends_at ? diaMadrid(e.ends_at) : inicio}T12:00:00Z`)
    fin.setUTCDate(fin.getUTCDate() + 1)
    lineas.push(`DTSTART;VALUE=DATE:${inicio.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${fin.toISOString().slice(0, 10).replace(/-/g, '')}`)
  } else {
    const fin = e.ends_at ?? new Date(Date.parse(e.starts_at) + 2 * 3_600_000).toISOString()
    lineas.push(`DTSTART:${utc(e.starts_at)}`, `DTEND:${utc(fin)}`)
  }
  lineas.push(`SUMMARY:${escapar(`${e.title} · DANZ`)}`)
  if (e.place) lineas.push(`LOCATION:${escapar(e.place)}`)
  if (e.notes) lineas.push(`DESCRIPTION:${escapar(e.notes)}`)
  lineas.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Recordatorio', 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR')
  return lineas.map(doblar).join('\r\n') + '\r\n'
}
