import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import {
  aLocal, desdeLocal, duracionReal, errorReunion, fechaHora, minutosTotales, reloj, textoActa, tiempoPunto,
  type Acuerdo, type Punto, type Reunion,
} from '../domain/reuniones'
import { hoyMadrid, sumarDias } from '../domain/material'
import { IconoCheck, IconoDebate, IconoPausa, IconoPizarra } from '../brand/Iconos'

type MiembroBreve = { id: string; display_name: string }
type Idea = { id: string; title: string; board_column: string }
type Vista = { tipo: 'lista' } | { tipo: 'reunion'; id: string }

const COLUMNA: Record<string, string> = { nuevas: 'Nueva', debate: 'En debate', aceptadas: 'Aceptada', aparcadas: 'Aparcada' }

function useBase() {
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

export function Reuniones({ member, onVolver }: { member: Member; onVolver: () => void }) {
  const base = useBase()
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' })
  if (vista.tipo === 'reunion') return <Detalle id={vista.id} member={member} base={base} onVolver={() => setVista({ tipo: 'lista' })} />
  return <Lista member={member} onAbrir={(id) => { setVista({ tipo: 'reunion', id }); window.scrollTo(0, 0) }} onVolver={onVolver} />
}

function Lista({ member, onAbrir, onVolver }: { member: Member; onAbrir: (id: string) => void; onVolver: () => void }) {
  const [reuniones, setReuniones] = useState<Reunion[]>([])
  const [cargando, setCargando] = useState(true)
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    void supabase.from('studio_meetings').select('*').order('scheduled_at', { ascending: false }).limit(40)
      .then(({ data }) => { setReuniones((data ?? []) as Reunion[]); setCargando(false) })
  }, [])

  async function nueva() {
    if (!supabase) return
    setCreando(true)
    const { data, error: e } = await supabase.from('studio_meetings')
      .insert({ title: 'Reunión del colectivo', scheduled_at: desdeLocal(`${sumarDias(hoyMadrid(), 1)}T20:00`), created_by: member.id })
      .select('id').single()
    setCreando(false)
    if (e || !data) { setError(errorReunion(e?.message)); return }
    onAbrir(data.id)
  }

  const enCurso = reuniones.filter((r) => r.status === 'en_curso')
  const proximas = reuniones.filter((r) => r.status === 'preparada').reverse()
  const pasadas = reuniones.filter((r) => r.status === 'cerrada')

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Mesa</button>
      <header className="hero">
        <p className="eyebrow">Hablar, decidir, repartir</p>
        <h1 className="titulo-grande">Reuniones</h1>
      </header>
      <button type="button" className="button" disabled={creando} onClick={() => void nueva()}>{creando ? 'Creando…' : '+ Preparar una reunión'}</button>
      {error && <p role="alert" className="alert">{error}</p>}
      {cargando && <p className="muted">Cargando…</p>}
      {enCurso.map((r) => (
        <button key={r.id} type="button" className="reunion-fila en-curso" onClick={() => onAbrir(r.id)}>
          <span className="reunion-luz" aria-hidden="true" />
          <span><strong>{r.title}</strong><span className="muted small">En marcha · entra a la sala</span></span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      ))}
      {proximas.length > 0 && <h2 className="seccion-titulo">Próximas</h2>}
      {proximas.map((r) => (
        <button key={r.id} type="button" className="reunion-fila" onClick={() => onAbrir(r.id)}>
          <IconoPizarra className="reunion-icono" />
          <span><strong>{r.title}</strong><span className="muted small">{fechaHora(r.scheduled_at)}{r.place ? ` · ${r.place}` : ''}</span></span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      ))}
      {pasadas.length > 0 && <h2 className="seccion-titulo">Actas</h2>}
      {pasadas.map((r) => (
        <button key={r.id} type="button" className="reunion-fila pasada" onClick={() => onAbrir(r.id)}>
          <IconoCheck className="reunion-icono" />
          <span><strong>{r.title}</strong><span className="muted small">{fechaHora(r.started_at ?? r.scheduled_at)}</span></span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      ))}
      {!cargando && reuniones.length === 0 && (
        <div className="card">
          <h3 className="ficha-sub">Cómo va</h3>
          <ol className="pasos-reunion">
            <li>Preparas el orden del día con ideas de la mesa o puntos nuevos, y el tiempo de cada uno.</li>
            <li>En la reunión, el temporizador avisa cuando os acercáis al tiempo y cuando os pasáis.</li>
            <li>Apuntáis lo que se decide y quién lo hace: le llega como misión.</li>
            <li>Al cerrar, el acta queda lista para pegar en el grupo de WhatsApp.</li>
          </ol>
        </div>
      )}
    </section>
  )
}

type Base = ReturnType<typeof useBase>

function useReunion(id: string) {
  const [reunion, setReunion] = useState<Reunion | null>(null)
  const [puntos, setPuntos] = useState<Punto[]>([])
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([])
  const recargar = useCallback(async () => {
    if (!supabase) return
    const [r, p, a] = await Promise.all([
      supabase.from('studio_meetings').select('*').eq('id', id).maybeSingle(),
      supabase.from('studio_meeting_points').select('id, position, title, minutes, status, outcome, started_at, ended_at, board_item_id').eq('meeting_id', id).order('position'),
      supabase.from('studio_meeting_actions').select('id, point_id, text, owner_member_id, due_on').eq('meeting_id', id).order('created_at'),
    ])
    setReunion((r.data ?? null) as Reunion | null)
    setPuntos((p.data ?? []) as Punto[])
    setAcuerdos((a.data ?? []) as Acuerdo[])
  }, [id])
  useEffect(() => { void recargar() }, [recargar])
  // En la sala, cada móvil se pone al día solo.
  useEffect(() => {
    if (reunion?.status !== 'en_curso') return
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, 8000)
    return () => window.clearInterval(t)
  }, [reunion?.status, recargar])
  return { reunion, puntos, acuerdos, recargar }
}

function Detalle({ id, member, base, onVolver }: { id: string; member: Member; base: Base; onVolver: () => void }) {
  const datos = useReunion(id)
  const [error, setError] = useState<string | null>(null)
  if (!datos.reunion) return <section className="stack"><button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button><p className="muted">Cargando…</p></section>
  const props = { member, base, datos: { ...datos, reunion: datos.reunion }, onVolver, error, setError }
  if (datos.reunion.status === 'preparada') return <Preparar {...props} />
  if (datos.reunion.status === 'en_curso') return <Sala {...props} />
  return <Acta {...props} />
}

type DetalleProps = {
  member: Member
  base: Base
  datos: ReturnType<typeof useReunion> & { reunion: Reunion }
  onVolver: () => void
  error: string | null
  setError: (e: string | null) => void
}

function Preparar({ member, base, datos, onVolver, error, setError }: DetalleProps) {
  const { reunion, puntos } = datos
  const [titulo, setTitulo] = useState(reunion.title)
  const [cuando, setCuando] = useState(aLocal(reunion.scheduled_at))
  const [lugar, setLugar] = useState(reunion.place ?? '')
  const [nuevo, setNuevo] = useState('')
  const usadas = new Set(puntos.map((p) => p.board_item_id).filter(Boolean))
  const sugeridas = base.ideas.filter((i) => !usadas.has(i.id)).sort((a, b) => (a.board_column === 'debate' ? -1 : 0) - (b.board_column === 'debate' ? -1 : 0))

  async function guardarDatos() {
    if (!supabase) return
    const { error: e } = await supabase.from('studio_meetings').update({ title: titulo.trim() || 'Reunión', scheduled_at: desdeLocal(cuando), place: lugar.trim() || null }).eq('id', reunion.id)
    if (e) setError(errorReunion(e.message))
  }

  async function anadir(titulo: string, ideaId: string | null) {
    if (!supabase || !titulo.trim()) return
    const posicion = Math.max(0, ...puntos.map((p) => p.position)) + 1
    const { error: e } = await supabase.from('studio_meeting_points').insert({ meeting_id: reunion.id, position: posicion, title: titulo.trim().slice(0, 120), board_item_id: ideaId, minutes: 10 })
    if (e) { setError(errorReunion(e.message)); return }
    setNuevo('')
    void datos.recargar()
  }

  async function cambiar(p: Punto, cambios: Partial<Punto>) {
    if (!supabase) return
    await supabase.from('studio_meeting_points').update(cambios).eq('id', p.id)
    void datos.recargar()
  }

  async function mover(i: number, d: -1 | 1) {
    const a = puntos[i]; const b = puntos[i + d]
    if (!supabase || !a || !b) return
    await Promise.all([
      supabase.from('studio_meeting_points').update({ position: b.position }).eq('id', a.id),
      supabase.from('studio_meeting_points').update({ position: a.position }).eq('id', b.id),
    ])
    void datos.recargar()
  }

  async function quitar(p: Punto) {
    if (!supabase) return
    await supabase.from('studio_meeting_points').delete().eq('id', p.id)
    void datos.recargar()
  }

  async function empezar() {
    if (!supabase) return
    await guardarDatos()
    const { error: e } = await supabase.rpc('studio_meeting_start', { p_meeting: reunion.id })
    if (e) { setError(errorReunion(e.message)); return }
    window.scrollTo(0, 0)
    void datos.recargar()
  }

  async function borrar() {
    if (!supabase || !window.confirm('¿Borrar esta reunión preparada?')) return
    const { error: e } = await supabase.from('studio_meetings').delete().eq('id', reunion.id)
    if (e) { setError(errorReunion(e.message)); return }
    onVolver()
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={() => { void guardarDatos(); onVolver() }}>‹ Reuniones</button>
      <p className="eyebrow">Preparar</p>
      <label>Nombre<input value={titulo} onChange={(e) => setTitulo(e.target.value)} onBlur={() => void guardarDatos()} maxLength={120} /></label>
      <div className="fila-campos">
        <label>Cuándo<input type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} onBlur={() => void guardarDatos()} /></label>
        <label>Dónde<input value={lugar} onChange={(e) => setLugar(e.target.value)} onBlur={() => void guardarDatos()} maxLength={80} placeholder="Estudio" /></label>
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo">Orden del día <span>{puntos.length ? `${minutosTotales(puntos)} min` : ''}</span></h2>
        {puntos.length === 0 && <p className="muted">Añade puntos de la mesa o escribe uno nuevo.</p>}
        <ol className="orden">
          {puntos.map((p, i) => (
            <li key={p.id} className="orden-punto">
              <div className="orden-cabeza">
                <span className="orden-num">{i + 1}</span>
                <span className="orden-titulo">{p.title}{p.board_item_id && <span className="orden-mesa">de la mesa</span>}</span>
              </div>
              <div className="orden-controles">
                <div className="chips">
                  {[5, 10, 15, 20, 30].map((m) => <button key={m} type="button" className={p.minutes === m ? 'chip on' : 'chip'} onClick={() => void cambiar(p, { minutes: m })}>{m}′</button>)}
                </div>
                <div className="orden-flechas">
                  <button type="button" className="mini" aria-label="Subir" disabled={i === 0} onClick={() => void mover(i, -1)}>↑</button>
                  <button type="button" className="mini" aria-label="Bajar" disabled={i === puntos.length - 1} onClick={() => void mover(i, 1)}>↓</button>
                  <button type="button" className="mini" aria-label="Quitar" onClick={() => void quitar(p)}>✕</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <form className="fila-anadir" onSubmit={(e: FormEvent) => { e.preventDefault(); void anadir(nuevo, null) }}>
          <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Nuevo punto: cuota, fiesta, sello…" maxLength={120} aria-label="Nuevo punto" />
          <button className="button" disabled={!nuevo.trim()}>Añadir</button>
        </form>
      </div>

      {sugeridas.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">De la mesa</h2>
          <div className="sugeridas">
            {sugeridas.map((i) => (
              <button key={i.id} type="button" className="sugerida" onClick={() => void anadir(i.title, i.id)}>
                <span>+ {i.title}</span><span className="muted small">{COLUMNA[i.board_column]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p role="alert" className="alert">{error}</p>}
      <button type="button" className="button grande" disabled={puntos.length === 0} onClick={() => void empezar()}>Empezar la reunión</button>
      {(reunion.created_by === member.id || member.role === 'admin') && <button type="button" className="agente-borrar" onClick={() => void borrar()}>Borrar esta reunión</button>}
    </section>
  )
}

function useAhora(activo: boolean) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    if (!activo) return
    const t = window.setInterval(() => setAhora(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [activo])
  return ahora
}

function Temporizador({ punto, ahora }: { punto: Punto; ahora: number }) {
  const t = tiempoPunto(punto.minutes, punto.started_at, ahora)
  const r = 54
  const c = 2 * Math.PI * r
  return (
    <div className={`temporizador ${t.estado}`} role="timer" aria-label={`${t.restantes >= 0 ? 'Quedan' : 'Pasados'} ${reloj(t.restantes)}`}>
      <svg viewBox="0 0 128 128">
        <circle cx="64" cy="64" r={r} className="temporizador-fondo" />
        <circle cx="64" cy="64" r={r} className="temporizador-valor" strokeDasharray={`${c * (1 - t.fraccion)} ${c}`} />
      </svg>
      <span className="temporizador-tiempo">{reloj(t.restantes)}</span>
      <span className="temporizador-de">de {punto.minutes}′</span>
    </div>
  )
}

function Sala({ member, base, datos, error, setError }: DetalleProps) {
  const { reunion, puntos, acuerdos } = datos
  const actual = puntos.find((p) => p.id === reunion.current_point) ?? null
  const ahora = useAhora(Boolean(actual))
  const [acta, setActa] = useState(actual?.outcome ?? '')
  const [actaDe, setActaDe] = useState(actual?.id ?? null)
  const [texto, setTexto] = useState('')
  const [quien, setQuien] = useState('')
  const [para, setPara] = useState('')
  const [resumen, setResumen] = useState('')
  const [ocupado, setOcupado] = useState(false)

  if (actual && actual.id !== actaDe) { setActaDe(actual.id); setActa(actual.outcome ?? '') }
  const t = actual ? tiempoPunto(actual.minutes, actual.started_at, ahora) : null

  async function rpc(fn: string, args: Record<string, unknown>) {
    if (!supabase) return false
    setOcupado(true)
    const { error: e } = await supabase.rpc(fn, args)
    setOcupado(false)
    if (e) { setError(errorReunion(e.message)); return false }
    setError(null)
    await datos.recargar()
    return true
  }

  async function guardarActa() {
    if (!supabase || !actual) return
    await supabase.from('studio_meeting_points').update({ outcome: acta.trim() || null }).eq('id', actual.id)
  }

  async function siguiente(estado: 'hablado' | 'aplazado') {
    await guardarActa()
    await rpc('studio_meeting_advance', { p_meeting: reunion.id, p_status: estado })
  }

  async function masTiempo() {
    if (!supabase || !actual) return
    await supabase.from('studio_meeting_points').update({ minutes: Math.min(90, actual.minutes + 5) }).eq('id', actual.id)
    void datos.recargar()
  }

  async function presente(id: string) {
    if (!supabase) return
    const lista = reunion.attendees.includes(id) ? reunion.attendees.filter((x) => x !== id) : [...reunion.attendees, id]
    await supabase.from('studio_meetings').update({ attendees: lista }).eq('id', reunion.id)
    void datos.recargar()
  }

  async function anadirAcuerdo(event: FormEvent) {
    event.preventDefault()
    if (!quien) { setError('Elige quién se encarga.'); return }
    const ok = await rpc('studio_meeting_add_action', { p_meeting: reunion.id, p_point: actual?.id ?? null, p_text: texto, p_owner: quien, p_due: para || null })
    if (ok) { setTexto(''); setPara('') }
  }

  async function cerrar() {
    await guardarActa()
    await rpc('studio_meeting_close', { p_meeting: reunion.id, p_summary: resumen })
    window.scrollTo(0, 0)
  }

  const delPunto = acuerdos.filter((a) => a.point_id === actual?.id)
  const hecho = puntos.filter((p) => p.status !== 'pendiente').length

  return (
    <section className="stack sala">
      <header className="sala-cabecera">
        <span className="reunion-luz" aria-hidden="true" />
        <div>
          <p className="eyebrow">En marcha · punto {Math.min(hecho + 1, puntos.length)} de {puntos.length}</p>
          <h1 className="sala-titulo">{reunion.title}</h1>
        </div>
      </header>

      <div className="presentes" aria-label="Quién está">
        {base.miembros.map((m) => (
          <button key={m.id} type="button" className={reunion.attendees.includes(m.id) ? 'chip on' : 'chip'} onClick={() => void presente(m.id)} aria-pressed={reunion.attendees.includes(m.id)}>{m.display_name}</button>
        ))}
      </div>

      {actual && t ? (
        <div className={`card punto-actual ${t.estado}`}>
          <div className="punto-arriba">
            <Temporizador punto={actual} ahora={ahora} />
            <div className="punto-info">
              <p className="eyebrow">Ahora</p>
              <h2 className="punto-titulo">{actual.title}</h2>
              {t.estado === 'aviso' && <p className="desvio aviso">Vais con el tiempo justo: id cerrando.</p>}
              {t.estado === 'pasado' && <p className="desvio pasado">Os estáis pasando. ¿Decidís, aplazáis o le dais 5 minutos más?</p>}
            </div>
          </div>
          <label>Qué se decide<textarea className="motivo" value={acta} onChange={(e) => setActa(e.target.value)} onBlur={() => void guardarActa()} maxLength={1500} placeholder="El acuerdo en una o dos frases" /></label>
          {delPunto.length > 0 && (
            <ul className="acuerdos">
              {delPunto.map((a) => (
                <li key={a.id}><IconoCheck className="acuerdo-icono" /> <span>{a.text} — <strong>{base.nombre(a.owner_member_id)}</strong>{a.due_on ? ` · ${a.due_on.slice(8, 10)}/${a.due_on.slice(5, 7)}` : ''}</span>
                  <button type="button" className="mini" aria-label="Quitar acuerdo" onClick={() => void rpc('studio_meeting_remove_action', { p_action: a.id })}>✕</button></li>
              ))}
            </ul>
          )}
          <form className="acuerdo-nuevo" onSubmit={anadirAcuerdo}>
            <p className="ficha-label">¿Alguien se encarga de algo?</p>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: reservar el equipo de sonido" maxLength={200} aria-label="Tarea acordada" />
            <div className="fila-campos">
              <select value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Responsable">
                <option value="">¿Quién?</option>
                {base.miembros.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
              </select>
              <input type="date" value={para} min={hoyMadrid()} onChange={(e) => setPara(e.target.value)} aria-label="Para cuándo (opcional)" />
            </div>
            <button className="button ghost" disabled={ocupado || texto.trim().length < 3}>Apuntar y enviarle la misión</button>
          </form>
          <div className="fila-botones">
            <button type="button" className="button" disabled={ocupado} onClick={() => void siguiente('hablado')}>Hecho, siguiente</button>
            <button type="button" className="button ghost" disabled={ocupado} onClick={() => void siguiente('aplazado')}><IconoPausa className="boton-icono" /> Aplazar</button>
          </div>
          <button type="button" className="chip mas-tiempo" onClick={() => void masTiempo()}>+5 minutos</button>
        </div>
      ) : (
        <div className="card">
          <h2 className="ficha-sub">No quedan puntos</h2>
          <p className="muted">Podéis añadir algo más o cerrar la reunión.</p>
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">Orden del día</h2>
        <ol className="orden mini-orden">
          {puntos.map((p, i) => (
            <li key={p.id} className={`orden-fila ${p.id === reunion.current_point ? 'ahora' : p.status}`}>
              <span className="orden-num">{p.status === 'hablado' ? '✓' : p.status === 'aplazado' ? '⏸' : i + 1}</span>
              <span className="orden-titulo">{p.title}</span>
              <span className="muted small">{p.status === 'hablado' && p.started_at && p.ended_at ? `${duracionReal(p.started_at, p.ended_at)}′ de ${p.minutes}′` : `${p.minutes}′`}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="card cerrar-reunion">
        <label>Algo más para el acta <span className="muted small">(opcional)</span><textarea className="motivo" value={resumen} onChange={(e) => setResumen(e.target.value)} maxLength={4000} placeholder="Ambiente, próxima fecha, lo que quede pendiente…" /></label>
        <button type="button" className="button" disabled={ocupado} onClick={() => { if (window.confirm('¿Cerrar la reunión? El acta ya no se podrá cambiar.')) void cerrar() }}>Cerrar reunión y hacer el acta</button>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      <p className="muted small center">Los cambios se ven en los móviles de todos en unos segundos. {member.display_name}, gracias por llevarla.</p>
    </section>
  )
}

function Acta({ base, datos, onVolver }: DetalleProps) {
  const { reunion, puntos, acuerdos } = datos
  const [copiado, setCopiado] = useState(false)
  const [movidas, setMovidas] = useState<Record<string, string>>({})
  const texto = textoActa(reunion, puntos, acuerdos, base.nombre)

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setCopiado(true) } catch { setCopiado(false) }
  }
  async function compartir() {
    if (navigator.share) { try { await navigator.share({ title: reunion.title, text: texto }) } catch { /* cancelado */ } } else void copiar()
  }
  async function moverIdea(ideaId: string, columna: string) {
    if (!supabase) return
    const { error } = await supabase.from('studio_board_items').update({ board_column: columna, updated_at: new Date().toISOString() }).eq('id', ideaId)
    if (!error) setMovidas((m) => ({ ...m, [ideaId]: columna }))
  }

  const conIdea = puntos.filter((p) => p.board_item_id)

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button>
      <header className="hero">
        <p className="eyebrow">Acta</p>
        <h1 className="titulo-grande">{reunion.title}</h1>
      </header>
      <div className="fila-botones">
        <button type="button" className="button" onClick={() => void compartir()}>Compartir</button>
        <button type="button" className="button ghost" onClick={() => void copiar()}>{copiado ? 'Copiada ✓' : 'Copiar'}</button>
      </div>
      <pre className="acta-texto">{texto}</pre>
      {conIdea.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">¿Movemos las ideas en la mesa?</h2>
          {conIdea.map((p) => {
            const movida = p.board_item_id ? movidas[p.board_item_id] : undefined
            return (
              <div key={p.id} className="mover-idea">
                <IconoDebate className="reunion-icono" />
                <span className="orden-titulo">{p.title}</span>
                {movida ? <span className="muted small">→ {COLUMNA[movida]}</span> : (
                  <span className="chips">
                    <button type="button" className="chip" onClick={() => p.board_item_id && void moverIdea(p.board_item_id, 'aceptadas')}>Aceptada</button>
                    <button type="button" className="chip" onClick={() => p.board_item_id && void moverIdea(p.board_item_id, 'aparcadas')}>Aparcada</button>
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
