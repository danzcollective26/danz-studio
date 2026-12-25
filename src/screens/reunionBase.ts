// Lo común de las pantallas de Reuniones: tipos, datos y avisos.
import { useCallback, useEffect, useState } from 'react'
import { supabase, type Member } from '../supabase'
import { type NombreIcono } from '../brand/Ic'
import { type Acuerdo, type Asistencia, type Opcion, type Presencia, type Punto, type Reunion, type Voto } from '../domain/reuniones'

export type MiembroBreve = { id: string; display_name: string }
export type Visto = { member_id: string; kind: string; times: number; last_at: string }
export type Idea = { id: string; title: string; board_column: string }
export type Vista = { tipo: 'lista' } | { tipo: 'proponer' } | { tipo: 'reunion'; id: string }
export type EnVivo = { id: string; point_id: string | null; member_id: string; kind: 'comentario' | 'acuerdo' | 'desacuerdo' | 'mano' | 'duda'; body: string | null; resolved_at: string | null; created_at: string }

export const COLUMNA: Record<string, string> = { nuevas: 'Nueva', debate: 'En debate', aceptadas: 'Aceptada', aparcadas: 'Aparcada' }
export const RESPUESTAS: { id: Voto['answer']; icono: NombreIcono; label: string }[] = [
  { id: 'si', icono: 'check', label: 'Me viene bien' },
  { id: 'quizas', icono: 'quizas', label: 'Si hace falta' },
  { id: 'no', icono: 'cruz', label: 'No puedo' },
]
export const REACCIONES: { id: EnVivo['kind']; icono: NombreIcono; label: string }[] = [
  { id: 'acuerdo', icono: 'check', label: 'De acuerdo' },
  { id: 'desacuerdo', icono: 'cruz', label: 'En contra' },
  { id: 'mano', icono: 'mano', label: 'Quiero hablar' },
  { id: 'duda', icono: 'duda', label: 'Tengo una duda' },
]
export const ICONO_VIVO: Record<EnVivo['kind'], NombreIcono> = { comentario: 'bocadillo', acuerdo: 'check', desacuerdo: 'cruz', mano: 'mano', duda: 'duda' }

/** Aviso al móvil del resto del colectivo (la función comprueba que te toca a ti avisar). */
export function avisar(tipo: 'propuesta' | 'fijada' | 'empieza', id: string) {
  void supabase?.functions.invoke('avisos', { method: 'POST', body: { accion: 'reunion', tipo, id } }).catch(() => null)
}

export function useBase() {
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [ideas, setIdeas] = useState<Idea[]>([])
  useEffect(() => {
    if (!supabase) return
    void Promise.all([
      supabase.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name'),
      supabase.from('studio_board_items').select('id, title, board_column').in('board_column', ['debate', 'nuevas', 'aceptadas']).order('updated_at', { ascending: false }).limit(40),
    ]).then(([m, i]) => {
      setMiembros((m.data ?? []) as MiembroBreve[])
      setIdeas((i.data ?? []) as Idea[])
    })
  }, [])
  const nombre = useCallback((id: string) => miembros.find((m) => m.id === id)?.display_name ?? 'Alguien', [miembros])
  return { miembros, ideas, nombre }
}

export type Base = ReturnType<typeof useBase>

export function useReunion(id: string) {
  const [reunion, setReunion] = useState<Reunion | null>(null)
  const [puntos, setPuntos] = useState<Punto[]>([])
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([])
  const [opciones, setOpciones] = useState<Opcion[]>([])
  const [votos, setVotos] = useState<Voto[]>([])
  const [presencias, setPresencias] = useState<Presencia[]>([])
  const [vivo, setVivo] = useState<EnVivo[]>([])
  const [asistencia, setAsistencia] = useState<Asistencia[]>([])
  const [vistos, setVistos] = useState<Visto[]>([])
  const recargar = useCallback(async () => {
    if (!supabase) return
    const [r, p, a, o, v, pr, l, rs, vs] = await Promise.all([
      supabase.from('studio_meetings').select('*').eq('id', id).maybeSingle(),
      supabase.from('studio_meeting_points').select('id, position, title, minutes, status, outcome, started_at, ended_at, board_item_id').eq('meeting_id', id).order('position'),
      supabase.from('studio_meeting_actions').select('id, point_id, text, owner_member_id, due_on').eq('meeting_id', id).order('created_at'),
      supabase.from('studio_meeting_options').select('id, starts_at').eq('meeting_id', id).order('starts_at'),
      supabase.from('studio_meeting_votes').select('option_id, member_id, answer').eq('meeting_id', id),
      supabase.from('studio_meeting_presence').select('member_id, place, last_seen').eq('meeting_id', id),
      supabase.from('studio_meeting_live').select('id, point_id, member_id, kind, body, resolved_at, created_at').eq('meeting_id', id).order('created_at', { ascending: false }).limit(80),
      supabase.from('studio_meeting_rsvps').select('member_id, answer, auto').eq('meeting_id', id),
      supabase.from('studio_seen').select('member_id, kind, times, last_at').eq('ref_id', id),
    ])
    setVistos((vs.data ?? []) as Visto[])
    setAsistencia((rs.data ?? []) as Asistencia[])
    setReunion((r.data ?? null) as Reunion | null)
    setPuntos((p.data ?? []) as Punto[])
    setAcuerdos((a.data ?? []) as Acuerdo[])
    setOpciones((o.data ?? []) as Opcion[])
    setVotos((v.data ?? []) as Voto[])
    setPresencias((pr.data ?? []) as Presencia[])
    setVivo((l.data ?? []) as EnVivo[])
  }, [id])
  useEffect(() => { void recargar() }, [recargar])
  // En directo, cada móvil se pone al día solo; votando, un poco más despacio.
  useEffect(() => {
    if (reunion?.status !== 'en_curso' && reunion?.status !== 'propuesta') return
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, reunion.status === 'en_curso' ? 5000 : 20000)
    return () => window.clearInterval(t)
  }, [reunion?.status, recargar])
  return { reunion, puntos, acuerdos, opciones, votos, presencias, vivo, asistencia, vistos, recargar }
}

export type DetalleProps = {
  member: Member
  base: Base
  datos: ReturnType<typeof useReunion> & { reunion: Reunion }
  onVolver: () => void
  error: string | null
  setError: (e: string | null) => void
}

export const puedeGestionar = (reunion: Reunion, member: Member) => reunion.created_by === member.id || member.role === 'admin'
