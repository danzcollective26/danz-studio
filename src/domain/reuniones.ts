// Reuniones (D057): temporizador por punto, aviso de desvío y acta para compartir.

export type Punto = {
  id: string
  position: number
  title: string
  minutes: number
  status: 'pendiente' | 'hablado' | 'aplazado'
  outcome: string | null
  started_at: string | null
  ended_at: string | null
  board_item_id: string | null
}
export type Acuerdo = { id: string; point_id: string | null; text: string; owner_member_id: string; due_on: string | null }
export type Reunion = {
  id: string
  title: string
  scheduled_at: string
  place: string | null
  status: 'preparada' | 'en_curso' | 'cerrada'
  current_point: string | null
  attendees: string[]
  summary: string | null
  started_at: string | null
  ended_at: string | null
  created_by?: string | null
}

export type EstadoTiempo = 'bien' | 'aviso' | 'pasado'

/** Cómo va el punto: segundos pasados, restantes y si toca ir cerrando. */
export function tiempoPunto(minutos: number, empezado: string | null, ahora = Date.now()) {
  const total = minutos * 60
  const pasados = empezado ? Math.max(0, Math.floor((ahora - Date.parse(empezado)) / 1000)) : 0
  const restantes = total - pasados
  const estado: EstadoTiempo = restantes < 0 ? 'pasado' : pasados >= total * 0.8 ? 'aviso' : 'bien'
  return { total, pasados, restantes, estado, fraccion: total ? Math.min(1, pasados / total) : 0 }
}

export function reloj(segundos: number): string {
  const s = Math.abs(segundos)
  const m = Math.floor(s / 60)
  const r = String(s % 60).padStart(2, '0')
  return `${segundos < 0 ? '+' : ''}${m}:${r}`
}

export const minutosTotales = (puntos: Pick<Punto, 'minutes'>[]) => puntos.reduce((s, p) => s + p.minutes, 0)

export function fechaHora(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(iso))
}

export function duracionReal(inicio: string | null, fin: string | null): number | null {
  if (!inicio || !fin) return null
  return Math.max(1, Math.round((Date.parse(fin) - Date.parse(inicio)) / 60000))
}

/** Valor para <input type="datetime-local"> en hora de Madrid. */
export function aLocal(iso: string): string {
  const partes = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  return partes.replace(' ', 'T')
}

/** De <input type="datetime-local"> (hora de Madrid) a ISO. */
export function desdeLocal(valor: string): string {
  const aprox = new Date(`${valor}:00Z`)
  const madrid = aLocal(aprox.toISOString())
  const diferencia = (Date.parse(`${madrid}:00Z`) - aprox.getTime()) / 60000
  return new Date(aprox.getTime() - diferencia * 60000).toISOString()
}

/** Acta en texto plano, lista para pegar en WhatsApp. */
export function textoActa(reunion: Reunion, puntos: Punto[], acuerdos: Acuerdo[], nombre: (id: string) => string): string {
  const lineas = [`*${reunion.title}*`, fechaHora(reunion.started_at ?? reunion.scheduled_at) + (reunion.place ? ` · ${reunion.place}` : '')]
  if (reunion.attendees.length) lineas.push(`Estuvimos: ${reunion.attendees.map(nombre).join(', ')}`)
  const dur = duracionReal(reunion.started_at, reunion.ended_at)
  if (dur) lineas.push(`Duración: ${dur} min`)
  lineas.push('')
  const ordenados = [...puntos].sort((a, b) => a.position - b.position)
  ordenados.forEach((p, i) => {
    lineas.push(`${i + 1}. ${p.title}${p.status === 'aplazado' ? ' (aplazado)' : ''}`)
    if (p.outcome?.trim()) lineas.push(`   → ${p.outcome.trim()}`)
    for (const a of acuerdos.filter((x) => x.point_id === p.id)) {
      lineas.push(`   ✔ ${a.text} — ${nombre(a.owner_member_id)}${a.due_on ? ` (para el ${a.due_on.slice(8, 10)}/${a.due_on.slice(5, 7)})` : ''}`)
    }
  })
  const sueltos = acuerdos.filter((a) => !a.point_id || !puntos.some((p) => p.id === a.point_id))
  if (sueltos.length) {
    lineas.push('', 'Otros acuerdos:')
    for (const a of sueltos) lineas.push(`✔ ${a.text} — ${nombre(a.owner_member_id)}`)
  }
  if (reunion.summary?.trim()) lineas.push('', reunion.summary.trim())
  lineas.push('', '— Acta de DANZ Studio')
  return lineas.join('\n')
}

const ERRORES: Record<string, string> = {
  not_ready: 'Esta reunión ya empezó o está cerrada.',
  not_running: 'La reunión no está en marcha.',
  not_open: 'La reunión ya está cerrada.',
  bad_owner: 'Elige un responsable del colectivo.',
  bad_text: 'Escribe el acuerdo en unas palabras (3 a 200 letras).',
  bad_due: 'La fecha tiene que ser de hoy en adelante.',
  forbidden: 'No tienes permiso para hacer esto.',
}
export function errorReunion(mensaje: string | undefined): string {
  const clave = Object.keys(ERRORES).find((k) => mensaje?.includes(k))
  return clave ? ERRORES[clave] : 'No se ha podido guardar. Inténtalo de nuevo.'
}
