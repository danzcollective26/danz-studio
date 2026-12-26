import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useFotos } from './useFotos'
import { PUNTOS_INICIALES } from './domain/material'

export type Item = {
  id: string
  name: string
  category: string
  description: string | null
  location: string | null
  owner_member_id: string | null
  status: 'disponible' | 'prestado' | 'reparacion' | 'baja'
  consumable: boolean
  quantity: number | null
  unit: string | null
  created_by: string | null
  has_photo: boolean
  updated_at: string
}
export type Prestamo = {
  id: string
  item_id: string
  member_id: string
  reason: string
  taken_at: string
  due_on: string
  extensions: number
  returned_at: string | null
  return_note: string | null
}
export type Movimiento = { id: string; item_id: string; member_id: string; amount: number; reason: string; created_at: string }
export type EventoConfianza = { id: string; member_id: string; points: number; kind: string; reason: string; created_at: string }
export type MiembroBreve = { id: string; display_name: string }

/** Todo lo de Material de una vez: es poco y así la pantalla responde al instante. */
export function useMaterial(memberId: string | null) {
  const [items, setItems] = useState<Item[]>([])
  const [prestamos, setPrestamos] = useState<Prestamo[]>([])
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [eventos, setEventos] = useState<EventoConfianza[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)

  const recargar = useCallback(async () => {
    if (!supabase || !memberId) return
    const [i, p, m, e, g] = await Promise.all([
      supabase.from('studio_items').select('id, name, category, description, location, owner_member_id, status, consumable, quantity, unit, created_by, has_photo, updated_at').neq('status', 'baja').order('name'),
      supabase.from('studio_loans').select('id, item_id, member_id, reason, taken_at, due_on, extensions, returned_at, return_note').order('taken_at', { ascending: false }).limit(300),
      supabase.from('studio_stock_moves').select('id, item_id, member_id, amount, reason, created_at').order('created_at', { ascending: false }).limit(200),
      supabase.from('studio_trust_events').select('id, member_id, points, kind, reason, created_at').order('created_at', { ascending: false }).limit(500),
      supabase.from('studio_members').select('id, display_name').eq('active', true).order('display_name'),
    ])
    const fallo = Boolean(i.error || p.error || m.error || e.error || g.error)
    setError(fallo)
    if (fallo) { setCargando(false); return }
    setItems((i.data ?? []) as Item[])
    setPrestamos((p.data ?? []) as Prestamo[])
    setMovimientos((m.data ?? []) as Movimiento[])
    setEventos((e.data ?? []) as EventoConfianza[])
    setMiembros((g.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [memberId])

  useEffect(() => { void recargar() }, [recargar])

  const fotoDe = useFotos('studio_items', items)
  const puntosDe = useCallback((id: string) => PUNTOS_INICIALES + eventos.filter((e) => e.member_id === id).reduce((s, e) => s + e.points, 0), [eventos])
  const nombreDe = useCallback((id: string | null) => miembros.find((m) => m.id === id)?.display_name ?? 'Alguien', [miembros])
  const abiertos = prestamos.filter((p) => !p.returned_at)

  return { items, prestamos, abiertos, movimientos, eventos, miembros, cargando, error, recargar, puntosDe, nombreDe, fotoDe }
}
