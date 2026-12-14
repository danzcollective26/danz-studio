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
  status: 'propuesta' | 'preparada' | 'en_curso' | 'cerrada'
  current_point: string | null
  attendees: string[]
  summary: string | null
  started_at: string | null
  ended_at: string | null
  created_by?: string | null
  description?: string | null
  ai_minutes?: string | null
  ai_minutes_at?: string | null
  mode?: 'mixta' | 'online' | 'estudio'
  room?: string | null
  fixed_at?: string | null
  started_by?: string | null
  invitees?: string[] | null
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
export function textoActa(reunion: Reunion, puntos: Punto[], acuerdos: Acuerdo[], nombre: (id: string) => string, desdeCasa: string[] = []): string {
  const lineas = [`*${reunion.title}*`, fechaHora(reunion.started_at ?? reunion.scheduled_at) + (reunion.place ? ` · ${reunion.place}` : '')]
  if (reunion.attendees.length) lineas.push(`Estuvimos: ${reunion.attendees.map((id) => `${nombre(id)}${desdeCasa.includes(id) ? ' (online)' : ''}`).join(', ')}`)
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
  bad_options: 'Elige entre 1 y 8 fechas, de hoy en adelante.',
  bad_title: 'Ponle un nombre a la reunión.',
  too_many: 'Ya tienes 5 reuniones votándose. Fija o borra alguna antes.',
  not_voting: 'Esta reunión ya tiene fecha.',
}
export function errorReunion(mensaje: string | undefined): string {
  const clave = Object.keys(ERRORES).find((k) => mensaje?.includes(k))
  return clave ? ERRORES[clave] : 'No se ha podido guardar. Inténtalo de nuevo.'
}

// ——— Citas (D067): proponer varias fechas, votar y fijar ———

export type Opcion = { id: string; starts_at: string }
export type Voto = { option_id: string; member_id: string; answer: 'si' | 'quizas' | 'no' }
export type Presencia = { member_id: string; place: 'estudio' | 'casa'; last_seen: string }

export const HORAS_CITA = ['10:00', '11:00', '12:00', '13:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00']
export const MAX_FECHAS = 8
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Semanas del mes para el calendario (lunes primero); los huecos van a null. */
export function semanasDelMes(anio: number, mes0: number): (string | null)[][] {
  const primero = new Date(Date.UTC(anio, mes0, 1))
  const dias = new Date(Date.UTC(anio, mes0 + 1, 0)).getUTCDate()
  const hueco = (primero.getUTCDay() + 6) % 7
  const celdas: (string | null)[] = Array.from({ length: hueco }, () => null)
  for (let d = 1; d <= dias; d += 1) celdas.push(`${anio}-${String(mes0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  while (celdas.length % 7) celdas.push(null)
  const semanas: (string | null)[][] = []
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7))
  return semanas
}

export const nombreMes = (anio: number, mes0: number) => `${MESES[mes0]} ${anio}`

/** Cada día marcado × cada hora elegida, en orden y sin las que ya han pasado. */
/** Cada día con sus propias horas (p. ej. sábado por la mañana y martes por la tarde), en orden y sin las pasadas. */
export function opcionesPorDia(horasDia: Record<string, string[]>, ahora = Date.now()): { dia: string; hora: string; iso: string }[] {
  const lista = Object.entries(horasDia).flatMap(([dia, horas]) => horas.map((hora) => ({ dia, hora, iso: desdeLocal(`${dia}T${hora}`) })))
  return lista.filter((o) => Date.parse(o.iso) > ahora).sort((a, b) => a.iso.localeCompare(b.iso))
}

export function opcionesCita(dias: string[], horas: string[], ahora = Date.now()): { dia: string; hora: string; iso: string }[] {
  const lista = dias.flatMap((dia) => horas.map((hora) => ({ dia, hora, iso: desdeLocal(`${dia}T${hora}`) })))
  return lista.filter((o) => Date.parse(o.iso) > ahora).sort((a, b) => a.iso.localeCompare(b.iso))
}

export function diaLargo(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' }).format(new Date(iso))
}
export function hora(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(iso))
}

export type Recuento = { opcion: Opcion; si: string[]; quizas: string[]; no: string[]; puntos: number }

/** Recuento por fecha: «me viene bien» vale 2, «si hace falta» 1. La mejor, y quién falta por votar. */
export function recuentoCita(opciones: Opcion[], votos: Voto[], miembros: string[]) {
  const filas: Recuento[] = [...opciones].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((opcion) => {
    const de = (r: Voto['answer']) => votos.filter((v) => v.option_id === opcion.id && v.answer === r).map((v) => v.member_id)
    const si = de('si'); const quizas = de('quizas'); const no = de('no')
    return { opcion, si, quizas, no, puntos: si.length * 2 + quizas.length }
  })
  const mejor = filas.reduce<Recuento | null>((m, f) => (f.puntos > (m?.puntos ?? 0) || (m && f.puntos === m.puntos && f.no.length < m.no.length) ? f : m), null)
  const votaron = new Set(votos.map((v) => v.member_id))
  return { filas, mejor: mejor?.opcion.id ?? null, faltan: miembros.filter((m) => !votaron.has(m)) }
}

/** Está conectado si ha dado señales en los últimos 2 minutos. */
export const conectado = (p: Pick<Presencia, 'last_seen'>, ahora = Date.now()) => ahora - Date.parse(p.last_seen) < 120_000

/** Quién está ahora: en el estudio y en casa. */
export function quienEsta(presencias: Presencia[], ahora = Date.now()) {
  const vivos = presencias.filter((p) => p.place === 'estudio' || conectado(p, ahora))
  return { estudio: vivos.filter((p) => p.place === 'estudio').map((p) => p.member_id), casa: vivos.filter((p) => p.place === 'casa').map((p) => p.member_id) }
}

// ——— Confirmar asistencia (D070) ———
export type Asistencia = { member_id: string; answer: 'estudio' | 'casa' | 'no'; auto?: boolean }

/** Quién va al estudio, quién se conecta desde casa, quién no puede y quién falta por confirmar. */
export function recuentoAsistencia(respuestas: Asistencia[], miembros: string[]) {
  const de = (a: Asistencia['answer']) => respuestas.filter((r) => r.answer === a && miembros.includes(r.member_id)).map((r) => r.member_id)
  const respondieron = new Set(respuestas.map((r) => r.member_id))
  return { estudio: de('estudio'), casa: de('casa'), no: de('no'), faltan: miembros.filter((m) => !respondieron.has(m)) }
}

// ——— Citados (D071) ———
/** A quién se cita: la lista elegida o, si no hay, todo el colectivo. */
export const citados = (r: Pick<Reunion, 'invitees'>, miembros: string[]) => (r.invitees?.length ? miembros.filter((m) => r.invitees!.includes(m)) : miembros)
export const estaCitado = (r: Pick<Reunion, 'invitees'>, id: string) => !r.invitees?.length || r.invitees.includes(id)
