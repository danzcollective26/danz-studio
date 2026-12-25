import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { TIPOS_EVENTO, cabeceraDia, estadoPublico, hora, ics, porDias, tipoEvento, type EventoAgenda } from '../domain/agenda'
import { hoyMadrid, sumarDias } from '../domain/material'
import { aLocal, desdeLocal } from '../domain/reuniones'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'

type Respuesta = { event_id: string; member_id: string; answer: 'voy' | 'quizas' | 'no' }
type MiembroBreve = { id: string; display_name: string }
type Publico = { created_by: string | null; public_at?: string | null; public_reviewed_at?: string | null }
type Fila = Omit<EventoAgenda, 'origen'> & Publico
type EventoLista = EventoAgenda & Publico

/** Envía ya los bolos publicados a la app pública. Si falla, lo repite la tarea de cada 10 minutos. */
async function enviarANoches(): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase.functions.invoke('noches', { method: 'POST', body: {} }).catch((e: unknown) => ({ error: e }))
  return !error
}

function useAgenda(pasados: boolean) {
  const [eventos, setEventos] = useState<EventoLista[]>([])
  const [respuestas, setRespuestas] = useState<Respuesta[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)
  const recargar = useCallback(async () => {
    if (!supabase) return
    const hoy = hoyMadrid()
    const desde = new Date(`${pasados ? sumarDias(hoy, -60) : sumarDias(hoy, -1)}T00:00:00Z`).toISOString()
    const [e, r, m, reu, lan] = await Promise.all([
      supabase.from('studio_events').select('id, title, kind, starts_at, ends_at, all_day, place, notes, created_by, public_at, public_reviewed_at').gte('starts_at', desde).order('starts_at').limit(200),
      supabase.from('studio_event_rsvps').select('event_id, member_id, answer'),
      supabase.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name'),
      supabase.from('studio_meetings').select('id, title, scheduled_at, place, status').neq('status', 'propuesta').gte('scheduled_at', desde).order('scheduled_at').limit(50),
      supabase.from('studio_releases').select('id, title, artist, release_date').gte('release_date', desde.slice(0, 10)).limit(50),
    ])
    const fallo = [e, r, m, reu, lan].some((x) => x.error)
    setError(fallo)
    if (fallo) { setCargando(false); return }
    const propios = ((e.data ?? []) as Fila[]).map((x) => ({ ...x, origen: 'evento' as const }))
    const reuniones = ((reu.data ?? []) as { id: string; title: string; scheduled_at: string; place: string | null }[]).map((x) => ({
      id: x.id, title: x.title, kind: 'reunion', starts_at: x.scheduled_at, ends_at: null, all_day: false, place: x.place, notes: null, origen: 'reunion' as const, created_by: null,
    }))
    const lanzamientos = ((lan.data ?? []) as { id: string; title: string; artist: string; release_date: string }[]).map((x) => ({
      id: x.id, title: `${x.title} · ${x.artist}`, kind: 'lanzamiento', starts_at: desdeLocal(`${x.release_date}T12:00`), ends_at: null, all_day: true, place: null, notes: null, origen: 'lanzamiento' as const, created_by: null,
    }))
    const ahora = Date.now() - 6 * 3_600_000
    setEventos([...propios, ...reuniones, ...lanzamientos].filter((x) => pasados || Date.parse(x.ends_at ?? x.starts_at) >= ahora || x.all_day && x.starts_at.slice(0, 10) >= hoy))
    setRespuestas((r.data ?? []) as Respuesta[])
    setMiembros((m.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [pasados])
  useEffect(() => { void recargar() }, [recargar])
  const nombre = useCallback((id: string | null) => miembros.find((x) => x.id === id)?.display_name ?? 'Alguien', [miembros])
  return { eventos, respuestas, miembros, cargando, error, recargar, nombre }
}
type Datos = ReturnType<typeof useAgenda>

/** Descarga el .ics: el móvil lo abre con su calendario. */
function anadirACalendario(e: EventoAgenda) {
  const blob = new Blob([ics(e)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${e.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'evento'}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

type Vista = { tipo: 'lista' } | { tipo: 'evento'; id: string } | { tipo: 'editar'; id: string | null }

export function Agenda({ member, onVolver, onReuniones, onSello }: { member: Member; onVolver: () => void; onReuniones: () => void; onSello: () => void }) {
  const [pasados, setPasados] = useState(false)
  const datos = useAgenda(pasados)
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' })
  useCapa(vista.tipo !== 'lista', () => setVista({ tipo: 'lista' }))
  const ir = (v: Vista) => { setVista(v); window.scrollTo(0, 0) }

  if (vista.tipo === 'editar') {
    const e = vista.id ? datos.eventos.find((x) => x.id === vista.id) ?? null : null
    return <Editar member={member} evento={e} onListo={(id) => { void datos.recargar(); ir(id ? { tipo: 'evento', id } : { tipo: 'lista' }) }} />
  }
  if (vista.tipo === 'evento') {
    const e = datos.eventos.find((x) => x.id === vista.id)
    if (e) return <Detalle evento={e} member={member} datos={datos} onVolver={() => ir({ tipo: 'lista' })} onEditar={() => ir({ tipo: 'editar', id: e.id })} />
  }

  const hoy = hoyMadrid()
  const grupos = porDias(datos.eventos)
  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">Lo que viene</p>
        <h1 className="titulo-grande">Agenda</h1>
      </header>
      <button type="button" className="button" onClick={() => ir({ tipo: 'editar', id: null })}>+ Añadir a la agenda</button>
      <div className="chips">
        <button type="button" className={!pasados ? 'chip on' : 'chip'} onClick={() => setPasados(false)}>Próximo</button>
        <button type="button" className={pasados ? 'chip on' : 'chip'} onClick={() => setPasados(true)}>Con lo pasado</button>
      </div>
      {datos.cargando && <p className="muted">Cargando…</p>}
      {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
      {!datos.cargando && !datos.error && grupos.length === 0 && (
        <div className="card"><p className="muted">Nada a la vista. Apunta bolos, fiestas, sesiones, entregas o lanzamientos y cada uno dirá si va.</p></div>
      )}
      <div className="agenda">
        {grupos.map((g) => {
          const c = cabeceraDia(g.dia, hoy)
          return (
            <div key={g.dia} className={`agenda-dia${g.dia < hoy ? ' pasado' : ''}`}>
              <div className={`agenda-fecha${c.etiqueta ? ' cerca' : ''}`}>
                <span className="agenda-num">{c.numero}</span>
                <span className="agenda-mes">{c.mes}</span>
              </div>
              <div className="agenda-eventos">
                <p className="agenda-semana">{c.etiqueta ?? c.semana}</p>
                {g.eventos.map((e) => {
                  const van = datos.respuestas.filter((r) => r.event_id === e.id && r.answer === 'voy').length
                  const mia = datos.respuestas.find((r) => r.event_id === e.id && r.member_id === member.id)?.answer
                  return (
                    <button key={e.id} type="button" className={`agenda-evento tipo-${e.kind}`} onClick={() => (e.origen === 'reunion' ? onReuniones() : e.origen === 'lanzamiento' ? onSello() : ir({ tipo: 'evento', id: e.id }))}>
                      <span className="agenda-hora">{e.all_day ? 'Todo el día' : hora(e.starts_at)}</span>
                      <strong>{e.title}</strong>
                      <span className="muted small">{tipoEvento(e.kind)}{e.place ? ` · ${e.place}` : ''}{e.origen === 'evento' && van ? ` · van ${van}` : ''}</span>
                      {member.role === 'admin' && estadoPublico(e) === 'pendiente' && g.dia >= hoy && <strong className="small">Por publicar en la app</strong>}
                      {e.origen === 'evento' && !mia && g.dia >= hoy && <span className="etiqueta-nuevo agenda-responde">¿Vas?</span>}
                      {mia && <span className={`agenda-mia ${mia}`}>{mia === 'voy' ? 'Vas' : mia === 'quizas' ? 'Quizás' : 'No vas'}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const RESPUESTAS = [{ id: 'voy', label: 'Voy' }, { id: 'quizas', label: 'Quizás' }, { id: 'no', label: 'No puedo' }] as const

const TEXTO_PUBLICO = {
  pendiente: 'Aún no sale. Un administrador decide si se publica.',
  publicado: 'Publicado en Noches. Si cambias el título, la fecha o el lugar, también cambia allí.',
  interno: 'No sale en la app. Solo lo ve el colectivo.',
} as const

/** Si el bolo sale o no en DANZ Collective App. Todos lo ven; solo un administrador lo cambia. */
function EnLaApp({ evento: e, admin, onCambio }: { evento: EventoLista; admin: boolean; onCambio: () => void }) {
  const estado = estadoPublico(e)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  if (!estado) return null
  async function decidir(publicar: boolean) {
    if (!supabase) return
    setOcupado(true)
    setAviso(null)
    const { error } = await supabase.rpc('studio_publish_event', { p_id: e.id, p_public: publicar })
    if (error) setAviso('No se ha podido guardar. Inténtalo otra vez.')
    else {
      const eraPublico = estado === 'publicado'
      if ((publicar || eraPublico) && !(await enviarANoches())) setAviso('Guardado. En la app se verá en unos minutos.')
      onCambio()
    }
    setOcupado(false)
  }
  return (
    <div className="card stack">
      <h2 className="seccion-titulo sin-margen">En la app DANZ</h2>
      <p className="muted">{admin && estado === 'pendiente' ? '¿Lo publicamos en Noches? Se verán el título, la fecha y el lugar. Los detalles no salen.' : TEXTO_PUBLICO[estado]}</p>
      {admin && (
        <div className="fila-botones">
          {estado !== 'publicado' && <button type="button" className="button" disabled={ocupado} onClick={() => void decidir(true)}>Publicar</button>}
          {estado !== 'interno' && <button type="button" className="button ghost" disabled={ocupado} onClick={() => void decidir(false)}>{estado === 'publicado' ? 'Quitar de la app' : 'No publicar'}</button>}
        </div>
      )}
      {aviso && <p role="status" className="muted small">{aviso}</p>}
    </div>
  )
}

function Detalle({ evento: e, member, datos, onVolver, onEditar }: { evento: EventoLista; member: Member; datos: Datos; onVolver: () => void; onEditar: () => void }) {
  const mia = datos.respuestas.find((r) => r.event_id === e.id && r.member_id === member.id)?.answer
  const [ocupado, setOcupado] = useState(false)

  async function responder(answer: Respuesta['answer']) {
    if (!supabase) return
    setOcupado(true)
    if (mia) await supabase.from('studio_event_rsvps').update({ answer, updated_at: new Date().toISOString() }).eq('event_id', e.id).eq('member_id', member.id)
    else await supabase.from('studio_event_rsvps').insert({ event_id: e.id, member_id: member.id, answer })
    setOcupado(false)
    void datos.recargar()
  }

  async function borrar() {
    if (!supabase || !window.confirm(`¿Borrar «${e.title}» de la agenda?${e.public_at ? ' También se quitará de la app DANZ.' : ''}`)) return
    await supabase.from('studio_events').delete().eq('id', e.id)
    if (e.public_at) void enviarANoches()
    void datos.recargar()
    onVolver()
  }

  const grupo = (a: Respuesta['answer']) => datos.respuestas.filter((r) => r.event_id === e.id && r.answer === a).map((r) => datos.nombre(r.member_id))
  const sinResponder = datos.miembros.filter((m) => !datos.respuestas.some((r) => r.event_id === e.id && r.member_id === m.id)).map((m) => m.display_name)
  const larga = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(e.starts_at))
  const fecha = larga.charAt(0).toUpperCase() + larga.slice(1)

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Agenda</button>
      <div className={`card evento-cabecera tipo-${e.kind}`}>
        <p className="eyebrow">{tipoEvento(e.kind)}</p>
        <h1 className="ficha-nombre">{e.title}</h1>
        <p className="evento-cuando">{fecha}{e.all_day ? ' · todo el día' : ` · ${hora(e.starts_at)}${e.ends_at ? `–${hora(e.ends_at)}` : ''}`}</p>
        {e.place && <p className="muted">{e.place}</p>}
        {e.notes && <p className="ficha-descripcion">{e.notes}</p>}
      </div>
      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿Vas?</h2>
        <div className="fila-botones respuestas">
          {RESPUESTAS.map((r) => (
            <button key={r.id} type="button" disabled={ocupado} className={`button${mia === r.id ? '' : ' ghost'}`} aria-pressed={mia === r.id} onClick={() => void responder(r.id)}>{r.label}</button>
          ))}
        </div>
      </div>
      <EnLaApp key={e.id} evento={e} admin={member.role === 'admin'} onCambio={() => void datos.recargar()} />
      <button type="button" className="button ghost" onClick={() => anadirACalendario(e)}>Añadir a mi calendario</button>
      <div className="card stack quien-va">
        <p><strong>Van ({grupo('voy').length}):</strong> {grupo('voy').join(', ') || '—'}</p>
        <p><strong>Quizás:</strong> {grupo('quizas').join(', ') || '—'}</p>
        <p><strong>No pueden:</strong> {grupo('no').join(', ') || '—'}</p>
        {sinResponder.length > 0 && <p className="muted small">Sin responder: {sinResponder.join(', ')}</p>}
      </div>
      {(e.created_by === member.id || member.role === 'admin') && (
        <div className="ficha-gestion">
          <button type="button" className="chip" onClick={onEditar}>Editar</button>
          <button type="button" className="chip" onClick={() => void borrar()}>Borrar</button>
        </div>
      )}
      {e.created_by && <p className="muted small">Lo apuntó {datos.nombre(e.created_by)}.</p>}
    </section>
  )
}

function Editar({ member, evento, onListo }: { member: Member; evento: EventoLista | null; onListo: (id: string | null) => void }) {
  const manana = `${sumarDias(hoyMadrid(), 1)}T22:00`
  const [titulo, setTitulo] = useState(evento?.title ?? '')
  const [tipo, setTipo] = useState(evento?.kind ?? 'bolo')
  const [inicio, setInicio] = useState(evento ? aLocal(evento.starts_at) : manana)
  const [fin, setFin] = useState(evento?.ends_at ? aLocal(evento.ends_at) : '')
  const [todoDia, setTodoDia] = useState(evento?.all_day ?? false)
  const [lugar, setLugar] = useState(evento?.place ?? '')
  const [notas, setNotas] = useState(evento?.notes ?? '')
  const [error, setError] = useState<string | null>(null)

  async function guardar(ev: FormEvent) {
    ev.preventDefault()
    if (!supabase || !titulo.trim()) return
    const starts = todoDia ? desdeLocal(`${inicio.slice(0, 10)}T12:00`) : desdeLocal(inicio)
    const ends = fin ? (todoDia ? desdeLocal(`${fin.slice(0, 10)}T12:00`) : desdeLocal(fin)) : null
    if (ends && ends < starts) return setError('El final tiene que ser después del inicio.')
    const fila = { title: titulo.trim(), kind: tipo, starts_at: starts, ends_at: ends, all_day: todoDia, place: lugar.trim() || null, notes: notas.trim() || null }
    const res = evento
      ? await supabase.from('studio_events').update(fila).eq('id', evento.id).select('id').single()
      : await supabase.from('studio_events').insert({ ...fila, created_by: member.id }).select('id').single()
    if (res.error || !res.data) return setError('No se ha podido guardar.')
    if (evento?.public_at) void enviarANoches()
    if (!evento && tipo === 'bolo') void supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'bolo', id: res.data.id } }).catch(() => null)
    if (!evento) await supabase.from('studio_event_rsvps').insert({ event_id: res.data.id, member_id: member.id, answer: 'voy' })
    onListo(res.data.id)
  }

  return (
    <form className="stack" onSubmit={guardar}>
      <button type="button" className="volver" onClick={() => onListo(evento?.id ?? null)}>‹ Agenda</button>
      <h1 className="titulo-grande">{evento ? 'Editar' : 'A la agenda'}</h1>
      <label>Qué<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} required autoFocus={!evento} placeholder="Ej.: Bolo de León en Sala Sol" /></label>
      <div className="chips">{TIPOS_EVENTO.filter((t) => t.id !== 'reunion').map((t) => <button key={t.id} type="button" className={tipo === t.id ? 'chip on' : 'chip'} onClick={() => setTipo(t.id)}>{t.label}</button>)}</div>
      <button type="button" className={todoDia ? 'chip on' : 'chip'} aria-pressed={todoDia} onClick={() => setTodoDia(!todoDia)}>{todoDia ? '✓ ' : ''}Todo el día</button>
      <div className="fila-fechas">
        <label>Empieza{todoDia ? <input type="date" value={inicio.slice(0, 10)} onChange={(e) => setInicio(`${e.target.value}T12:00`)} required />
          : <input type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required />}</label>
        <label>Termina{todoDia ? <input type="date" value={fin.slice(0, 10)} onChange={(e) => setFin(e.target.value ? `${e.target.value}T12:00` : '')} />
          : <input type="datetime-local" value={fin} onChange={(e) => setFin(e.target.value)} />}</label>
      </div>
      <label>Dónde<input value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={80} placeholder="Opcional" /></label>
      <label>Detalles<textarea className="motivo" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={10000} placeholder="Opcional: horarios, qué llevar, entradas…" /></label>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={!titulo.trim()}>Guardar</button>
    </form>
  )
}
