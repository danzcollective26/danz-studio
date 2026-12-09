import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { estadoDe, haceCuanto, resumenLectura, type EstadoLectura, type Lectura } from '../domain/comunicados'
import { IconoCheck, IconoPluma } from '../brand/Iconos'

export type Comunicado = { id: string; author_id: string; title: string; body: string; important: boolean; created_at: string }
type MiembroBreve = { id: string; display_name: string }

/** Todo lo necesario para comunicados: lista, lecturas y miembros. */
export function useComunicados(activo = true) {
  const [lista, setLista] = useState<Comunicado[]>([])
  const [lecturas, setLecturas] = useState<Lectura[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const recargar = useCallback(async () => {
    if (!supabase || !activo) return
    const [c, l, m] = await Promise.all([
      supabase.from('studio_announcements').select('id, author_id, title, body, important, created_at').order('created_at', { ascending: false }).limit(50),
      supabase.from('studio_announcement_reads').select('announcement_id, member_id, opened_at, read_at').limit(1000),
      supabase.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name'),
    ])
    setLista((c.data ?? []) as Comunicado[])
    setLecturas((l.data ?? []) as Lectura[])
    setMiembros((m.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [activo])
  useEffect(() => { void recargar() }, [recargar])
  const nombre = useCallback((id: string) => miembros.find((m) => m.id === id)?.display_name ?? 'Alguien', [miembros])
  return { lista, lecturas, miembros, cargando, recargar, nombre }
}

const CHECKS: Record<EstadoLectura, { marca: string; texto: string }> = {
  enviado: { marca: '✓', texto: 'Enviado' },
  abierto: { marca: '✓✓', texto: 'Abierto' },
  leido: { marca: '✓✓', texto: 'Leído' },
}

export function Comunicados({ member, inicial, onVolver }: { member: Member; inicial: string | null; onVolver: () => void }) {
  const datos = useComunicados()
  const [abierto, setAbierto] = useState<string | null>(inicial)
  const [escribiendo, setEscribiendo] = useState(false)

  if (escribiendo) return <Nuevo member={member} onListo={(id) => { setEscribiendo(false); void datos.recargar(); if (id) setAbierto(id) }} />
  const actual = datos.lista.find((c) => c.id === abierto)
  if (actual) return <Detalle comunicado={actual} member={member} datos={datos} onVolver={() => { setAbierto(null); void datos.recargar() }} />

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">Para todo el colectivo</p>
        <h1 className="titulo-grande">Comunicados</h1>
      </header>
      <button type="button" className="button" onClick={() => setEscribiendo(true)}>+ Enviar un comunicado</button>
      {datos.cargando && <p className="muted">Cargando…</p>}
      {!datos.cargando && datos.lista.length === 0 && (
        <div className="card">
          <p className="muted">Aquí llegan los avisos importantes para todos: cambios de llaves, fechas, normas del estudio… Cada uno ve si lo has abierto y lo ha leído, y le llega un aviso al móvil.</p>
        </div>
      )}
      <ul className="comunicados">
        {datos.lista.map((c) => {
          const mio = c.author_id === member.id
          const estado = estadoDe(datos.lecturas, c.id, member.id)
          const r = resumenLectura(datos.lecturas, c.id, datos.miembros.map((m) => m.id), c.author_id)
          return (
            <li key={c.id}>
              <button type="button" className={`comunicado-fila${c.important ? ' importante' : ''}${!mio && estado !== 'leido' ? ' sin-leer' : ''}`} onClick={() => setAbierto(c.id)}>
                <span className="comunicado-cabeza">
                  <span className="comunicado-autor">{mio ? 'Tú' : datos.nombre(c.author_id)} · {haceCuanto(c.created_at)}</span>
                  {c.important && <span className="etiqueta-importante">Importante</span>}
                  {!mio && estado !== 'leido' && <span className="etiqueta-nuevo">{estado === 'enviado' ? 'Nuevo' : 'Sin confirmar'}</span>}
                </span>
                <strong className="comunicado-titulo">{c.title}</strong>
                <span className="comunicado-extracto">{c.body}</span>
                <span className={`comunicado-lecturas${r.leidos === r.total && r.total > 0 ? ' todos' : ''}`}>✓✓ {r.leidos}/{r.total} leído{r.abiertos > r.leidos ? ` · ${r.abiertos - r.leidos} abierto sin confirmar` : ''}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Detalle({ comunicado, member, datos, onVolver }: { comunicado: Comunicado; member: Member; datos: ReturnType<typeof useComunicados>; onVolver: () => void }) {
  const mio = comunicado.author_id === member.id
  const [estado, setEstado] = useState<EstadoLectura>(estadoDe(datos.lecturas, comunicado.id, member.id))
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (mio || !supabase || estado !== 'enviado') return
    void supabase.rpc('studio_announcement_mark', { p_announcement: comunicado.id, p_read: false }).then(({ error }) => {
      if (!error) { setEstado('abierto'); void datos.recargar() }
    })
    // Solo al abrirlo.
  }, [comunicado.id])

  async function entendido() {
    if (!supabase) return
    setOcupado(true)
    const { error } = await supabase.rpc('studio_announcement_mark', { p_announcement: comunicado.id, p_read: true })
    setOcupado(false)
    if (!error) { setEstado('leido'); void datos.recargar() }
  }

  async function borrar() {
    if (!supabase || !window.confirm('¿Borrar este comunicado para todos?')) return
    await supabase.from('studio_announcements').delete().eq('id', comunicado.id)
    onVolver()
  }

  const r = resumenLectura(datos.lecturas, comunicado.id, datos.miembros.map((m) => m.id), comunicado.author_id)
  const destinatarios = datos.miembros.filter((m) => m.id !== comunicado.author_id)

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Comunicados</button>
      <article className={`card comunicado-detalle${comunicado.important ? ' importante' : ''}`}>
        <p className="eyebrow">{mio ? 'Tu comunicado' : `De ${datos.nombre(comunicado.author_id)}`} · {haceCuanto(comunicado.created_at)}{comunicado.important ? ' · Importante' : ''}</p>
        <h1 className="comunicado-h1">{comunicado.title}</h1>
        <p className="comunicado-cuerpo">{comunicado.body}</p>
        {!mio && (estado === 'leido'
          ? <p className="leido-ok"><IconoCheck className="boton-icono" /> Leído. Gracias.</p>
          : <button type="button" className="button" disabled={ocupado} onClick={() => void entendido()}>Leído, entendido</button>)}
      </article>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">Quién lo ha leído <span>{r.leidos}/{r.total}</span></h2>
        <ul className="lecturas">
          {destinatarios.map((m) => {
            const e = estadoDe(datos.lecturas, comunicado.id, m.id)
            const l = datos.lecturas.find((x) => x.announcement_id === comunicado.id && x.member_id === m.id)
            return (
              <li key={m.id} className={`lectura ${e}`}>
                <span className="lectura-nombre">{m.id === member.id ? `${m.display_name} (tú)` : m.display_name}</span>
                <span className="lectura-estado"><span className="checks">{CHECKS[e].marca}</span> {CHECKS[e].texto}{l && e === 'leido' && l.read_at ? ` · ${haceCuanto(l.read_at)}` : l && e === 'abierto' ? ` · ${haceCuanto(l.opened_at)}` : ''}</span>
              </li>
            )
          })}
        </ul>
        <p className="muted small">✓ enviado · ✓✓ abierto · <span className="checks leido-color">✓✓</span> leído y confirmado</p>
      </div>
      {(mio || member.role === 'admin') && <button type="button" className="agente-borrar" onClick={() => void borrar()}>Borrar comunicado</button>}
    </section>
  )
}

function Nuevo({ member, onListo }: { member: Member; onListo: (id: string | null) => void }) {
  const [titulo, setTitulo] = useState('')
  const [cuerpo, setCuerpo] = useState('')
  const [importante, setImportante] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !titulo.trim() || !cuerpo.trim()) return
    setOcupado(true)
    const { data, error: e } = await supabase.from('studio_announcements')
      .insert({ author_id: member.id, title: titulo.trim(), body: cuerpo.trim(), important: importante }).select('id').single()
    if (e || !data) { setOcupado(false); setError('No se ha podido enviar. Inténtalo de nuevo.'); return }
    // Aviso al móvil de todos (si falla, el comunicado ya está enviado igualmente).
    await supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'comunicado', id: data.id } }).catch(() => null)
    setOcupado(false)
    onListo(data.id)
  }

  return (
    <form className="stack" onSubmit={enviar}>
      <button type="button" className="volver" onClick={() => onListo(null)}>‹ Comunicados</button>
      <header className="hero">
        <p className="eyebrow">Para todo el colectivo</p>
        <h1 className="titulo-grande">Nuevo comunicado</h1>
      </header>
      <label>Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Ej.: Cambio de llaves del estudio" required autoFocus /></label>
      <label>Mensaje<textarea value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} maxLength={4000} rows={6} placeholder="Qué pasa, desde cuándo y qué tiene que hacer cada uno." required /></label>
      <button type="button" className={importante ? 'chip on' : 'chip'} onClick={() => setImportante(!importante)} aria-pressed={importante}>{importante ? '✓ ' : ''}Es importante</button>
      <p className="muted small">Le llega un aviso al móvil a todo el colectivo y podrás ver quién lo ha abierto y quién lo ha leído.</p>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={ocupado || !titulo.trim() || !cuerpo.trim()}><IconoPluma className="boton-icono" /> {ocupado ? 'Enviando…' : 'Enviar a todos'}</button>
    </form>
  )
}
