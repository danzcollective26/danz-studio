// Lo que sale de DANZ Studio hacia la app pública (D090). Contrato v1: ver supabase/functions/studio-nights
// en danzcollective26/danzcollectiveapp. Lógica pura, probada en tests/noches.test.ts.
export type BoloPublicado = { id: string; title: string; starts_at: string; ends_at: string | null; place: string | null; all_day: boolean }
export const MAX_BOLOS = 500

/** Se copian solo estos campos: las notas, quién lo apuntó y quién va nunca salen del estudio. */
export function envioNoches(bolos: BoloPublicado[]): { version: 1; nights: BoloPublicado[] } {
  return { version: 1, nights: bolos.map(({ id, title, starts_at, ends_at, place, all_day }) => ({ id, title, starts_at, ends_at, place, all_day })) }
}

/** Comparación de secretos sin filtrar por tiempos. */
export function mismoSecreto(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
