// Resumen de Inicio (D073): lo pendiente de cada uno y cómo va el colectivo, en una mirada.
// Lógica pura: recibe los datos ya cargados y devuelve las filas a enseñar.

export type Destino = { tab: 'reuniones' | 'comunicados' | 'material' | 'agenda' | 'mesa' | 'sello' | 'mision'; id?: string }
export type Fila = { clave: string; icono: string; texto: string; detalle?: string; urgente?: boolean; destino: Destino }

export type ReunionR = { id: string; title: string; status: string; scheduled_at: string; invitees: string[] | null }
export type EventoR = { id: string; title: string; starts_at: string }
export type IdeaR = { id: string; title: string; board_column: string; score: number | null; created_at: string }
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
  misiones: { pendientes: number; primera?: { id: string; title: string } }
}): Fila[] {
  const ahora = d.ahora ?? Date.now()
  const filas: Fila[] = []
  const mias = d.reuniones.filter((r) => citado(r, d.yo) && Date.parse(r.scheduled_at) > ahora - 3 * 3_600_000)
  for (const r of mias.filter((r) => r.status === 'propuesta' && !d.votadas.includes(r.id))) {
    filas.push({ clave: `votar-${r.id}`, icono: '🗳️', texto: `Vota la fecha de «${r.title}»`, urgente: true, destino: { tab: 'reuniones', id: r.id } })
  }
  for (const r of mias.filter((r) => r.status === 'preparada' && !d.confirmadas.includes(r.id) && Date.parse(r.scheduled_at) < ahora + 14 * DIA)) {
    filas.push({ clave: `confirmar-${r.id}`, icono: '✋', texto: `Confirma si vas a «${r.title}»`, detalle: cuando(r.scheduled_at), urgente: true, destino: { tab: 'reuniones', id: r.id } })
  }
  if (d.comunicados.total) {
    filas.push({
      clave: 'comunicados', icono: d.comunicados.importantes ? '❗' : '📣',
      texto: d.comunicados.total === 1 ? `Comunicado: ${d.comunicados.primero ?? 'sin leer'}` : `${d.comunicados.total} comunicados sin leer`,
      detalle: d.comunicados.importantes ? `${d.comunicados.importantes} importante${d.comunicados.importantes > 1 ? 's' : ''}` : undefined,
      urgente: d.comunicados.importantes > 0, destino: { tab: 'comunicados' },
    })
  }
  if (d.prestamos.total) {
    filas.push({
      clave: 'material', icono: '📦',
      texto: d.prestamos.total === 1 ? `Tienes «${d.prestamos.primero ?? 'material'}»` : `Tienes ${d.prestamos.total} cosas prestadas`,
      detalle: d.prestamos.vencidos ? `${d.prestamos.vencidos} fuera de plazo` : undefined, urgente: d.prestamos.vencidos > 0, destino: { tab: 'material' },
    })
  }
  for (const e of d.eventosSinResponder.slice(0, 2)) {
    filas.push({ clave: `evento-${e.id}`, icono: '📆', texto: `¿Vas a «${e.title}»?`, detalle: cuando(e.starts_at), destino: { tab: 'agenda' } })
  }
  if (d.misiones.pendientes && d.misiones.primera) {
    filas.push({
      clave: 'misiones', icono: '🎯', texto: d.misiones.pendientes === 1 ? `Misión: ${d.misiones.primera.title}` : `${d.misiones.pendientes} misiones pendientes`,
      destino: { tab: 'mision', id: d.misiones.primera.id },
    })
  }
  const proxima = mias.filter((r) => r.status === 'preparada' && d.confirmadas.includes(r.id)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))[0]
  if (proxima) filas.push({ clave: `proxima-${proxima.id}`, icono: '📅', texto: `Próxima reunión: ${proxima.title}`, detalle: cuando(proxima.scheduled_at), destino: { tab: 'reuniones', id: proxima.id } })
  // Lo urgente primero, sin cambiar el orden del resto.
  return [...filas.filter((f) => f.urgente), ...filas.filter((f) => !f.urgente)]
}

export type Cifra = { clave: string; icono: string; numero: number; etiqueta: string; detalle?: string; destino: Destino }

export function resumenColectivo(d: { ahora?: number; ideas: IdeaR[]; eventos: EventoR[]; lanzamientos: LanzamientoR[] }): Cifra[] {
  const ahora = d.ahora ?? Date.now()
  const vivas = d.ideas.filter((i) => i.board_column !== 'aparcadas')
  const nuevas = vivas.filter((i) => Date.parse(i.created_at) > ahora - 7 * DIA)
  const debate = vivas.filter((i) => i.board_column === 'debate')
  const enMarcha = vivas.filter((i) => i.board_column === 'aceptadas')
  const mejor = [...vivas].filter((i) => i.board_column !== 'aceptadas' && i.score).sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0]
  const proximos = d.eventos.filter((e) => Date.parse(e.starts_at) > ahora - 3 * 3_600_000 && Date.parse(e.starts_at) < ahora + 14 * DIA).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const sello = d.lanzamientos.filter((l) => l.stage !== 'publicado')
  const siguiente = sello.filter((l) => l.release_date).sort((a, b) => (a.release_date ?? '').localeCompare(b.release_date ?? ''))[0]
  return [
    { clave: 'nuevas', icono: '💡', numero: nuevas.length, etiqueta: nuevas.length === 1 ? 'idea nueva esta semana' : 'ideas nuevas esta semana', detalle: mejor ? `⭐ ${mejor.title}` : undefined, destino: { tab: 'mesa', id: mejor?.id } },
    { clave: 'debate', icono: '🔥', numero: debate.length, etiqueta: 'en debate', detalle: debate[0]?.title, destino: { tab: 'mesa' } },
    { clave: 'marcha', icono: '🚀', numero: enMarcha.length, etiqueta: enMarcha.length === 1 ? 'proyecto en marcha' : 'proyectos en marcha', detalle: enMarcha[0]?.title, destino: { tab: 'mesa' } },
    { clave: 'sello', icono: '💿', numero: sello.length, etiqueta: sello.length === 1 ? 'lanzamiento en curso' : 'lanzamientos en curso', detalle: siguiente ? `${siguiente.title} · ${dia(siguiente.release_date as string)}` : sello[0] ? `${sello[0].title} (${sello[0].artist})` : undefined, destino: { tab: 'sello' } },
    { clave: 'agenda', icono: '📆', numero: proximos.length, etiqueta: 'en las próximas 2 semanas', detalle: proximos[0] ? `${proximos[0].title} · ${cuando(proximos[0].starts_at)}` : undefined, destino: { tab: 'agenda' } },
  ]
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
export type Pendiente = { kind: 'reunion_votar' | 'reunion_confirmar' | 'comunicado'; ref: string; texto: string; detalle?: string; boton: string; destino: Destino }
export type ComunicadoR = { id: string; title: string; important: boolean; options: unknown[] | null; deadline: string | null }

/** Lo que hay que responder sí o sí: votar fecha, confirmar asistencia y comunicados importantes sin responder. */
export function pendientesAlAbrir(d: { yo: string; ahora?: number; reuniones: ReunionR[]; votadas: string[]; confirmadas: string[]; comunicados: ComunicadoR[] }): Pendiente[] {
  const ahora = d.ahora ?? Date.now()
  const mias = d.reuniones.filter((r) => citado(r, d.yo) && Date.parse(r.scheduled_at) > ahora - 3 * 3_600_000)
  return [
    ...mias.filter((r) => r.status === 'propuesta' && !d.votadas.includes(r.id)).map((r): Pendiente => ({
      kind: 'reunion_votar', ref: r.id, texto: `Vota qué día te viene para «${r.title}»`, boton: '🗳️ Votar fecha', destino: { tab: 'reuniones', id: r.id },
    })),
    ...mias.filter((r) => r.status === 'preparada' && !d.confirmadas.includes(r.id) && Date.parse(r.scheduled_at) < ahora + 14 * DIA).map((r): Pendiente => ({
      kind: 'reunion_confirmar', ref: r.id, texto: `Confirma si vas a «${r.title}»`, detalle: cuando(r.scheduled_at), boton: '✋ Confirmar', destino: { tab: 'reuniones', id: r.id },
    })),
    ...d.comunicados.filter((c) => c.important || c.options?.length || c.deadline).map((c): Pendiente => ({
      kind: 'comunicado', ref: c.id, texto: c.title, detalle: c.options?.length ? 'Pide tu respuesta' : c.deadline ? `Antes del ${cuando(c.deadline)}` : 'Importante',
      boton: c.options?.length ? '📝 Responder' : '👀 Leer', destino: { tab: 'comunicados', id: c.id },
    })),
  ]
}

/** «👀 Visto 3 veces · hace 2 h» o «🙈 Aún no lo ha visto». */
export function textoVisto(v: { times: number; last_at: string } | undefined, ahora = Date.now()): string {
  if (!v) return '🙈 aún no lo ha visto'
  const min = Math.max(0, Math.round((ahora - Date.parse(v.last_at)) / 60_000))
  const hace = min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} d`
  return `👀 visto ${v.times === 1 ? '1 vez' : `${v.times} veces`} · ${hace}`
}
