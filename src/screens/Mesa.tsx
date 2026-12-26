import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ComoFunciona } from '../ComoFunciona'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import { YeppoFlor } from '../brand/YeppoFlor'
import { IconoPizarra, IconoTelefono, IconoCorazon } from '../brand/Iconos'
import { areaDe } from '../domain/areas'
import { PLAZOS_DECIDIR, primeroLasQueVencen, sinDecidir, textoDecidir } from '../domain/ideas'
import { hoyMadrid, sumarDias } from '../domain/material'
import { textoPlazoTarea } from '../domain/tareas'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'
import { ElegirFoto } from './ElegirFoto'
import { fotoIdea } from '../domain/imagen'
import { useFotos } from '../useFotos'
import { Campos, usePersonas } from './CamposTarea'
import { FichaReunion, useReunionViva } from './ReunionViva'

type Column = 'nuevas' | 'debate' | 'aceptadas' | 'aparcadas'
type Item = {
  id: string; title: string; summary: string; area: string | null; board_column: Column; note_count: number; updated_at: string
  origin: 'agente' | 'miembro'; author_id: string | null; score: number | null; verdict: string | null; next_step: string | null; decide_by: string | null; has_photo: boolean
  studio_members: { display_name: string } | null
}
type Voto = { item_id: string; member_id: string }
type Enlace = { a_id: string; b_id: string; kind: 'parecida' | 'complementa' | 'depende'; reason: string | null }
const TIPO_ENLACE: Record<Enlace['kind'], string> = { parecida: 'Parecida', complementa: 'Se complementan', depende: 'Van unidas' }
type Comentario = { id: string; item_id: string; member_id: string | null; kind: 'comentario' | 'analisis'; body: string; created_at: string; studio_members: { display_name: string } | null }

const COLUMNS: { id: Column; label: string; help: string; accion: string }[] = [
  { id: 'nuevas', label: 'Nuevas', help: 'Lo último que ha salido de vuestras notas e ideas.', accion: 'A nuevas' },
  { id: 'debate', label: 'Debate', help: 'Ideas sobre las que estáis opinando.', accion: 'A debate' },
  { id: 'aceptadas', label: 'Sí', help: 'Lo que habéis decidido hacer.', accion: 'Aceptar' },
  { id: 'aparcadas', label: 'Luego', help: 'Buenas ideas para más adelante.', accion: 'Aparcar' },
]

const AREAS_ELEGIR = ['DANZERS', 'DJs', 'sello', 'moda', 'redes', 'foto y vídeo', 'impresión 3D', 'otra']
const RESPUESTAS_RAPIDAS = ['🙋 Me apunto', '👍 Lo veo', '🤔 Necesito más info', '👎 No lo veo']

const NOTA_TEXTO: Record<number, string> = { 1: 'Floja', 2: 'Regular', 3: 'Interesante', 4: 'Muy buena', 5: 'Top' }
function autoria(item: Item) {
  if (item.studio_members?.display_name) return `Idea de ${item.studio_members.display_name}`
  return item.origin === 'miembro' ? 'Idea anónima' : 'Del colectivo'
}
function hace(iso: string) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  if (min < 1440) return `hace ${Math.round(min / 60)} h`
  return `hace ${Math.round(min / 1440)} d`
}

const ERRORS: Record<string, string> = {
  sin_clave: 'Falta conectar la IA: hay que añadir la clave de Claude en Supabase.',
  forbidden: 'Solo un administrador puede pedir la revisión.',
  agente: 'El agente no ha podido terminar. Inténtalo más tarde.',
  reciente: 'A esta idea ya se le dio una vuelta hace poco. Prueba dentro de unas horas.',
}
async function codigoError(error: unknown) {
  try {
    const context = (error as { context?: Response }).context
    const body = context ? await context.json() : null
    return (body?.error as string) ?? 'agente'
  } catch { return 'agente' }
}

/** La pizarra: ideas de notas, del agente y propuestas directas; con autor, valoración e hilo. */
export function Mesa({ member, onReuniones, onLlamada, inicial }: { member: Member; onReuniones: (id?: string) => void; onLlamada: () => void; inicial?: string | null }) {
  const [items, setItems] = useState<Item[]>([])
  const [votos, setVotos] = useState<Voto[]>([])
  const [conteo, setConteo] = useState<Record<string, number>>({})
  const [enlaces, setEnlaces] = useState<Enlace[]>([])
  const [column, setColumn] = useState<Column>('nuevas')
  const [abierta, setAbierta] = useState<string | null>(inicial ?? null)
  const [proponer, setProponer] = useState(false)
  useCapa(Boolean(abierta), () => setAbierta(null))
  useCapa(proponer, () => setProponer(false))
  const viva = useReunionViva(member.id)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [fallo, setFallo] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    const [{ data, error }, v, c, l] = await Promise.all([
      supabase.from('studio_board_items')
        .select('id, title, summary, area, board_column, note_count, updated_at, origin, author_id, score, verdict, next_step, decide_by, has_photo, studio_members!studio_board_items_author_id_fkey(display_name)')
        .order('updated_at', { ascending: false }).limit(200),
      supabase.from('studio_board_votes').select('item_id, member_id'),
      supabase.from('studio_board_comments').select('item_id'),
      supabase.from('studio_board_links').select('a_id, b_id, kind, reason'),
    ])
    const mal = Boolean(error || v.error || c.error || l.error)
    setFallo(mal)
    if (mal) return
    setEnlaces((l.data ?? []) as Enlace[])
    setItems((data ?? []) as unknown as Item[])
    setVotos((v.data ?? []) as Voto[])
    const n: Record<string, number> = {}
    for (const r of (c.data ?? []) as { item_id: string }[]) n[r.item_id] = (n[r.item_id] ?? 0) + 1
    setConteo(n)
  }, [])

  useEffect(() => { void load() }, [load])
  // Al volver a la app (o cada minuto con ella abierta), la Mesa se pone al día sola.
  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', alVolver)
    const t = window.setInterval(alVolver, 60_000)
    return () => { document.removeEventListener('visibilitychange', alVolver); window.clearInterval(t) }
  }, [load])

  async function review() {
    if (!supabase || busy) return
    setBusy(true)
    setStatus('El agente de mesa está leyendo las notas…')
    const { data, error } = await supabase.functions.invoke('mesa-review', { method: 'POST', body: {} })
    setBusy(false)
    if (error) { setStatus(ERRORS[await codigoError(error)] ?? ERRORS.agente); return }
    const result = data as { nuevas?: number; actualizadas?: number; relacionadas?: number; unidas?: number; resumen?: string }
    const extra = [result.relacionadas ? `${result.relacionadas} relaciones` : '', result.unidas ? `${result.unidas} unidas` : ''].filter(Boolean).join(', ')
    setStatus(`${result.resumen ?? 'Revisión hecha.'} (${result.nuevas ?? 0} nuevas, ${result.actualizadas ?? 0} actualizadas${extra ? `, ${extra}` : ''})`)
    void load()
  }

  async function move(id: string, to: Column) {
    if (!supabase) return
    setItems((current) => current.map((item) => (item.id === id ? { ...item, board_column: to } : item)))
    const { error } = await supabase.from('studio_board_items').update({ board_column: to, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { setStatus('No se ha podido mover la idea.'); void load() }
  }

  async function ponerFecha(id: string, fecha: string | null) {
    if (!supabase) return
    setItems((current) => current.map((item) => (item.id === id ? { ...item, decide_by: fecha } : item)))
    const { error } = await supabase.from('studio_board_items').update({ decide_by: fecha }).eq('id', id)
    if (error) { setStatus('No se ha podido guardar la fecha.'); void load() }
  }

  async function apoyar(id: string) {
    if (!supabase) return
    const mio = votos.some((v) => v.item_id === id && v.member_id === member.id)
    setVotos((cur) => (mio ? cur.filter((v) => !(v.item_id === id && v.member_id === member.id)) : [...cur, { item_id: id, member_id: member.id }]))
    const { error } = mio
      ? await supabase.from('studio_board_votes').delete().eq('item_id', id).eq('member_id', member.id)
      : await supabase.from('studio_board_votes').insert({ item_id: id, member_id: member.id })
    if (error) void load()
  }

  const fotoDe = useFotos('studio_board_items', items)
  async function ponerFoto(id: string, foto: string | null) {
    if (!supabase) return
    const { error } = await supabase.from('studio_board_items').update({ photo_data: foto, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) setStatus('No se ha podido guardar la foto.')
    else await load()
  }

  const apoyos = (id: string) => votos.filter((v) => v.item_id === id).length
  const meMola = (id: string) => votos.some((v) => v.item_id === id && v.member_id === member.id)
  const detalle = items.find((i) => i.id === abierta)
  const relacionadas = (id: string) => enlaces
    .filter((e) => e.a_id === id || e.b_id === id)
    .map((e) => ({ enlace: e, otra: items.find((i) => i.id === (e.a_id === id ? e.b_id : e.a_id)) }))
    .filter((r): r is { enlace: Enlace; otra: Item } => Boolean(r.otra))

  if (detalle) {
    return (
      <IdeaDetalle
        key={detalle.id}
        item={detalle} foto={fotoDe(detalle)} onFoto={(f) => ponerFoto(detalle.id, f)} member={member} apoyos={apoyos(detalle.id)} mio={meMola(detalle.id)}
        relacionadas={relacionadas(detalle.id)} onAbrir={(id) => { setAbierta(id); window.scrollTo(0, 0) }}
        onApoyar={() => void apoyar(detalle.id)} onMover={(to) => void move(detalle.id, to)} onFecha={(f) => void ponerFecha(detalle.id, f)} onAceptada={() => void load()} estado={status}
        onVolver={() => { setAbierta(null); void load() }}
      />
    )
  }

  const hoy = hoyMadrid()
  const shown = primeroLasQueVencen(items
    .filter((item) => item.board_column === column)
    .sort((a, b) => apoyos(b.id) - apoyos(a.id) || (b.score ?? 0) - (a.score ?? 0) || Date.parse(b.updated_at) - Date.parse(a.updated_at)))
  const current = COLUMNS.find((c) => c.id === column)!

  return (
    <section className="stack mesa">
      <header className="hero">
        <p className="eyebrow">Pizarra del colectivo</p>
        <h1 className="titulo-grande">Mesa</h1>
        <p className="mesa-lema">Vuestras ideas: apoyad, contestad y decidid juntos.</p>
        <ComoFunciona>
          <p>Cualquiera propone una idea, con su nombre o anónima. El agente revisa cada hora las notas «Para todos», saca las ideas que encuentra y valora cada una.</p>
          <p>Ponedle fecha para decidir y, si es que sí, sale una tarea con quién y para cuándo.</p>
        </ComoFunciona>
      </header>

      {viva && <FichaReunion viva={viva} onAbrir={(id) => onReuniones(id)} />}

      <button type="button" className="button proponer" onClick={() => setProponer(true)}><Ic n="bombilla" /> Proponer</button>

      <div className="mesa-atajos">
        <button type="button" className="atajo" onClick={() => onReuniones()}><IconoPizarra className="atajo-icono" />Reuniones</button>
        <button type="button" className="atajo" onClick={onLlamada}><IconoTelefono className="atajo-icono" />Llamar</button>
        {member.role === 'admin' && (
          <button type="button" className="atajo" onClick={() => void review()} disabled={busy}>{busy ? 'Ordenando…' : <><Ic n="brillo" /> Ordenar ya</>}</button>
        )}
      </div>
      {status && <p role="status" className="muted small">{status}</p>}

      <div className="segmentos" role="tablist" aria-label="Columnas de la pizarra">
        {COLUMNS.map((c) => {
          const n = items.filter((item) => item.board_column === c.id).length
          return (
            <button key={c.id} type="button" role="tab" aria-selected={column === c.id} className={column === c.id ? 'segmento on' : 'segmento'} onClick={() => setColumn(c.id)}>
              {c.label}
              <span className="segmento-n">{n}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small">{current.help}</p>

      {fallo && <SinConexion onReintentar={() => void load()} />}
      {!fallo && shown.length === 0 && (
        <div className="mesa-vacia">
          <YeppoFlor gesto={items.length === 0 ? 'curioso' : 'calma'} className="mesa-vacia-yeppo" />
          <p>{items.length === 0 ? 'La Mesa está vacía. Propón una idea, escribe una nota «Para todos» o cuéntasela a tu agente.' : 'Nada por aquí todavía.'}</p>
        </div>
      )}

      <ul className="ideas">
        {shown.map((item) => {
          const { icono, tono } = areaDe(item.area)
          const n = apoyos(item.id)
          const mio = meMola(item.id)
          const plazo = textoDecidir(item, hoy)
          const foto = fotoDe(item)
          return (
            <li key={item.id} className={`idea-tarjeta tono-${tono}`}>
              <button type="button" className="idea-abrir" onClick={() => setAbierta(item.id)} aria-label={`Abrir ${item.title}`}>
                <div className="idea-top">
                  {foto ? <img className="idea-foto" src={foto} alt="" /> : <span className="idea-emoji" aria-hidden="true"><Ic n={icono} /></span>}
                  <div className="idea-cab">
                    <span className="idea-area">{autoria(item)}{item.area ? ` · ${item.area}` : ''}</span>
                    <h2 className="idea-titulo">{item.title}</h2>
                  </div>
                </div>
                {plazo && <p className={plazo.toca ? 'idea-plazo toca' : 'idea-plazo'}><Ic n="reloj" /> {plazo.texto}</p>}
                {item.summary && <p className="idea-texto corta">{item.summary}</p>}
                {item.score && (
                  <p className="idea-nota"><span className={`nota nota-${item.score}`}>{'★'.repeat(item.score)}<span className="nota-vacia">{'★'.repeat(5 - item.score)}</span></span> {NOTA_TEXTO[item.score]}</p>
                )}
              </button>
              <div className="idea-pie">
                <button type="button" className={mio ? 'apoyo on' : 'apoyo'} aria-pressed={mio} onClick={() => void apoyar(item.id)}>
                  <IconoCorazon className="apoyo-icono" /> {n > 0 ? n : ''} {mio ? 'Te mola' : 'Me mola'}
                </button>
                <button type="button" className="mover" onClick={() => setAbierta(item.id)}><Ic n="bocadillo" /> {conteo[item.id] ?? 0}</button>
                {relacionadas(item.id).length > 0 && <button type="button" className="mover" onClick={() => setAbierta(item.id)} aria-label="Ideas relacionadas"><Ic n="enlace" /> {relacionadas(item.id).length}</button>}
                <span className="muted small idea-hace">{hace(item.updated_at)}</span>
              </div>
            </li>
          )
        })}
      </ul>

      {proponer && <Proponer onClose={() => setProponer(false)} onHecho={(id) => { setProponer(false); setColumn('nuevas'); void load().then(() => setAbierta(id)) }} />}
    </section>
  )
}

/** Hoja para proponer una idea directamente, con tu nombre o anónima. */
function Proponer({ onClose, onHecho }: { onClose: () => void; onHecho: (id: string) => void }) {
  const [titulo, setTitulo] = useState('')
  const [detalle, setDetalle] = useState('')
  const [area, setArea] = useState<string | null>(null)
  const [anonima, setAnonima] = useState(false)
  const [foto, setFoto] = useState<string | null>(null)
  const [estado, setEstado] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!supabase || titulo.trim().length < 3) return
    setOcupado(true)
    const { data, error } = await supabase.rpc('studio_propose_idea', { p_title: titulo.trim(), p_summary: detalle.trim(), p_area: area, p_anonymous: anonima })
    // La idea ya está subida: si la foto falla, se puede poner luego desde la propia idea.
    if (!error && foto) await supabase.from('studio_board_items').update({ photo_data: foto }).eq('id', data as string)
    setOcupado(false)
    if (error) setEstado(/too_many/.test(error.message) ? 'Ya has subido muchas ideas hoy. Mañana más' : 'No se ha podido subir. Prueba otra vez.')
    else onHecho(data as string)
  }

  return (
    <div className="hoja-fondo" role="presentation" onClick={onClose}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Proponer una idea" onClick={(e) => e.stopPropagation()}>
        <span className="hoja-asa" aria-hidden="true" />
        <form className="stack" onSubmit={enviar}>
          <h2>Proponer una idea</h2>
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="La idea en una frase" aria-label="Título" autoFocus />
          <textarea value={detalle} onChange={(e) => setDetalle(e.target.value)} rows={3} maxLength={20000} placeholder="Cuéntala un poco más (opcional)" aria-label="Detalle" />
          <div className="fila-chips">
            {AREAS_ELEGIR.map((a) => <button key={a} type="button" className={area === a ? 'chip on' : 'chip'} onClick={() => setArea(area === a ? null : a)}>{a}</button>)}
          </div>
          <ElegirFoto foto={foto} preparar={fotoIdea} onFoto={setFoto} onError={setEstado} />
          <div className="fila-chips">
            <button type="button" className={!anonima ? 'chip on' : 'chip'} onClick={() => setAnonima(false)}>Con mi nombre</button>
            <button type="button" className={anonima ? 'chip on' : 'chip'} onClick={() => setAnonima(true)}>Anónima</button>
          </div>
          {estado && <p role="alert" className="muted small">{estado}</p>}
          <button className="button" disabled={ocupado || titulo.trim().length < 3}>{ocupado ? 'Subiendo…' : 'Subir a la Mesa'}</button>
          <p className="muted small">El agente la valorará en menos de una hora.</p>
        </form>
      </div>
    </div>
  )
}

type TareaIdea = { id: string; title: string; due_on: string | null; done_at: string | null; studio_members: { display_name: string } | null }

/** Aceptar una idea y dejar puesto lo primero que hay que hacer (D088). */
function Aceptar({ item, onHecho, onCerrar }: { item: Item; onHecho: () => void; onCerrar: () => void }) {
  const personas = usePersonas()
  const [titulo, setTitulo] = useState((item.next_step ?? item.title).slice(0, 1000))
  const [quien, setQuien] = useState('')
  const [para, setPara] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!supabase || ocupado) return
    setOcupado(true)
    const { error: fallo } = await supabase.rpc('studio_accept_idea', { p_item: item.id, p_title: titulo.trim(), p_owner: quien || null, p_due: para || null })
    setOcupado(false)
    // Si otra persona la acaba de aceptar, su tarea ya está: se enseña esa.
    if (fallo && !/already/.test(fallo.message)) { setError(/bad_due/.test(fallo.message) ? 'Elige una fecha de hoy en adelante.' : 'No se ha podido guardar. Prueba otra vez.'); return }
    onHecho()
  }
  return (
    <form className="card stack" onSubmit={enviar}>
      <h2 className="ficha-sub">{item.board_column === 'aceptadas' ? 'Pasarla a tarea' : 'Aceptar la idea'}</h2>
      <label>¿Qué es lo primero que hay que hacer?<textarea value={titulo} onChange={(e) => setTitulo(e.target.value)} rows={3} maxLength={1000} /></label>
      <Campos personas={personas} quien={quien} para={para} onQuien={setQuien} onPara={setPara} />
      {error && <p role="alert" className="alert">{error}</p>}
      <div className="fila-botones">
        <button className="button" disabled={ocupado || titulo.trim().length < 3}>{ocupado ? 'Guardando…' : item.board_column === 'aceptadas' ? 'Crear tarea' : 'Aceptar'}</button>
        <button type="button" className="button ghost" onClick={onCerrar}>Cancelar</button>
      </div>
      <p className="muted small sin-margen">Aparecerá en «Tareas», a la vista de todos.</p>
    </form>
  )
}

/** Una idea abierta: valoración, hilo, respuestas rápidas y análisis a fondo. */
function IdeaDetalle({ item, foto, onFoto, member, apoyos, mio, relacionadas, onAbrir, onApoyar, onMover, onFecha, onAceptada, estado, onVolver }: {
  item: Item; foto: string | undefined; onFoto: (foto: string | null) => Promise<void>; member: Member; apoyos: number; mio: boolean; relacionadas: { enlace: Enlace; otra: Item }[]; onAbrir: (id: string) => void
  onApoyar: () => void; onMover: (to: Column) => void; onFecha: (fecha: string | null) => void; onAceptada: () => void; estado: string | null; onVolver: () => void
}) {
  const [hilo, setHilo] = useState<Comentario[]>([])
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [analizando, setAnalizando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const fin = useRef<HTMLDivElement>(null)
  const { icono, tono } = areaDe(item.area)

  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('studio_board_comments')
      .select('id, item_id, member_id, kind, body, created_at, studio_members(display_name)')
      .eq('item_id', item.id).order('created_at').limit(200)
    setHilo((data ?? []) as unknown as Comentario[])
  }, [item.id])
  useEffect(() => { void cargar() }, [cargar])

  const [cambiandoFoto, setCambiandoFoto] = useState(false)
  const [aceptando, setAceptando] = useState(false)
  useCapa(aceptando, () => setAceptando(false))
  const [tarea, setTarea] = useState<TareaIdea | null | 'cargando'>('cargando')
  const cargarTarea = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.from('studio_shared_tasks')
      .select('id, title, due_on, done_at, studio_members!studio_shared_tasks_owner_member_id_fkey(display_name)').eq('board_item_id', item.id).limit(1)
    if (!error) setTarea(((data ?? [])[0] ?? null) as unknown as TareaIdea | null)
  }, [item.id])
  useEffect(() => { void cargarTarea() }, [cargarTarea])
  const hoy = hoyMadrid()
  const plazo = textoDecidir(item, hoy)

  async function comentar(body: string) {
    if (!supabase || !body.trim() || ocupado) return
    setOcupado(true)
    const { data, error } = await supabase.from('studio_board_comments')
      .insert({ item_id: item.id, member_id: member.id, body: body.trim().slice(0, 20000) }).select('id').single()
    setOcupado(false)
    if (error) { setAviso('No se ha podido enviar.'); return }
    setTexto('')
    void supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'comentario', id: data.id } }).catch(() => null)
    await cargar()
    fin.current?.scrollIntoView({ behavior: 'smooth' })
  }

  async function analizar() {
    if (!supabase || analizando) return
    setAnalizando(true)
    setAviso('El agente le está dando una vuelta…')
    const { error } = await supabase.functions.invoke('idea', { method: 'POST', body: { id: item.id } })
    setAnalizando(false)
    if (error) { setAviso(ERRORS[await codigoError(error)] ?? ERRORS.agente); return }
    setAviso(null)
    await cargar()
    fin.current?.scrollIntoView({ behavior: 'smooth' })
  }

  async function borrar(id: string) {
    if (!supabase || !window.confirm('¿Borrar tu respuesta? No se puede deshacer.')) return
    await supabase.from('studio_board_comments').delete().eq('id', id)
    void cargar()
  }

  return (
    <section className="stack mesa">
      <button type="button" className="volver" onClick={onVolver}>‹ Mesa</button>
      <article className={`idea-tarjeta idea-grande tono-${tono}`}>
        <div className="idea-top">
          <span className="idea-emoji" aria-hidden="true"><Ic n={icono} /></span>
          <div className="idea-cab">
            <span className="idea-area">{autoria(item)}{item.area ? ` · ${item.area}` : ''}</span>
            <h1 className="idea-titulo">{item.title}</h1>
          </div>
        </div>
        {foto && <img className="idea-foto-grande" src={foto} alt={`Foto de ${item.title}`} />}
        {item.summary && <p className="idea-texto">{item.summary}</p>}
        <div className="idea-pie">
          <button type="button" className={mio ? 'apoyo on' : 'apoyo'} aria-pressed={mio} onClick={onApoyar}>
            <IconoCorazon className="apoyo-icono" /> {apoyos > 0 ? apoyos : ''} {mio ? 'Te mola' : 'Me mola'}
          </button>
          <button type="button" className="mover" aria-expanded={cambiandoFoto} onClick={() => setCambiandoFoto((v) => !v)}><Ic n="camara" /> {item.has_photo ? 'Cambiar foto' : 'Foto'}</button>
        </div>
        {cambiandoFoto && (
          <ElegirFoto foto={null} preparar={fotoIdea} onError={setAviso} onFoto={(f) => { setCambiandoFoto(false); void onFoto(f) }} />
        )}
        {cambiandoFoto && item.has_photo && <button type="button" className="enlace-suave" onClick={() => { if (window.confirm('¿Quitar la foto de esta idea?')) { setCambiandoFoto(false); void onFoto(null) } }}>Quitar la foto</button>}
      </article>

      {item.score ? (
        <div className="valoracion">
          <p className="valoracion-cab"><YeppoFlor gesto="curioso" className="valoracion-yeppo" /> <strong>Valoración del agente</strong>
            <span className={`nota nota-${item.score}`}>{'★'.repeat(item.score)}<span className="nota-vacia">{'★'.repeat(5 - item.score)}</span></span></p>
          {item.verdict && <p>{item.verdict}</p>}
          {item.next_step && <p className="valoracion-paso"><strong>Siguiente paso:</strong> {item.next_step}</p>}
        </div>
      ) : (
        <p className="muted small">El agente la valorará en la próxima revisión (cada hora).</p>
      )}

      {relacionadas.length > 0 && (
        <div className="relacionadas">
          <h2 className="seccion-titulo sin-margen"><Ic n="enlace" /> Relacionadas</h2>
          {relacionadas.map(({ enlace, otra }) => (
            <button key={otra.id} type="button" className="relacionada" onClick={() => onAbrir(otra.id)}>
              <span className="relacionada-tipo">{TIPO_ENLACE[enlace.kind]}{otra.board_column === 'aparcadas' ? ' · en Luego' : ''}</span>
              <strong>{otra.title}</strong>
              {enlace.reason && <span className="muted small">{enlace.reason}</span>}
            </button>
          ))}
        </div>
      )}

      <button type="button" className="button ghost" onClick={() => void analizar()} disabled={analizando}>
        {analizando ? 'Pensando…' : <><Ic n="lupa" /> Analizar a fondo</>}
      </button>

      {tarea && tarea !== 'cargando' && (
        <div className="valoracion">
          <p><strong><Ic n="tareas" /> {tarea.done_at ? 'Tarea hecha' : 'En marcha'}:</strong> {tarea.title}</p>
          <p className="muted small">{tarea.studio_members?.display_name ?? 'Sin dueño'}{tarea.done_at ? '' : ` · ${textoPlazoTarea(tarea.due_on, hoy)}`} · en «Tareas»</p>
        </div>
      )}
      {tarea === null && item.board_column === 'aceptadas' && !aceptando && <button type="button" className="button" onClick={() => setAceptando(true)}>Pasarla a tarea</button>}
      {aceptando && <Aceptar item={item} onCerrar={() => setAceptando(false)} onHecho={() => { setAceptando(false); void cargarTarea(); onAceptada() }} />}

      {!aceptando && sinDecidir(item.board_column) && (
        <div className="stack-sm decidir">
          <span className={plazo?.toca ? 'idea-plazo toca' : 'idea-plazo'}><Ic n="reloj" /> {plazo ? plazo.texto : '¿Cuándo se decide?'}</span>
          <div className="fila-chips">
            {PLAZOS_DECIDIR.map((p) => {
              const f = sumarDias(hoy, p.dias)
              return <button key={p.dias} type="button" className={item.decide_by === f ? 'chip on' : 'chip'} aria-pressed={item.decide_by === f} onClick={() => onFecha(f)}>{p.label}</button>
            })}
            {item.decide_by && <button type="button" className="chip" onClick={() => onFecha(null)}>Sin fecha</button>}
          </div>
          <label className="decidir-dia">Otro día<input type="date" value={item.decide_by ?? ''} min={hoy} onChange={(e) => onFecha(e.target.value || null)} /></label>
        </div>
      )}

      {!aceptando && <div className="stack-sm">
        <span className="muted small">Mover a</span>
        <div className="fila-chips">
          {COLUMNS.filter((c) => c.id !== item.board_column).map((c) => (
            <button key={c.id} type="button" className="chip" onClick={() => (c.id === 'aceptadas' && tarea === null ? setAceptando(true) : onMover(c.id))}>{c.accion}</button>
          ))}
        </div>
        {estado && <p role="status" className="muted small">{estado}</p>}
      </div>}

      <h2 className="seccion-titulo sin-margen">Hilo</h2>
      {hilo.length === 0 && <p className="muted small">Nadie ha contestado aún. ¡Rompe el hielo!</p>}
      <ul className="hilo">
        {hilo.map((c) => (
          <li key={c.id} className={c.kind === 'analisis' ? 'hilo-msg analisis' : c.member_id === member.id ? 'hilo-msg mio' : 'hilo-msg'}>
            <p className="hilo-quien">{c.kind === 'analisis' ? <><Ic n="lupa" /> El agente le ha dado una vuelta</> : c.studio_members?.display_name ?? 'Alguien'} <span className="muted">· {hace(c.created_at)}</span></p>
            <p className="hilo-texto">{c.body}</p>
            {(c.member_id === member.id || member.role === 'admin') && c.kind !== 'analisis' && (
              <button type="button" className="enlace-suave" onClick={() => void borrar(c.id)}>Borrar</button>
            )}
          </li>
        ))}
      </ul>
      <div ref={fin} />

      <div className="fila-chips">
        {RESPUESTAS_RAPIDAS.map((r) => <button key={r} type="button" className="chip" disabled={ocupado} onClick={() => void comentar(r)}>{r}</button>)}
      </div>
      <form className="hilo-entrada" onSubmit={(e) => { e.preventDefault(); void comentar(texto) }}>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={20000} placeholder="Contesta, añade algo o pregunta…" aria-label="Tu respuesta" />
        <button className="button" disabled={!texto.trim() || ocupado}>Enviar</button>
      </form>
      {aviso && <p role="status" className="muted small">{aviso}</p>}
    </section>
  )
}
