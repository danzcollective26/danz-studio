// Fecha para decidir una idea (D088). Lógica pura, probada en tests/ideas.test.ts.
import { diasEntre } from './material.ts'

export type IdeaPlazo = { board_column: string; decide_by: string | null }
/** Solo tiene sentido poner fecha a lo que aún no está decidido. */
export const sinDecidir = (columna: string) => columna === 'nuevas' || columna === 'debate'

export const PLAZOS_DECIDIR = [
  { dias: 3, label: '3 días' },
  { dias: 7, label: '1 semana' },
  { dias: 14, label: '2 semanas' },
] as const

/** «Decidid antes del vie, 2 ene», «Se decide hoy» o «Toca decidir ya». */
export function textoDecidir(idea: IdeaPlazo, hoy: string): { texto: string; toca: boolean } | null {
  if (!idea.decide_by || !sinDecidir(idea.board_column)) return null
  const dias = diasEntre(hoy, idea.decide_by)
  if (dias < 0) return { texto: 'Toca decidir ya', toca: true }
  if (dias === 0) return { texto: 'Se decide hoy', toca: true }
  if (dias === 1) return { texto: 'Se decide mañana', toca: false }
  const fecha = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${idea.decide_by}T12:00:00Z`))
  return { texto: `Se decide el ${fecha}`, toca: false }
}

/** Las que vencen antes, primero; las que no tienen fecha conservan su orden, detrás. */
export function primeroLasQueVencen<T extends IdeaPlazo>(ideas: T[]): T[] {
  const clave = (i: T) => (i.decide_by && sinDecidir(i.board_column) ? i.decide_by : '9999')
  return [...ideas].sort((a, b) => clave(a).localeCompare(clave(b)))
}
