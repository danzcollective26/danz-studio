import { createClient } from '@supabase/supabase-js'
import { supabaseConfig } from './config'

// Cliente del navegador con clave publishable. Los permisos los impone la base de datos (RLS).
export const supabase = supabaseConfig
  ? createClient(supabaseConfig.url, supabaseConfig.key, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  })
  : null

export type Member = { id: string; display_name: string; role: 'admin' | 'member' | 'vip'; areas: string[] }

/** Miembro vinculado a la sesión actual, o null si la cuenta aún no ha canjeado una invitación. */
export async function loadCurrentMember(): Promise<Member | null> {
  if (!supabase) return null
  const { data: memberId, error } = await supabase.rpc('studio_current_member')
  if (error) throw error
  if (!memberId) return null
  const { data, error: readError } = await supabase
    .from('studio_members')
    .select('id, display_name, role, areas')
    .eq('id', memberId)
    .maybeSingle()
  if (readError) throw readError
  return (data as Member | null) ?? null
}

/** Mensajes de error comprensibles a partir de códigos conocidos. */
export function friendlyError(error: unknown): string {
  const message = (error as { message?: string } | null)?.message ?? ''
  if (message.includes('invalid_invitation')) return 'Ese código no es válido o ha caducado. Revisa que esté bien escrito o pide uno nuevo a Cosa.'
  if (message.includes('already_linked')) return 'Esta cuenta ya está vinculada a un miembro.'
  if (message.includes('max_logins')) return 'Ya has entrado en tres móviles. Pide a Cosa que los libere y te dé un código nuevo.'
  if (message.toLowerCase().includes('rate limit')) return 'Demasiados intentos seguidos. Espera un poco.'
  if (message.toLowerCase().includes('token')) return 'El código no es correcto o ha caducado.'
  return 'Algo ha fallado. Inténtalo de nuevo.'
}
