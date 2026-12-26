import { supabase } from './supabase'

export type EventoNuevo = { title: string; kind: string; starts_at: string; ends_at: string | null; all_day: boolean; place: string | null; notes: string | null }

/** Apunta un evento en la Agenda. Quien lo apunta, va; y los bolos avisan a los administradores (D090). */
export async function crearEvento(fila: EventoNuevo, memberId: string): Promise<string | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('studio_events').insert({ ...fila, created_by: memberId }).select('id').single()
  if (error || !data) return null
  if (fila.kind === 'bolo') void supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'bolo', id: data.id } }).catch(() => null)
  await supabase.from('studio_event_rsvps').insert({ event_id: data.id, member_id: memberId, answer: 'voy' })
  return data.id as string
}
