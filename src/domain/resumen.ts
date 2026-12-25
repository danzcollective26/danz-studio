// Resumen de Inicio (D073): lo pendiente de cada uno y lo próximo del colectivo, en una mirada.
// Lógica pura: recibe los datos ya cargados y devuelve las filas a enseñar.

import type { NombreIcono } from '../brand/Ic'

export type Destino = { tab: 'reuniones' | 'comunicados' | 'material' | 'agenda' | 'mesa' | 'sello' | 'mision' | 'tareas'; id?: string }
export type Fila = { clave: string; icono: NombreIcono; texto: string; detalle?: string; urgente?: boolean; destino: Destino }

export type ReunionR = { id: string; title: string; status: string; scheduled_at: string; invitees: string[] | null }
export type EventoR = { id: string; title: string; starts_at: string }
export type IdeaR = { id: string; title: string; decide_by: string }
export type LanzamientoR = { id: string; title: string; artist: string; stage: string; release_date: string | null }

const DIA = 86_400_000
const citado = (r: ReunionR, yo: string) => !r.invitees?.length || r.invitees.includes(yo)
const cuando = (iso: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(iso))
const dia = (fecha: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' }).format(new Date(`${fecha}T12:00:00Z`))

export function resumenPersonal(d: {
  yo: string
  ahora?: number
  reuniones: ReunionR[]
  votadas: string[]
  confirmadas: string[]
  comunicados: { total: number; importantes: number; primero?: string }
  prestamos: { total: number; vencidos: number; primero?: string }
  eventosSinResponder: EventoR[]
  tareas: { total: number; urgentes: number; primera?: string; plazo?: string }
  misiones: { pendientes: number; primera?: { id: string; title: string } }
  /** Ideas sin decidir cuya fecha llega hoy o ya pasó (D088). */
  porDecidir?: IdeaR[]
}): Fila[] {
  const ahora = d.ahora ?? Date.now()
  const filas: Fila[] = []
  const mias = d.reuniones.filter((r) => citado(r, d.yo) && Date.parse(r.scheduled_at) > ahora - 3 * 3_600_000)
  for (const r of mias.filter((r) => r.status === 'propuesta' && !d.votadas.includes(r.id))) {
    filas.push({ clave: `votar-${r.id}`, icono: 'voto', texto: `Vota la fecha de «${r.title}»`, urgente: true, destino: { tab: 'reuniones', id: r.id } })
  }
  for (const r of mias.filter((r) => r.status === 'preparada' && !d.confirmadas.includes(r.id) && Date.parse(r.scheduled_at) < ahora + 14 * DIA)) {
    filas.push({ clave: `confirmar-${r.id}`, icono: 'mano', texto: `Confirma si vas a «${r.title}»`, detalle: cuando(r.scheduled_at), urgente: true, destino: { tab: 'reuniones', id: r.id } })
  }
  if (d.comunicados.total) {
    filas.push({
      clave: 'comunicados', icono: d.comunicados.importantes ? 'alerta' : 'megafono',
      texto: d.comunicados.total === 1 ? `Comunicado: ${d.comunicados.primero ?? 'sin leer'}` : `${d.comunicados.total} comunicados sin leer`,
      detalle: d.comunicados.importantes ? `${d.comunicados.importantes} importante${d.comunicados.importantes > 1 ? 's' : ''}` : undefined,
      urgente: d.comunicados.importantes > 0, destino: { tab: 'comunicados' },
    })
  }
  if (d.tareas.total) {
    filas.push({
      clave: 'tareas', icono: 'tareas',
      texto: d.tareas.total === 1 ? `Tarea: ${d.tareas.primera ?? ''}` : `Tienes ${d.tareas.total} tareas`,
      detalle: d.tareas.total === 1 ? d.tareas.plazo : d.tareas.urgentes ? `${d.tareas.urgentes} para hoy o ${d.tareas.urgentes === 1 ? 'atrasada' : 'atrasadas'}` : `La primera: ${d.tareas.primera ?? ''}`,
      urgente: d.tareas.urgentes > 0, destino: { tab: 'tareas' },
    })
  }
  if (d.porDecidir?.length) {
    const n = d.porDecidir.length
    filas.push({
      clave: 'decidir', icono: 'bombilla', texto: n === 1 ? `Toca decidir «${d.porDecidir[0].title}»` : `Toca decidir ${n} ideas`,
      detalle: n === 1 ? undefined : `La primera: ${d.porDecidir[0].title}`, urgente: true, destino: { tab: 'mesa', id: n === 1 ? d.porDecidir[0].id : undefined },
    })
  }
  if (d.prestamos.total) {
    filas.push({
      clave: 'material', icono: 'caja',
      texto: d.prestamos.total === 1 ? `Tienes «${d.prestamos.primero ?? 'material'}»` : `Tienes ${d.prestamos.total} cosas prestadas`,
      detalle: d.prestamos.vencidos ? `${d.prestamos.vencidos} fuera de plazo` : undefined, urgente: d.prestamos.vencidos > 0, destino: { tab: 'material' },
    })
  }
  for (const e of d.eventosSinResponder.slice(0, 2)) {
    filas.push({ clave: `evento-${e.id}`, icono: 'calendario', texto: `¿Vas a «${e.title}»?`, detalle: cuando(e.starts_at), destino: { tab: 'agenda' } })
  }
  if (d.misiones.pendientes && d.misiones.primera) {
    filas.push({
      clave: 'misiones', icono: 'diana', texto: d.misiones.pendientes === 1 ? `Misión: ${d.misiones.primera.title}` : `${d.misiones.pendientes} misiones pendientes`,
      destino: { tab: 'mision', id: d.misiones.pendientes === 1 ? d.misiones.primera.id : undefined },
    })
  }
  // Lo urgente primero, sin cambiar el orden del resto.
  return [...filas.filter((f) => f.urgente), ...filas.filter((f) => !f.urgente)]
}

/** Lo siguiente en el calendario del colectivo (reuniones con fecha, agenda y salidas del sello), sin repetir lo pendiente. */
export function loProximo(d: { yo: string; ahora?: number; reuniones: ReunionR[]; eventos: EventoR[]; lanzamientos: LanzamientoR[]; yaVistas?: Fila[]; max?: number }): Fila[] {
  const ahora = d.ahora ?? Date.now()
  const desde = ahora - 3 * 3_600_000
  const vistas = new Set((d.yaVistas ?? []).map((f) => f.clave))
  const filas: { t: number; fila: Fila }[] = []
  for (const r of d.reuniones) {
    const t = Date.parse(r.scheduled_at)
    if (r.status !== 'preparada' || !citado(r, d.yo) || t < desde || vistas.has(`confirmar-${r.id}`)) continue
    filas.push({ t, fila: { clave: `reunion-${r.id}`, icono: 'gente', texto: r.title, detalle: cuando(r.scheduled_at), destino: { tab: 'reuniones', id: r.id } } })
  }
  for (const e of d.eventos) {
    const t = Date.parse(e.starts_at)
    if (t < desde || vistas.has(`evento-${e.id}`)) continue
    filas.push({ t, fila: { clave: `agenda-${e.id}`, icono: 'calendario', texto: e.title, detalle: cuando(e.starts_at), destino: { tab: 'agenda' } } })
  }
  for (const l of d.lanzamientos) {
    if (l.stage === 'publicado' || !l.release_date) continue
    const t = Date.parse(`${l.release_date}T22:00:00Z`)
    if (t < ahora) continue
    filas.push({ t, fila: { clave: `sale-${l.id}`, icono: 'vinilo', texto: `Sale «${l.title}» de ${l.artist}`, detalle: dia(l.release_date), destino: { tab: 'sello' } } })
  }
  return filas.sort((a, b) => a.t - b.t).slice(0, d.max ?? 2).map((x) => x.fila)
}

/** Hora escrita a mano: «19», «19:30», «1930», «7.30», «7h» → «19:00», «19:30», «19:30», «07:30», «07:00». */
export function normalizarHora(texto: string): string | null {
  const t = texto.trim().toLowerCase().replace(/\s*h$/, '').replace(/[.,h]/g, ':')
  let h: number
  let m = 0
  if (/^\d{1,2}$/.test(t)) h = Number(t)
  else if (/^\d{3,4}$/.test(t)) { h = Number(t.slice(0, -2)); m = Number(t.slice(-2)) }
  else if (/^\d{1,2}:\d{1,2}$/.test(t)) { const [a, b] = t.split(':'); h = Number(a); m = Number(b.padEnd(2, '0')) }
  else return null
  if (h > 23 || m > 59) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

// ——— Lo pendiente al abrir la app (D074) ———
export type Pendiente = { kind: 'reunion_votar' | 'reunion_confirmar' | 'comunicado'; ref: string; texto: string; detalle?: string; icono: NombreIcono; boton: string; destino: Destino }
export type ComunicadoR = { id: string; title: string; important: boolean; options: unknown[] | null; deadline: string | null }

/** Lo que hay que responder sí o sí: votar fecha, confirmar asistencia y comunicados importantes sin responder. */
export function pendientesAlAbrir(d: { yo: string; ahora?: number; reuniones: ReunionR[]; votadas: string[]; confirmadas: string[]; comunicados: ComunicadoR[] }): Pendiente[] {
  const ahora = d.ahora ?? Date.now()
  const mias = d.reuniones.filter((r) => citado(r, d.yo) && Date.parse(r.scheduled_at) > ahora - 3 * 3_600_000)
  return [
    ...mias.filter((r) => r.status === 'propuesta' && !d.votadas.includes(r.id)).map((r): Pendiente => ({
      kind: 'reunion_votar', ref: r.id, texto: `Vota qué día te viene para «${r.title}»`, icono: 'voto', boton: 'Votar fecha', destino: { tab: 'reuniones', id: r.id },
    })),
    ...mias.filter((r) => r.status === 'preparada' && !d.confirmadas.includes(r.id) && Date.parse(r.scheduled_at) < ahora + 14 * DIA).map((r): Pendiente => ({
      kind: 'reunion_confirmar', ref: r.id, texto: `Confirma si vas a «${r.title}»`, detalle: cuando(r.scheduled_at), icono: 'mano', boton: 'Confirmar', destino: { tab: 'reuniones', id: r.id },
    })),
    ...d.comunicados.filter((c) => c.important || c.options?.length || c.deadline).map((c): Pendiente => ({
      kind: 'comunicado', ref: c.id, texto: c.title, detalle: c.options?.length ? 'Pide tu respuesta' : c.deadline ? `Antes del ${cuando(c.deadline)}` : 'Importante',
      icono: c.options?.length ? 'nota' : 'ojo', boton: c.options?.length ? 'Responder' : 'Leer', destino: { tab: 'comunicados', id: c.id },
    })),
  ]
}

/** «visto 3 veces · hace 2 h» o «aún no lo ha visto». */
export function textoVisto(v: { times: number; last_at: string } | undefined, ahora = Date.now()): string {
  if (!v) return 'aún no lo ha visto'
  const min = Math.max(0, Math.round((ahora - Date.parse(v.last_at)) / 60_000))
  const hace = min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} d`
  return `visto ${v.times === 1 ? '1 vez' : `${v.times} veces`} · ${hace}`
}
