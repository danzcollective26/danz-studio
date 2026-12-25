// Lo pendiente al abrir la app (D074): votar fecha, confirmar asistencia y comunicados importantes
// salen delante nada más entrar, y queda apuntado que cada uno lo ha visto.
import { useEffect, useRef, useState } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import { useComunicados } from '../useComunicados'
import { pendientesAlAbrir, type Destino, type Pendiente, type ReunionR } from '../domain/resumen'

let cerradoEstaVez = false

export function Pendientes({ member, onIr, onListo }: { member: Member; onIr: (d: Destino) => void; onListo: () => void }) {
  const comunicados = useComunicados()
  const [reuniones, setReuniones] = useState<{ lista: ReunionR[]; votadas: string[]; confirmadas: string[] } | null>(null)
  const [abierto, setAbierto] = useState(!cerradoEstaVez)
  const apuntado = useRef(false)

  useEffect(() => {
    if (!supabase || cerradoEstaVez) return
    void Promise.all([
      supabase.from('studio_meetings').select('id, title, status, scheduled_at, invitees').in('status', ['propuesta', 'preparada']).limit(30),
      supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', member.id),
      supabase.from('studio_meeting_rsvps').select('meeting_id').eq('member_id', member.id),
    ]).then(([r, v, c]) => setReuniones({
      lista: (r.data ?? []) as ReunionR[],
      votadas: ((v.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
      confirmadas: ((c.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id),
    }))
  }, [member.id])

  const cargado = reuniones !== null && !comunicados.cargando
  const sinResponder = comunicados.lista.filter((c) => {
    if (c.author_id === member.id) return false
    const l = comunicados.lecturas.find((x) => x.announcement_id === c.id && x.member_id === member.id)
    return c.options?.length ? l?.answer == null : !l?.read_at
  })
  const lista: Pendiente[] = cargado
    ? pendientesAlAbrir({ yo: member.id, reuniones: reuniones.lista, votadas: reuniones.votadas, confirmadas: reuniones.confirmadas, comunicados: sinResponder })
    : []

  // Queda apuntado que lo ha visto (una vez por apertura).
  useEffect(() => {
    if (!abierto || !cargado || apuntado.current || !lista.length || !supabase) return
    apuntado.current = true
    for (const kind of ['reunion_votar', 'reunion_confirmar', 'comunicado'] as const) {
      const refs = lista.filter((p) => p.kind === kind).map((p) => p.ref)
      if (refs.length) void supabase.rpc('studio_mark_seen', { p_kind: kind, p_refs: refs })
    }
  }, [abierto, cargado, lista])

  // Sin nada pendiente (o ya cerrado), deja paso al resto (p. ej. el aviso de notificaciones).
  useEffect(() => {
    if (!abierto || (cargado && !lista.length)) onListo()
  }, [abierto, cargado, lista.length, onListo])

  if (!abierto || !cargado || !lista.length) return null
  const cerrar = () => { cerradoEstaVez = true; setAbierto(false) }
  const ir = (d: Destino) => { cerrar(); onIr(d) }

  return (
    <div className="pendientes-fondo" role="dialog" aria-modal="true" aria-labelledby="pendientes-titulo">
      <div className="pendientes-caja">
        <p className="eyebrow">Antes de nada</p>
        <h2 id="pendientes-titulo" className="pendientes-titulo">{lista.length === 1 ? 'Tienes 1 cosa por responder' : `Tienes ${lista.length} cosas por responder`}</h2>
        <p className="muted small">Es rápido. Queda apuntado que lo has visto, así nadie se queda sin enterarse.</p>
        <ul className="pendientes-lista">
          {lista.map((p, i) => (
            <li key={`${p.kind}-${p.ref}`} className="pendiente">
              <div className="pendiente-texto"><strong>{p.texto}</strong>{p.detalle && <span>{p.detalle}</span>}</div>
              <button type="button" className={i === 0 ? 'button' : 'button ghost'} onClick={() => ir(p.destino)}><Ic n={p.icono} /> {p.boton}</button>
            </li>
          ))}
        </ul>
        <button type="button" className="button ghost" onClick={cerrar}>Lo hago luego</button>
        <p className="muted small center">Te lo volveré a enseñar la próxima vez que abras la app.</p>
      </div>
    </div>
  )
}
