import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import { PLANTILLAS, estadoDe, haceCuanto, recuentoRespuestas, resumenLectura, textoPlazo, type EstadoLectura, type Lectura } from '../domain/comunicados'
import { IconoCheck, IconoPluma } from '../brand/Iconos'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'
import { textoVisto } from '../domain/resumen'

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

const CHECKS: Record<EstadoLectura, { marca: string; texto: string }> = {
  enviado: { marca: '✓', texto: 'Enviado' },
  abierto: { marca: '✓✓', texto: 'Abierto' },
  leido: { marca: '✓✓', texto: 'Leído' },
}

export function Comunicados({ member, inicial, onVolver }: { member: Member; inicial: string | null; onVolver: () => void }) {
  const datos = useComunicados()
  const [abierto, setAbierto] = useState<string | null>(inicial)
  useCapa(abierto !== null, () => setAbierto(null))
  const [escribiendo, setEscribiendo] = useState(false)
  useCapa(escribiendo, () => setEscribiendo(false))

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
      {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
      {!datos.cargando && !datos.error && datos.lista.length === 0 && (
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
                {c.deadline && !mio && estado !== 'leido' && (
                  <span className={`comunicado-plazo${textoPlazo(c.deadline).urgente ? ' urgente' : ''}`}>
                    <Ic n="reloj" /> {c.options ? 'Responde' : 'Confirma'} · {textoPlazo(c.deadline).texto}{c.penalty ? ' · −1 punto si no' : ''}
                  </span>
                )}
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
  // Quién lo ha visto ya al abrir la app (D074).
  const [vistos, setVistos] = useState<{ member_id: string; times: number; last_at: string }[]>([])
  useEffect(() => {
    void supabase?.from('studio_seen').select('member_id, times, last_at').eq('kind', 'comunicado').eq('ref_id', comunicado.id)
      .then(({ data }) => setVistos((data ?? []) as { member_id: string; times: number; last_at: string }[]))
  }, [comunicado.id])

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

  const [miRespuesta, setMiRespuesta] = useState<number | null>(datos.lecturas.find((x) => x.announcement_id === comunicado.id && x.member_id === member.id)?.answer ?? null)
  const plazo = comunicado.deadline ? textoPlazo(comunicado.deadline) : null

  async function responder(i: number) {
    if (!supabase || plazo?.cerrado) return
    setOcupado(true)
    setMiRespuesta(i)
    const { error } = await supabase.rpc('studio_announcement_answer', { p_announcement: comunicado.id, p_option: i })
    setOcupado(false)
    if (!error) { setEstado('leido'); void datos.recargar() }
  }

  async function borrar() {
    if (!supabase || !window.confirm('¿Borrar este comunicado para todos?')) return
    await supabase.from('studio_announcements').delete().eq('id', comunicado.id)
    onVolver()
  }

  const r = resumenLectura(datos.lecturas, comunicado.id, datos.miembros.map((m) => m.id), comunicado.author_id)
  const vistoDe = (id: string) => textoVisto(vistos.find((v) => v.member_id === id))
  const destinatarios = datos.miembros.filter((m) => m.id !== comunicado.author_id)

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Comunicados</button>
      <article className={`card comunicado-detalle${comunicado.important ? ' importante' : ''}`}>
        <p className="eyebrow">{mio ? 'Tu comunicado' : `De ${datos.nombre(comunicado.author_id)}`} · {haceCuanto(comunicado.created_at)}{comunicado.important ? ' · Importante' : ''}</p>
        <h1 className="comunicado-h1">{comunicado.title}</h1>
        <p className="comunicado-cuerpo">{comunicado.body}</p>
        {plazo && (
          <p className={`comunicado-plazo${plazo.urgente ? ' urgente' : ''}`}>
            <Ic n="reloj" /> {plazo.cerrado ? 'Plazo cerrado' : `${plazo.texto} para ${comunicado.options ? 'responder' : 'confirmar'}`}
            {comunicado.penalty && !plazo.cerrado ? ' · quien no conteste pierde 1 punto' : ''}
          </p>
        )}
        {!mio && comunicado.options && (
          <div className="respuestas" role="radiogroup" aria-label="Tu respuesta">
            {comunicado.options.map((o, i) => (
              <button key={i} type="button" role="radio" aria-checked={miRespuesta === i} className={miRespuesta === i ? 'respuesta elegida' : 'respuesta'} disabled={ocupado || Boolean(plazo?.cerrado)} onClick={() => void responder(i)}>
                {miRespuesta === i && <IconoCheck className="boton-icono" />}{o}
              </button>
            ))}
            {miRespuesta != null && !plazo?.cerrado && <p className="muted small">Puedes cambiar tu respuesta hasta el plazo.</p>}
          </div>
        )}
        {!mio && !comunicado.options && (estado === 'leido'
          ? <p className="leido-ok"><IconoCheck className="boton-icono" /> Enterado. Gracias.</p>
          : <button type="button" className="button" disabled={ocupado} onClick={() => void entendido()}>Enterado</button>)}
      </article>

      {comunicado.options && (() => {
        const rr = recuentoRespuestas(datos.lecturas, comunicado.id, comunicado.options, datos.miembros.map((m) => m.id), comunicado.author_id)
        const total = Math.max(1, destinatarios.length)
        return (
          <div className="seccion">
            <h2 className="seccion-titulo sin-margen">Respuestas</h2>
            <ul className="resultados">
              {comunicado.options.map((o, i) => (
                <li key={i}>
                  <div className="resultado-cab"><strong>{o}</strong><span>{rr.porOpcion[i].length}</span></div>
                  <div className="resultado-barra"><span style={{ width: `${(rr.porOpcion[i].length / total) * 100}%` }} /></div>
                  {rr.porOpcion[i].length > 0 && <p className="muted small">{rr.porOpcion[i].map(datos.nombre).join(', ')}</p>}
                </li>
              ))}
            </ul>
            {rr.faltan.length > 0 && (
              <div className="faltan-vistos">
                <p className="small sin-margen"><strong>Faltan por responder ({rr.faltan.length})</strong></p>
                <ul>{rr.faltan.map((id) => <li key={id} className={vistos.some((v) => v.member_id === id) ? 'visto' : 'no-visto'}><span>{datos.nombre(id)}</span><span className="small">{vistoDe(id)}</span></li>)}</ul>
              </div>
            )}
          </div>
        )
      })()}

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
  const [modo, setModo] = useState<'informar' | 'enterado' | 'test'>('informar')
  const [opciones, setOpciones] = useState<string[]>(PLANTILLAS[1])
  const [horas, setHoras] = useState(48)
  const [castigo, setCastigo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !titulo.trim() || !cuerpo.trim()) return
    setOcupado(true)
    const { data, error: e } = await supabase.from('studio_announcements')
      .insert({
        author_id: member.id, title: titulo.trim(), body: cuerpo.trim(), important: importante,
        options: modo === 'test' ? opciones.map((o) => o.trim()).filter(Boolean) : null,
        deadline: modo === 'informar' ? null : new Date(Date.now() + horas * 3_600_000).toISOString(),
        penalty: modo !== 'informar' && castigo && member.role === 'admin',
      }).select('id').single()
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
      <label>Mensaje<textarea value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} maxLength={20000} rows={6} placeholder="Qué pasa, desde cuándo y qué tiene que hacer cada uno." required /></label>
      <button type="button" className={importante ? 'chip on' : 'chip'} onClick={() => setImportante(!importante)} aria-pressed={importante}>{importante ? '✓ ' : ''}Es importante</button>
      <div className="stack-sm">
        <span>¿Qué tienen que hacer?</span>
        <div className="fila-chips">
          <button type="button" className={modo === 'informar' ? 'chip on' : 'chip'} onClick={() => setModo('informar')}>Solo enterarse</button>
          <button type="button" className={modo === 'enterado' ? 'chip on' : 'chip'} onClick={() => setModo('enterado')}>Confirmar «Enterado»</button>
          <button type="button" className={modo === 'test' ? 'chip on' : 'chip'} onClick={() => setModo('test')}>Responder tipo test</button>
        </div>
      </div>
      {modo === 'test' && (
        <div className="card stack">
          <span className="muted small">Plantillas rápidas</span>
          <div className="fila-chips">
            {PLANTILLAS.map((p) => <button key={p.join()} type="button" className="chip" onClick={() => setOpciones(p)}>{p.join(' / ')}</button>)}
          </div>
          {opciones.map((o, i) => (
            <div key={i} className="opcion-fila">
              <input value={o} maxLength={60} onChange={(e) => setOpciones(opciones.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Opción ${i + 1}`} />
              {opciones.length > 2 && <button type="button" className="enlace-suave" onClick={() => setOpciones(opciones.filter((_, j) => j !== i))} aria-label="Quitar opción">✕</button>}
            </div>
          ))}
          {opciones.length < 6 && <button type="button" className="chip" onClick={() => setOpciones([...opciones, ''])}>+ Opción</button>}
        </div>
      )}
      {modo !== 'informar' && (
        <div className="stack-sm">
          <span>Plazo</span>
          <div className="fila-chips">
            {[[24, '24 h'], [48, '48 h'], [72, '3 días'], [168, '1 semana']].map(([h, t]) => (
              <button key={h} type="button" className={horas === h ? 'chip on' : 'chip'} onClick={() => setHoras(h as number)}>{t}</button>
            ))}
          </div>
          {member.role === 'admin' && (
            <button type="button" className={castigo ? 'chip on' : 'chip'} aria-pressed={castigo} onClick={() => setCastigo(!castigo)}>
              {castigo ? '✓ ' : ''}Quien no conteste a tiempo pierde 1 punto
            </button>
          )}
          <p className="muted small">Les llega un recordatorio antes de que acabe el plazo.</p>
        </div>
      )}
      <p className="muted small">Le llega un aviso al móvil a todo el colectivo y podrás ver quién lo ha abierto y quién lo ha leído.</p>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={ocupado || !titulo.trim() || !cuerpo.trim() || (modo === 'test' && opciones.filter((o) => o.trim()).length < 2)}><IconoPluma className="boton-icono" /> {ocupado ? 'Enviando…' : 'Enviar a todos'}</button>
    </form>
  )
}
