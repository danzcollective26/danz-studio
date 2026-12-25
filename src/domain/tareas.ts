// Tareas del colectivo (D086): orden, plazos y textos. Lógica pura, probada en tests/tareas.test.ts.
export type TareaC = {
  id: string; title: string; owner_member_id: string | null; due_on: string | null; done_at: string | null; done_by: string | null
  meeting_id: string | null; source: 'persona' | 'acuerdo' | 'acta' | 'idea'; created_by: string | null; created_at: string
}
export type FiltroTareas = 'mias' | 'todas' | 'sin'

const DIA = 86_400_000
const dias = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / DIA)

export type PlazoTarea = 'tarde' | 'hoy' | 'pronto' | 'luego' | 'sin'
export function plazoTarea(due: string | null, hoy: string): PlazoTarea {
  if (!due) return 'sin'
  const n = dias(hoy, due)
  return n < 0 ? 'tarde' : n === 0 ? 'hoy' : n <= 7 ? 'pronto' : 'luego'
}

/** «Hoy», «Mañana», «viernes», «12 ene» o «Era para el 3 ene». */
export function textoPlazoTarea(due: string | null, hoy: string): string {
  if (!due) return 'Sin fecha'
  const n = dias(hoy, due)
  const fecha = new Date(`${due}T12:00:00Z`)
  const corta = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(fecha)
  if (n < 0) return n === -1 ? 'Era para ayer' : `Era para el ${corta}`
  if (n === 0) return 'Hoy'
  if (n === 1) return 'Mañana'
  if (n < 7) return new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(fecha)
  return corta
}

/** Las abiertas del filtro: primero las que vencen antes y al final las que no tienen fecha. */
export function abiertas(lista: TareaC[], filtro: FiltroTareas, yo: string): TareaC[] {
  return lista
    .filter((t) => !t.done_at && (filtro === 'todas' || (filtro === 'mias' ? t.owner_member_id === yo : !t.owner_member_id)))
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.created_at.localeCompare(b.created_at))
}

/** Las terminadas en los últimos 7 días, la más reciente primero. */
export function hechasHacePoco(lista: TareaC[], filtro: FiltroTareas, yo: string, ahora = Date.now()): TareaC[] {
  return lista
    .filter((t) => t.done_at && Date.parse(t.done_at) > ahora - 7 * DIA && (filtro === 'todas' || (filtro === 'mias' ? t.owner_member_id === yo || t.done_by === yo : !t.owner_member_id)))
    .sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
}

/** Lo que va en Inicio: cuántas tengo, si hay alguna para hoy o atrasada, y la primera. */
export function resumenTareas(lista: Pick<TareaC, 'title' | 'due_on'>[], hoy: string): { total: number; urgentes: number; primera?: string; plazo?: string } {
  const orden = [...lista].sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'))
  const urgentes = orden.filter((t) => ['tarde', 'hoy'].includes(plazoTarea(t.due_on, hoy))).length
  return { total: orden.length, urgentes, primera: orden[0]?.title, plazo: orden[0]?.due_on ? textoPlazoTarea(orden[0].due_on, hoy) : undefined }
}
