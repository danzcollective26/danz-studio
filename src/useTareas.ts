import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { TareaC } from './domain/tareas'

const CAMPOS = 'id, title, owner_member_id, due_on, done_at, done_by, meeting_id, source, created_by, created_at'

/** Tareas del colectivo (D086): las abiertas y las terminadas hace poco. Con `reunion`, solo las de esa reunión. */
export function useTareas(reunion?: string) {
  const [lista, setLista] = useState<TareaC[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)
  const recargar = useCallback(async () => {
    if (!supabase) return
    const consulta = supabase.from('studio_shared_tasks').select(CAMPOS)
    const { data, error: fallo } = await (reunion
      ? consulta.eq('meeting_id', reunion)
      : consulta.or(`done_at.is.null,done_at.gte.${new Date(Date.now() - 7 * 86_400_000).toISOString()}`)
    ).order('created_at').limit(500)
    setError(Boolean(fallo))
    if (!fallo) setLista((data ?? []) as TareaC[])
    setCargando(false)
  }, [reunion])
  useEffect(() => {
    void recargar()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [recargar])

  /** Cambia una tarea; devuelve false si no se ha podido. */
  const cambiar = useCallback(async (id: string, cambios: Partial<Pick<TareaC, 'title' | 'owner_member_id' | 'due_on' | 'done_at'>>) => {
    if (!supabase) return false
    const { error: fallo } = await supabase.from('studio_shared_tasks').update(cambios).eq('id', id)
    await recargar()
    return !fallo
  }, [recargar])

  return { lista, cargando, error, recargar, cambiar }
}
