// Resumen de Inicio (D073): lo pendiente de cada uno y lo próximo del colectivo.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../supabase'
import { SinConexion } from '../SinConexion'
import { Ic } from '../brand/Ic'
import { hoyMadrid } from '../domain/material'
import { loProximo, resumenPersonal, type Destino, type EventoR, type Fila, type IdeaR, type LanzamientoR, type ReunionR } from '../domain/resumen'

type Datos = {
  reuniones: ReunionR[]; votadas: string[]; confirmadas: string[]
  eventos: EventoR[]; misEventos: string[]; lanzamientos: LanzamientoR[]; porDecidir: IdeaR[]
}
const VACIO: Datos = { reuniones: [], votadas: [], confirmadas: [], eventos: [], misEventos: [], lanzamientos: [], porDecidir: [] }

function useDatosResumen(memberId: string) {
  const [datos, setDatos] = useState<Datos>(VACIO)
  const [listo, setListo] = useState(false)
  const [error, setError] = useState(false)
  const cargar = useCallback(async () => {
    if (!supabase) return
    const desde = new Date(Date.now() - 3 * 3_600_000).toISOString()
    const hasta = new Date(Date.now() + 14 * 86_400_000).toISOString()
    const [r, v, c, e, me, l, i] = await Promise.all([
      supabase.from('studio_meetings').select('id, title, status, scheduled_at, invitees').in('status', ['propuesta', 'preparada']).limit(30),
      supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', memberId),
      supabase.from('studio_meeting_rsvps').select('meeting_id').eq('member_id', memberId),
      supabase.from('studio_events').select('id, title, starts_at').gte('starts_at', desde).lte('starts_at', hasta).order('starts_at').limit(20),
      supabase.from('studio_event_rsvps').select('event_id').eq('member_id', memberId),
      supabase.from('studio_releases').select('id, title, artist, stage, release_date').neq('stage', 'publicado').limit(100),
      supabase.from('studio_board_items').select('id, title, decide_by').in('board_column', ['nuevas', 'debate']).lte('decide_by', hoyMadrid()).order('decide_by').limit(20),
    ])
    const fallo = [r, v, c, e, me, l, i].some((x) => x.error)
    setError(fallo)
    if (fallo) return
    setDatos({
      reuniones: (r.data ?? []) as ReunionR[],
      votadas: ((v.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
      confirmadas: ((c.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
      eventos: (e.data ?? []) as EventoR[],
      misEventos: ((me.data ?? []) as { event_id: string }[]).map((x) => x.event_id),
      lanzamientos: (l.data ?? []) as LanzamientoR[],
      porDecidir: (i.data ?? []) as IdeaR[],
    })
    setListo(true)
  }, [memberId])
  useEffect(() => {
    void cargar()
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])
  return { datos, listo, error, cargar }
}

const MAX_PENDIENTES = 3

function Filas({ filas, onIr }: { filas: Fila[]; onIr: (d: Destino) => void }) {
  return (
    <ul className="resumen-lista">
      {filas.map((f) => (
        <li key={f.clave}>
          <button type="button" className={`resumen-fila${f.urgente ? ' urgente' : ''}`} onClick={() => onIr(f.destino)}>
            <Ic n={f.icono} className="resumen-icono" />
            <span className="resumen-texto"><strong>{f.texto}</strong>{f.detalle && <span>{f.detalle}</span>}</span>
            <span className="pista-flecha" aria-hidden="true">›</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Lo pendiente, el botón de apuntar (`children`) y lo próximo: todo en una pantalla (D085). */
export function Resumen({ memberId, comunicados, prestamos, tareas, misiones, fallo = false, onReintentar, onIr, children }: {
  memberId: string
  comunicados: { total: number; importantes: number; primero?: string }
  prestamos: { total: number; vencidos: number; primero?: string }
  tareas: { total: number; urgentes: number; primera?: string; plazo?: string }
  misiones: { pendientes: number; primera?: { id: string; title: string } }
  /** Algo de lo que llega de Inicio (comunicados, préstamos) no se ha podido cargar. */
  fallo?: boolean
  onReintentar?: () => void
  onIr: (d: Destino) => void
  children: ReactNode
}) {
  const { datos, listo, error, cargar } = useDatosResumen(memberId)
  const [todo, setTodo] = useState(false)
  if (error || fallo) {
    return <>
      <SinConexion onReintentar={() => { void cargar(); onReintentar?.() }} />
      {children}
    </>
  }

  const semana = Date.now() + 7 * 86_400_000
  const filas = resumenPersonal({
    yo: memberId, reuniones: datos.reuniones, votadas: datos.votadas, confirmadas: datos.confirmadas,
    comunicados, prestamos, tareas, misiones, porDecidir: datos.porDecidir,
    eventosSinResponder: datos.eventos.filter((e) => !datos.misEventos.includes(e.id) && Date.parse(e.starts_at) < semana),
  })
  const visibles = todo ? filas : filas.slice(0, MAX_PENDIENTES)
  const proximo = loProximo({ yo: memberId, reuniones: datos.reuniones, eventos: datos.eventos, lanzamientos: datos.lanzamientos, yaVistas: visibles })

  return (
    <>
      <section className="resumen" aria-label="Lo que tienes pendiente">
        <h2 className="resumen-titulo">{!listo ? 'Mirando qué hay…' : filas.length ? `Tienes ${filas.length} ${filas.length === 1 ? 'cosa pendiente' : 'cosas pendientes'}` : 'Estás al día'}</h2>
        {filas.length > 0 && <Filas filas={visibles} onIr={onIr} />}
        {filas.length > MAX_PENDIENTES && (
          <button type="button" className="ver-todo" aria-expanded={todo} onClick={() => setTodo((v) => !v)}>{todo ? 'Ver menos' : `Ver ${filas.length - MAX_PENDIENTES} más`}</button>
        )}
      </section>
      {children}
      {proximo.length > 0 && (
        <section className="resumen" aria-label="Lo próximo">
          <h2 className="resumen-titulo">Lo próximo</h2>
          <Filas filas={proximo} onIr={onIr} />
        </section>
      )}
    </>
  )
}
