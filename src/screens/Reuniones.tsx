import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic, type NombreIcono } from '../brand/Ic'
import { IconoCalendario, IconoCheck, IconoPizarra } from '../brand/Iconos'
import {
  aLocal, desdeLocal, diaLargo, errorReunion, fechaHora, hora, minutosTotales, citados, estaCitado, recuentoAsistencia, recuentoCita, type Asistencia, type Opcion, type Punto, type Reunion, type Voto,
} from '../domain/reuniones'
import { textoVisto } from '../domain/resumen'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'
import { Escuchar } from './Escuchar'
import { type Visto, type Vista, COLUMNA, RESPUESTAS, avisar, useBase, type Base, useReunion, type DetalleProps, puedeGestionar } from './reunionBase'
import { Calendario, ElegirCitados, Horas, Proponer } from './ReunionProponer'
import { Acta, Sala } from './ReunionSala'

export function Reuniones({ member, inicial, onVolver }: { member: Member; inicial?: string | null; onVolver: () => void }) {
  const base = useBase()
  const [vista, setVista] = useState<Vista>(inicial ? { tipo: 'reunion', id: inicial } : { tipo: 'lista' })
  useCapa(vista.tipo !== 'lista', () => setVista({ tipo: 'lista' }))
  const abrir = (id: string) => { setVista({ tipo: 'reunion', id }); window.scrollTo(0, 0) }
  if (vista.tipo === 'reunion') return <Detalle id={vista.id} member={member} base={base} onVolver={() => setVista({ tipo: 'lista' })} />
  if (vista.tipo === 'proponer') return <Proponer member={member} base={base} onVolver={() => setVista({ tipo: 'lista' })} onCreada={abrir} />
  return <Lista member={member} onAbrir={abrir} onProponer={() => { setVista({ tipo: 'proponer' }); window.scrollTo(0, 0) }} onVolver={onVolver} />
}

function Lista({ member, onAbrir, onProponer, onVolver }: { member: Member; onAbrir: (id: string) => void; onProponer: () => void; onVolver: () => void }) {
  const [reuniones, setReuniones] = useState<Reunion[]>([])
  const [votadas, setVotadas] = useState<Set<string>>(new Set())
  const [cargando, setCargando] = useState(true)
  const [fallo, setFallo] = useState(false)

  const cargar = useCallback(() => {
    if (!supabase) return
    void Promise.all([
      supabase.from('studio_meetings').select('*').order('scheduled_at', { ascending: false }).limit(40),
      supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', member.id),
    ]).then(([r, v]) => {
      const mal = Boolean(r.error || v.error)
      setFallo(mal)
      if (mal) { setCargando(false); return }
      setReuniones((r.data ?? []) as Reunion[])
      setVotadas(new Set(((v.data ?? []) as { meeting_id: string }[]).map((x) => x.meeting_id)))
      setCargando(false)
    })
  }, [member.id])
  useEffect(cargar, [cargar])

  const enCurso = reuniones.filter((r) => r.status === 'en_curso')
  const votando = reuniones.filter((r) => r.status === 'propuesta').reverse()
  const proximas = reuniones.filter((r) => r.status === 'preparada').reverse()
  const pasadas = reuniones.filter((r) => r.status === 'cerrada')

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Mesa</button>
      <header className="hero">
        <p className="eyebrow">Proponer, votar fecha y reunirse</p>
        <h1 className="titulo-grande">Reuniones</h1>
      </header>
      <button type="button" className="button grande" onClick={onProponer}><Ic n="calendario" /> Proponer una reunión</button>
      {cargando && <p className="muted">Cargando…</p>}
      {fallo && <SinConexion onReintentar={cargar} />}
      {enCurso.map((r) => (
        <button key={r.id} type="button" className="reunion-fila en-curso" onClick={() => onAbrir(r.id)}>
          <span className="reunion-luz" aria-hidden="true" />
          <span><strong>{r.title}</strong><span className="muted small">En directo · entra desde el estudio o desde casa</span></span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      ))}
      {votando.length > 0 && <h2 className="seccion-titulo">Votando fecha</h2>}
      {votando.map((r) => (
        <button key={r.id} type="button" className="reunion-fila votando" onClick={() => onAbrir(r.id)}>
          <IconoCalendario className="reunion-icono" />
          <span><strong>{r.title}</strong><span className="muted small">{votadas.has(r.id) ? 'Ya has votado · mira cómo va' : '¡Falta tu voto! Dinos qué día te viene'}</span></span>
          {!votadas.has(r.id) && <span className="punto-pendiente" aria-label="Sin votar" />}
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      ))}
      {proximas.length > 0 && <h2 className="seccion-titulo">Con fecha</h2>}
      {proximas.map((r) => (
        <button key={r.id} type="button" className="reunion-fila" onClick={() => onAbrir(r.id)}>
          <IconoPizarra className="reunion-icono" />
          <span><strong>{r.title}</strong><span className="muted small">{fechaHora(r.scheduled_at)}{r.mode === 'online' ? ' · online' : r.place ? ` · ${r.place} + online` : ''}</span></span>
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
      {!cargando && !fallo && reuniones.length === 0 && (
        <div className="card">
          <h3 className="ficha-sub">Cómo va</h3>
          <ol className="pasos-reunion">
            <li>Propones la reunión marcando en el calendario varios días y horas.</li>
            <li>Cada uno vota qué le viene bien. Quien la propuso fija la mejor fecha y a todos les llega el aviso.</li>
            <li>Preparáis el orden del día con ideas de la Mesa.</li>
            <li>El día de la reunión, unos estáis en el estudio y otros desde casa por videollamada, y todos opináis en directo.</li>
            <li>Al cerrar, el acta queda lista y los acuerdos llegan como misiones.</li>
          </ol>
        </div>
      )}
    </section>
  )
}

function Detalle({ id, member, base, onVolver }: { id: string; member: Member; base: Base; onVolver: () => void }) {
  const datos = useReunion(id)
  const [error, setError] = useState<string | null>(null)
  if (!datos.reunion) return <section className="stack"><button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button><p className="muted">Cargando…</p></section>
  const props = { member, base, datos: { ...datos, reunion: datos.reunion }, onVolver, error, setError }
  const estado = datos.reunion.status
  const pantalla = estado === 'propuesta' ? <Votacion {...props} /> : estado === 'preparada' ? <Preparar {...props} /> : estado === 'en_curso' ? <Sala {...props} /> : <Acta {...props} />
  // «Escuchar» va fuera de cada pantalla para que no se corte al empezar o cerrar la reunión.
  return (
    <>
      {member.role !== 'vip' && <div className="escuchar-sitio"><Escuchar reunion={datos.reunion} onActa={() => void datos.recargar()} /></div>}
      {pantalla}
    </>
  )
}

function Votacion({ member, base, datos, onVolver, error, setError }: DetalleProps) {
  const { reunion, opciones, votos } = datos
  const [ocupado, setOcupado] = useState(false)
  const r = recuentoCita(opciones, votos, citados(reunion, base.miembros.map((m) => m.id)))
  const miVoto = (op: string) => votos.find((v) => v.option_id === op && v.member_id === member.id)?.answer
  const gestiona = puedeGestionar(reunion, member)
  const total = Math.max(1, base.miembros.length)

  async function votar(op: string, answer: Voto['answer']) {
    if (!supabase) return
    const { error: e } = await supabase.rpc('studio_meeting_vote', { p_option: op, p_answer: answer })
    if (e) setError(errorReunion(e.message)); else { setError(null); void datos.recargar() }
  }
  async function fijar(op: Opcion) {
    if (!supabase || !window.confirm(`¿Fijar la reunión el ${diaLargo(op.starts_at)} a las ${hora(op.starts_at)}? Les llegará un aviso a todos.`)) return
    setOcupado(true)
    const { error: e } = await supabase.rpc('studio_meeting_fix', { p_meeting: reunion.id, p_option: op.id })
    setOcupado(false)
    if (e) { setError(errorReunion(e.message)); return }
    avisar('fijada', reunion.id)
    window.scrollTo(0, 0)
    void datos.recargar()
  }
  async function borrar() {
    if (!supabase || !window.confirm('¿Borrar esta propuesta de reunión?')) return
    const { error: e } = await supabase.from('studio_meetings').delete().eq('id', reunion.id)
    if (e) { setError(errorReunion(e.message)); return }
    onVolver()
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button>
      <header className="hero">
        <p className="eyebrow">Paso 2 de 3 · Votar la fecha</p>
        <h1 className="titulo-grande">{reunion.title}</h1>
        <p className="muted small">Propuesta por {base.nombre(reunion.created_by ?? '')} · {reunion.mode === 'online' ? 'solo online' : `${reunion.place ?? 'Estudio'} + online`}</p>
        {reunion.description && <p className="cita-temas">{reunion.description}</p>}
      </header>
      <LineaCitados reunion={reunion} member={member} base={base} />
      <p className="muted">Toca en cada fecha si te viene bien. Puedes cambiar tu voto cuando quieras.</p>
      <ul className="cita-opciones">
        {r.filas.map((f) => {
          const mio = miVoto(f.opcion.id)
          return (
            <li key={f.opcion.id} className={`cita-opcion${r.mejor === f.opcion.id ? ' mejor' : ''}`}>
              <div className="cita-fecha">
                <span className="cita-dia">{diaLargo(f.opcion.starts_at)}</span>
                <span className="cita-hora">{hora(f.opcion.starts_at)}</span>
                {r.mejor === f.opcion.id && <span className="cita-mejor"><Ic n="estrella" /> La que mejor va</span>}
              </div>
              <div className="cita-barra" aria-hidden="true">
                <span className="si" style={{ width: `${(f.si.length / total) * 100}%` }} />
                <span className="quizas" style={{ width: `${(f.quizas.length / total) * 100}%` }} />
                <span className="no" style={{ width: `${(f.no.length / total) * 100}%` }} />
              </div>
              <p className="muted small cita-quien">
                {f.si.length > 0 && <span><Ic n="check" /> {f.si.map(base.nombre).join(', ')}</span>}
                {f.quizas.length > 0 && <span><Ic n="quizas" /> {f.quizas.map(base.nombre).join(', ')}</span>}
                {f.no.length > 0 && <span><Ic n="cruz" /> {f.no.map(base.nombre).join(', ')}</span>}
              </p>
              <div className="cita-botones" role="group" aria-label={`Tu voto para el ${diaLargo(f.opcion.starts_at)}`}>
                {RESPUESTAS.map((x) => (
                  <button key={x.id} type="button" className={`chip voto-${x.id}${mio === x.id ? ' on' : ''}`} aria-pressed={mio === x.id} onClick={() => void votar(f.opcion.id, x.id)}><Ic n={x.icono} /> {x.label}</button>
                ))}
              </div>
              {gestiona && <button type="button" className="button ghost fijar" disabled={ocupado} onClick={() => void fijar(f.opcion)}><Ic n="chincheta" /> Fijar esta fecha</button>}
            </li>
          )
        })}
      </ul>
      {r.faltan.length > 0 && <Faltan titulo="Faltan por votar" ids={r.faltan} kind="reunion_votar" vistos={datos.vistos} nombre={base.nombre} />}
      {gestiona && <p className="muted small">Cuando veas una fecha clara, fíjala y les llegará un aviso a todos. Después preparáis el orden del día.</p>}
      {error && <p role="alert" className="alert">{error}</p>}
      {gestiona && <button type="button" className="agente-borrar" onClick={() => void borrar()}>Borrar esta propuesta</button>}
    </section>
  )
}

function Preparar({ member, base, datos, onVolver, error, setError }: DetalleProps) {
  const { reunion, puntos } = datos
  const [titulo, setTitulo] = useState(reunion.title)
  const [lugar, setLugar] = useState(reunion.place ?? '')
  const [nuevo, setNuevo] = useState('')
  const [cambiarFecha, setCambiarFecha] = useState(false)
  const [dia, setDia] = useState(aLocal(reunion.scheduled_at).slice(0, 10))
  const [horaSel, setHoraSel] = useState(aLocal(reunion.scheduled_at).slice(11, 16))
  const usadas = new Set(puntos.map((p) => p.board_item_id).filter(Boolean))
  const sugeridas = base.ideas.filter((i) => !usadas.has(i.id)).sort((a, b) => (a.board_column === 'debate' ? -1 : 0) - (b.board_column === 'debate' ? -1 : 0))
  const gestiona = puedeGestionar(reunion, member)
  const faltaMin = Math.round((Date.parse(reunion.scheduled_at) - Date.now()) / 60000)

  async function guardarDatos() {
    if (!supabase) return
    const { error: e } = await supabase.from('studio_meetings').update({ title: titulo.trim() || 'Reunión', place: reunion.mode === 'online' ? null : lugar.trim() || null }).eq('id', reunion.id)
    if (e) setError(errorReunion(e.message))
  }
  async function guardarFecha() {
    if (!supabase) return
    const { error: e } = await supabase.from('studio_meetings').update({ scheduled_at: desdeLocal(`${dia}T${horaSel}`) }).eq('id', reunion.id)
    if (e) { setError(errorReunion(e.message)); return }
    setCambiarFecha(false)
    avisar('fijada', reunion.id)
    void datos.recargar()
  }

  async function anadir(t: string, ideaId: string | null) {
    if (!supabase || !t.trim()) return
    const posicion = Math.max(0, ...puntos.map((p) => p.position)) + 1
    const { error: e } = await supabase.from('studio_meeting_points').insert({ meeting_id: reunion.id, position: posicion, title: t.trim().slice(0, 120), board_item_id: ideaId, minutes: 10 })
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
    if (faltaMin > 60 && !window.confirm(`La reunión es el ${diaLargo(reunion.scheduled_at)} a las ${hora(reunion.scheduled_at)}. ¿Seguro que queréis empezarla ya?`)) return
    await guardarDatos()
    const { error: e } = await supabase.rpc('studio_meeting_start', { p_meeting: reunion.id })
    if (e) { setError(errorReunion(e.message)); return }
    avisar('empieza', reunion.id)
    window.scrollTo(0, 0)
    void datos.recargar()
  }
  async function borrar() {
    if (!supabase || !window.confirm('¿Borrar esta reunión?')) return
    const { error: e } = await supabase.from('studio_meetings').delete().eq('id', reunion.id)
    if (e) { setError(errorReunion(e.message)); return }
    onVolver()
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={() => { void guardarDatos(); onVolver() }}>‹ Reuniones</button>
      <p className="eyebrow">Con fecha · confirmad asistencia y preparad el orden del día</p>

      <div className="cita-fijada">
        <IconoCalendario className="cita-fijada-icono" />
        <div>
          <strong className="cita-fijada-dia">{diaLargo(reunion.scheduled_at)}</strong>
          <span className="cita-fijada-hora">{hora(reunion.scheduled_at)} · {reunion.mode === 'online' ? <><Ic n="casa" /> online</> : <><Ic n="edificio" /> {reunion.place ?? 'Estudio'} + <Ic n="casa" /> online</>}</span>
        </div>
        {gestiona && <button type="button" className="chip" onClick={() => setCambiarFecha((v) => !v)}>{cambiarFecha ? 'Cancelar' : 'Cambiar'}</button>}
      </div>
      {cambiarFecha && (
        <div className="card stack">
          <Calendario marcados={[dia]} onCambiar={(d) => setDia(d[0] ?? dia)} varios={false} />
          <Horas elegidas={[horaSel]} onCambiar={(h) => setHoraSel(h[0] ?? horaSel)} varias={false} />
          <button type="button" className="button" onClick={() => void guardarFecha()}>Guardar fecha y avisar</button>
        </div>
      )}
      <Confirmar member={member} base={base} datos={datos} setError={setError} />
      <LineaCitados reunion={reunion} member={member} base={base} editable={gestiona} onCambiado={() => void datos.recargar()} setError={setError} />
      {reunion.description && <p className="cita-temas">{reunion.description}</p>}

      <label>Nombre<input value={titulo} onChange={(e) => setTitulo(e.target.value)} onBlur={() => void guardarDatos()} maxLength={120} /></label>
      {reunion.mode !== 'online' && <label>Lugar<input value={lugar} onChange={(e) => setLugar(e.target.value)} onBlur={() => void guardarDatos()} maxLength={80} placeholder="Estudio" /></label>}

      <div className="seccion">
        <h2 className="seccion-titulo">Orden del día <span>{puntos.length ? `${minutosTotales(puntos)} min en total` : ''}</span></h2>
        {puntos.length === 0 && <p className="muted">Añade los temas: de la Mesa o uno nuevo. A cada tema le das unos minutos (se puede cambiar).</p>}
        <ol className="orden">
          {puntos.map((p, i) => (
            <li key={p.id} className="orden-punto">
              <div className="orden-cabeza">
                <span className="orden-num">{i + 1}</span>
                <span className="orden-titulo">{p.title}{p.board_item_id && <span className="orden-mesa">de la mesa</span>}</span>
              </div>
              <div className="orden-controles">
                <div className="chips" aria-label="Minutos para este tema">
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
          <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Nuevo tema: cuota, fiesta, sello…" maxLength={120} aria-label="Nuevo tema" />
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
      <div className="card empezar-caja">
        <p className="muted small">{faltaMin > 60 ? `Todavía faltan ${faltaMin > 1440 ? `${Math.round(faltaMin / 1440)} días` : `${Math.round(faltaMin / 60)} h`}. El día de la reunión, quien la lleve pulsa aquí y a los de casa les llega el aviso para conectarse.` : 'Cuando estéis listos, empezad: a los de casa les llega el aviso para conectarse.'}</p>
        <button type="button" className={faltaMin > 60 ? 'button ghost' : 'button grande'} disabled={puntos.length === 0} onClick={() => void empezar()}>▶ Empezar la reunión</button>
      </div>
      {gestiona && <button type="button" className="agente-borrar" onClick={() => void borrar()}>Borrar esta reunión</button>}
    </section>
  )
}

/** Quién está citado; quien convoca (o un admin) puede cambiarlo y avisar a los citados. */
function LineaCitados({ reunion, member, base, editable = false, onCambiado, setError }: {
  reunion: Reunion; member: Member; base: Base; editable?: boolean; onCambiado?: () => void; setError?: (e: string | null) => void
}) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState<string[] | null>(reunion.invitees ?? null)
  const lista = citados(reunion, base.miembros.map((m) => m.id))
  async function guardar() {
    if (!supabase) return
    const { error } = await supabase.rpc('studio_meeting_set_invitees', { p_meeting: reunion.id, p_invitees: valor ? [...new Set([reunion.created_by ?? member.id, ...valor])] : null })
    if (error) { setError?.(errorReunion(error.message)); return }
    setEditando(false)
    if (reunion.status === 'preparada') avisar('fijada', reunion.id)
    onCambiado?.()
  }
  return (
    <div className="card citados-linea">
      <div className="citados-cabeza">
        <p className="small sin-margen"><strong>{reunion.invitees?.length ? <><Ic n="mano" /> Citados ({lista.length}):</> : <><Ic n="gente" /> Citado todo el colectivo</>}</strong> {reunion.invitees?.length ? lista.map(base.nombre).join(', ') : ''}</p>
        {editable && <button type="button" className="chip" onClick={() => setEditando((v) => !v)}>{editando ? 'Cancelar' : 'Cambiar'}</button>}
      </div>
      {!estaCitado(reunion, member.id) && <p className="muted small sin-margen">No estás citado, pero puedes ir o conectarte si quieres.</p>}
      {editando && (
        <>
          <ElegirCitados miembros={base.miembros} yo={reunion.created_by ?? member.id} valor={valor} onCambiar={setValor} />
          <button type="button" className="button" onClick={() => void guardar()}>{reunion.status === 'preparada' ? 'Guardar y avisar a los citados' : 'Guardar'}</button>
        </>
      )}
    </div>
  )
}

/** Quién falta y si lo ha visto (D074): así nadie puede decir que no se enteró. */
function Faltan({ titulo, ids, kind, vistos, nombre }: { titulo: string; ids: string[]; kind: string; vistos: Visto[]; nombre: (id: string) => string }) {
  return (
    <div className="faltan-vistos">
      <p className="small sin-margen"><strong>{titulo} ({ids.length})</strong></p>
      <ul>
        {ids.map((id) => {
          const v = vistos.find((x) => x.member_id === id && x.kind === kind)
          return <li key={id} className={v ? 'visto' : 'no-visto'}><span>{nombre(id)}</span><span className="small"><Ic n={v ? 'ojo' : 'sinver'} /> {textoVisto(v)}</span></li>
        })}
      </ul>
    </div>
  )
}

const RESPUESTAS_ASISTENCIA: { id: Asistencia['answer']; icono: NombreIcono; label: string }[] = [
  { id: 'estudio', icono: 'edificio', label: 'Voy al estudio' },
  { id: 'casa', icono: 'casa', label: 'Me conecto desde casa' },
  { id: 'no', icono: 'cruz', label: 'No puedo' },
]

/** Confirmar asistencia (D070): cada uno dice si va, se conecta o no puede; todos ven quién falta. */
function Confirmar({ member, base, datos, setError }: Pick<DetalleProps, 'member' | 'base' | 'datos' | 'setError'>) {
  const { reunion, asistencia } = datos
  const miFila = asistencia.find((a) => a.member_id === member.id)
  const mia = miFila?.answer
  const r = recuentoAsistencia(asistencia, citados(reunion, base.miembros.map((m) => m.id)))
  const opciones = RESPUESTAS_ASISTENCIA.filter((o) => reunion.mode !== 'online' || o.id !== 'estudio')
  async function responder(answer: Asistencia['answer']) {
    if (!supabase) return
    const { error } = await supabase.rpc('studio_meeting_rsvp', { p_meeting: reunion.id, p_answer: answer })
    if (error) setError(errorReunion(error.message)); else { setError(null); void datos.recargar() }
  }
  return (
    <div className={`card asistencia${mia ? '' : ' pendiente'}`}>
      <p className="ficha-label">{mia ? 'Tu asistencia' : <><Ic n="mano" /> Confirma tu asistencia</>}</p>
      {miFila?.auto && <p className="small sin-margen asistencia-auto"><Ic n="check" /> Te hemos apuntado porque votaste que esta fecha te venía bien. Si al final no puedes o te conectas desde casa, cámbialo aquí.</p>}
      <div className="asistencia-botones" role="group" aria-label="¿Vienes a la reunión?">
        {opciones.map((o) => (
          <button key={o.id} type="button" className={`chip asistencia-${o.id}${mia === o.id ? ' on' : ''}`} aria-pressed={mia === o.id} onClick={() => void responder(o.id)}><Ic n={o.icono} /> {o.label}</button>
        ))}
      </div>
      <div className="asistencia-grupos">
        {reunion.mode !== 'online' && <p className="small"><strong><Ic n="edificio" /> Estudio · {r.estudio.length}</strong> {r.estudio.map(base.nombre).join(', ')}</p>}
        <p className="small"><strong><Ic n="casa" /> Desde casa · {r.casa.length}</strong> {r.casa.map(base.nombre).join(', ')}</p>
        <p className="small"><strong><Ic n="cruz" /> No pueden · {r.no.length}</strong> {r.no.map(base.nombre).join(', ')}</p>
        {r.faltan.length > 0 && <Faltan titulo="Faltan por confirmar" ids={r.faltan} kind="reunion_confirmar" vistos={datos.vistos} nombre={base.nombre} />}
      </div>
    </div>
  )
}
