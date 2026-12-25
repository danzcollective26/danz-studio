// La ficha de la reunión que te espera, para Inicio y la Mesa.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Ic } from '../brand/Ic'
import { diaLargo, hora, estaCitado, quienEsta, type Presencia } from '../domain/reuniones'

type Viva = { id: string; title: string; status: 'propuesta' | 'en_curso' | 'preparada'; scheduled_at: string; mode: string | null; place: string | null; current_point: string | null; votado: boolean; estudio: number; casa: number; punto: string | null }

/** La reunión en directo (o la que espera tu voto), para enseñarla arriba en la Mesa e Inicio. */
export function useReunionViva(memberId: string) {
  const [viva, setViva] = useState<Viva | null>(null)
  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('studio_meetings').select('id, title, status, scheduled_at, mode, place, current_point, invitees')
      .in('status', ['en_curso', 'propuesta', 'preparada']).order('status').order('created_at', { ascending: false }).limit(15)
    // Las fichas de «confirma» y «vota» solo salen a los citados; la de «en directo», a todos.
    const todas = (data ?? []) as (Omit<Viva, 'votado' | 'estudio' | 'casa' | 'punto'> & { invitees: string[] | null })[]
    const lista = todas.filter((r) => r.status === 'en_curso' || estaCitado(r, memberId))
    const enCurso = lista.find((r) => r.status === 'en_curso')
    if (enCurso) {
      const [pr, pt] = await Promise.all([
        supabase.from('studio_meeting_presence').select('member_id, place, last_seen').eq('meeting_id', enCurso.id),
        enCurso.current_point ? supabase.from('studio_meeting_points').select('title').eq('id', enCurso.current_point).maybeSingle() : Promise.resolve({ data: null }),
      ])
      const q = quienEsta((pr.data ?? []) as Presencia[])
      setViva({ ...enCurso, votado: true, estudio: q.estudio.length, casa: q.casa.length, punto: (pt.data as { title?: string } | null)?.title ?? null })
      return
    }
    // Reuniones con fecha (próximas 2 semanas) sin tu confirmación, y luego las que esperan tu voto.
    const conFecha = lista.filter((r) => r.status === 'preparada' && Date.parse(r.scheduled_at) > Date.now() - 3_600_000 && Date.parse(r.scheduled_at) < Date.now() + 14 * 86_400_000)
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    if (conFecha.length) {
      const { data: confirmadas } = await supabase.from('studio_meeting_rsvps').select('meeting_id').eq('member_id', memberId).in('meeting_id', conFecha.map((p) => p.id))
      const hechas = new Set(((confirmadas ?? []) as { meeting_id: string }[]).map((v) => v.meeting_id))
      const sinConfirmar = conFecha.find((p) => !hechas.has(p.id))
      if (sinConfirmar) { setViva({ ...sinConfirmar, votado: true, estudio: 0, casa: 0, punto: null }); return }
    }
    const propuestas = lista.filter((r) => r.status === 'propuesta')
    if (!propuestas.length) { setViva(null); return }
    const { data: mios } = await supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', memberId).in('meeting_id', propuestas.map((p) => p.id))
    const votadas = new Set(((mios ?? []) as { meeting_id: string }[]).map((v) => v.meeting_id))
    const pendiente = propuestas.find((p) => !votadas.has(p.id))
    setViva(pendiente ? { ...pendiente, votado: false, estudio: 0, casa: 0, punto: null } : null)
  }, [memberId])
  useEffect(() => {
    void cargar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void cargar() }, 30000)
    return () => window.clearInterval(t)
  }, [cargar])
  return viva
}

export function FichaReunion({ viva, onAbrir }: { viva: Viva; onAbrir: (id: string) => void }) {
  if (viva.status === 'en_curso') {
    return (
      <button type="button" className="ficha-reunion en-directo" onClick={() => onAbrir(viva.id)}>
        <span className="ficha-reunion-cabeza"><span className="reunion-luz" aria-hidden="true" /> EN DIRECTO</span>
        <strong className="ficha-reunion-titulo">{viva.title}</strong>
        {viva.punto && <span className="ficha-reunion-punto">Ahora: {viva.punto}</span>}
        <span className="ficha-reunion-pie">
          {viva.mode !== 'online' && <span><Ic n="edificio" /> {viva.estudio} en el estudio</span>}
          <span><Ic n="casa" /> {viva.casa} desde casa</span>
          <span className="ficha-reunion-entrar">Entrar ›</span>
        </span>
      </button>
    )
  }
  if (viva.status === 'preparada') {
    return (
      <button type="button" className="ficha-reunion confirmar" onClick={() => onAbrir(viva.id)}>
        <span className="ficha-reunion-cabeza"><Ic n="mano" /> CONFIRMA TU ASISTENCIA</span>
        <strong className="ficha-reunion-titulo">{viva.title}</strong>
        <span className="ficha-reunion-pie"><span>{diaLargo(viva.scheduled_at)} · {hora(viva.scheduled_at)}</span><span className="ficha-reunion-entrar">¿Vienes? ›</span></span>
      </button>
    )
  }
  return (
    <button type="button" className="ficha-reunion votar" onClick={() => onAbrir(viva.id)}>
      <span className="ficha-reunion-cabeza"><Ic n="calendario" /> FALTA TU VOTO</span>
      <strong className="ficha-reunion-titulo">{viva.title}</strong>
      <span className="ficha-reunion-pie"><span>¿Qué día te viene bien?</span><span className="ficha-reunion-entrar">Votar ›</span></span>
    </button>
  )
}
