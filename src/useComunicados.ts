import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Lectura } from './domain/comunicados'

export type Comunicado = { id: string; author_id: string; title: string; body: string; important: boolean; created_at: string; options: string[] | null; deadline: string | null; penalty: boolean }
type MiembroBreve = { id: string; display_name: string }

/** Todo lo necesario para comunicados: lista, lecturas y miembros. */
export function useComunicados(activo = true) {
  const [lista, setLista] = useState<Comunicado[]>([])
  const [lecturas, setLecturas] = useState<Lectura[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)
  const recargar = useCallback(async () => {
    if (!supabase || !activo) return
    const [c, l, m] = await Promise.all([
      supabase.from('studio_announcements').select('id, author_id, title, body, important, created_at, options, deadline, penalty').order('created_at', { ascending: false }).limit(50),
      supabase.from('studio_announcement_reads').select('announcement_id, member_id, opened_at, read_at, answer').limit(1000),
      supabase.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name'),
    ])
    const fallo = Boolean(c.error || l.error || m.error)
    setError(fallo)
    if (fallo) { setCargando(false); return }
    setLista((c.data ?? []) as Comunicado[])
    setLecturas((l.data ?? []) as Lectura[])
    setMiembros((m.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [activo])
  useEffect(() => { void recargar() }, [recargar])
  const nombre = useCallback((id: string) => miembros.find((m) => m.id === id)?.display_name ?? 'Alguien', [miembros])
  return { lista, lecturas, miembros, cargando, error, recargar, nombre }
}
