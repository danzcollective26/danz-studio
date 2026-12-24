// Resumen de Inicio (D073): lo pendiente de cada uno y cómo va el colectivo.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { SinConexion } from '../SinConexion'
import { resumenColectivo, resumenPersonal, type Destino, type EventoR, type IdeaR, type LanzamientoR, type ReunionR } from '../domain/resumen'

type Datos = {
  reuniones: ReunionR[]; votadas: string[]; confirmadas: string[]
  eventos: EventoR[]; misEventos: string[]; ideas: IdeaR[]; lanzamientos: LanzamientoR[]
}
const VACIO: Datos = { reuniones: [], votadas: [], confirmadas: [], eventos: [], misEventos: [], ideas: [], lanzamientos: [] }

function useDatosResumen(memberId: string) {
  const [datos, setDatos] = useState<Datos>(VACIO)
  const [listo, setListo] = useState(false)
  const [error, setError] = useState(false)
  const cargar = useCallback(async () => {
    if (!supabase) return
    const desde = new Date(Date.now() - 3 * 3_600_000).toISOString()
    const hasta = new Date(Date.now() + 14 * 86_400_000).toISOString()
    const [r, v, c, e, me, i, l] = await Promise.all([
      supabase.from('studio_meetings').select('id, title, status, scheduled_at, invitees').in('status', ['propuesta', 'preparada']).limit(30),
      supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', memberId),
      supabase.from('studio_meeting_rsvps').select('meeting_id').eq('member_id', memberId),
      supabase.from('studio_events').select('id, title, starts_at').gte('starts_at', desde).lte('starts_at', hasta).order('starts_at').limit(20),
      supabase.from('studio_event_rsvps').select('event_id').eq('member_id', memberId),
      supabase.from('studio_board_items').select('id, title, board_column, score, created_at').limit(200),
      supabase.from('studio_releases').select('id, title, artist, stage, release_date').limit(100),
    ])
    const fallo = [r, v, c, e, me, i, l].some((x) => x.error)
    setError(fallo)
    if (fallo) return
    setDatos({
      reuniones: (r.data ?? []) as ReunionR[],
      votadas: ((v.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
      confirmadas: ((c.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
      eventos: (e.data ?? []) as EventoR[],
      misEventos: ((me.data ?? []) as { event_id: string }[]).map((x) => x.event_id),
      ideas: (i.data ?? []) as IdeaR[],
      lanzamientos: (l.data ?? []) as LanzamientoR[],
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

export function Resumen({ memberId, comunicados, prestamos, misiones, fallo = false, onReintentar, onIr }: {
  memberId: string
  comunicados: { total: number; importantes: number; primero?: string }
  prestamos: { total: number; vencidos: number; primero?: string }
  misiones: { pendientes: number; primera?: { id: string; title: string } }
  /** Algo de lo que llega de Inicio (comunicados, préstamos) no se ha podido cargar. */
  fallo?: boolean
  onReintentar?: () => void
  onIr: (d: Destino) => void
}) {
  const { datos, listo, error, cargar } = useDatosResumen(memberId)
  const semana = Date.now() + 7 * 86_400_000
  const filas = resumenPersonal({
    yo: memberId, reuniones: datos.reuniones, votadas: datos.votadas, confirmadas: datos.confirmadas,
    comunicados, prestamos, misiones,
    eventosSinResponder: datos.eventos.filter((e) => !datos.misEventos.includes(e.id) && Date.parse(e.starts_at) < semana),
  })
  const cifras = resumenColectivo({ ideas: datos.ideas, eventos: datos.eventos, lanzamientos: datos.lanzamientos })
  const pendientes = filas.filter((f) => !f.clave.startsWith('proxima-')).length

  if (error || fallo) {
    return (
      <section className="resumen" aria-label="Tu resumen">
        <p className="eyebrow">Tu resumen</p>
        <SinConexion onReintentar={() => { void cargar(); onReintentar?.() }} />
      </section>
    )
  }

  return (
    <section className="resumen" aria-label="Tu resumen">
      <div className="resumen-cabeza">
        <p className="eyebrow">Tu resumen</p>
        <strong className="resumen-titulo">{!listo ? 'Mirando qué hay…' : pendientes ? `Tienes ${pendientes} ${pendientes === 1 ? 'cosa pendiente' : 'cosas pendientes'}` : 'Estás al día ✨'}</strong>
      </div>
      {filas.length > 0 && (
        <ul className="resumen-lista">
          {filas.map((f) => (
            <li key={f.clave}>
              <button type="button" className={`resumen-fila${f.urgente ? ' urgente' : ''}`} onClick={() => onIr(f.destino)}>
                <span className="resumen-icono" aria-hidden="true">{f.icono}</span>
                <span className="resumen-texto"><strong>{f.texto}</strong>{f.detalle && <span>{f.detalle}</span>}</span>
                <span className="pista-flecha" aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="eyebrow resumen-sub">El colectivo</p>
      <div className="resumen-cifras">
        {cifras.map((c) => (
          <button key={c.clave} type="button" className={`resumen-cifra${c.numero ? '' : ' cero'}`} onClick={() => onIr(c.destino)}>
            <span className="resumen-numero"><span aria-hidden="true">{c.icono}</span> {c.numero}</span>
            <span className="resumen-etiqueta">{c.etiqueta}</span>
            {c.detalle && <span className="resumen-detalle">{c.detalle}</span>}
          </button>
        ))}
      </div>
    </section>
  )
}
