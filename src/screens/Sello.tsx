import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ComoFunciona } from '../ComoFunciona'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import {
  FASES, PLATAFORMAS, RECORDATORIOS, RECORDATORIOS_DE_SERIE, TIPOS_LANZAMIENTO, atrasadas, cuentaAtras, faseLabel, fechaTarea, limpiarEnlace, limpiarLista, listaBase, secciones, textoPublico, type Publico, type Tarea,
} from '../domain/sello'
import { fechaCorta, hoyMadrid } from '../domain/material'
import { portadaCuadrada } from '../domain/imagen'
import { Anillo, Portada } from '../brand/Portada'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'

type Lanzamiento = {
  id: string; title: string; artist: string; kind: string; catalog_no: string | null; stage: string; release_date: string | null
  owner_id: string | null; checklist: unknown; links: Record<string, string>; notes: string | null; cover_data: string | null; created_by: string | null
  audience: Publico; audience_areas: string[]; audience_members: string[]; reminders: string[]
}
type MiembroBreve = { id: string; display_name: string; areas: string[] | null }

function useSello() {
  const [lista, setLista] = useState<Lanzamiento[]>([])
  const [miembros, setMiembros] = useState<MiembroBreve[]>([])
  const [cargando, setCargando] = useState(Boolean(supabase))
  const [error, setError] = useState(false)
  const recargar = useCallback(async () => {
    if (!supabase) return
    const [l, m] = await Promise.all([
      supabase.from('studio_releases').select('id, title, artist, kind, catalog_no, stage, release_date, owner_id, checklist, links, notes, cover_data, created_by, audience, audience_areas, audience_members, reminders').order('release_date', { ascending: true, nullsFirst: false }),
      supabase.from('studio_members').select('id, display_name, areas').eq('active', true).neq('role', 'vip').order('display_name'),
    ])
    const fallo = Boolean(l.error || m.error)
    setError(fallo)
    if (fallo) { setCargando(false); return }
    setLista((l.data ?? []) as Lanzamiento[])
    setMiembros((m.data ?? []) as MiembroBreve[])
    setCargando(false)
  }, [])
  useEffect(() => { void recargar() }, [recargar])
  const nombre = useCallback((id: string | null) => miembros.find((x) => x.id === id)?.display_name ?? 'Nadie', [miembros])
  return { lista, miembros, cargando, error, recargar, nombre }
}
type Datos = ReturnType<typeof useSello>
type Vista = { tipo: 'lista' } | { tipo: 'ficha'; id: string } | { tipo: 'editar'; id: string | null }

export function Sello({ member, onVolver }: { member: Member; onVolver: () => void }) {
  const datos = useSello()
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' })
  useCapa(vista.tipo !== 'lista', () => setVista({ tipo: 'lista' }))
  const ir = (v: Vista) => { setVista(v); window.scrollTo(0, 0) }
  if (vista.tipo === 'editar') {
    const l = vista.id ? datos.lista.find((x) => x.id === vista.id) ?? null : null
    return <Editar member={member} lanzamiento={l} miembros={datos.miembros} onListo={(id) => { void datos.recargar(); ir(id ? { tipo: 'ficha', id } : { tipo: 'lista' }) }} />
  }
  if (vista.tipo === 'ficha') {
    const l = datos.lista.find((x) => x.id === vista.id)
    if (l) return <Ficha l={l} member={member} datos={datos} onVolver={() => ir({ tipo: 'lista' })} onEditar={() => ir({ tipo: 'editar', id: l.id })} />
  }
  return <Lista datos={datos} onVolver={onVolver} onAbrir={(id) => ir({ tipo: 'ficha', id })} onNuevo={() => ir({ tipo: 'editar', id: null })} />
}

/** La portada de verdad si la tiene; si no, una dibujada con el color del artista. */
function PortadaDe({ l, className }: { l: Lanzamiento; className: string }) {
  if (l.cover_data) return <img src={l.cover_data} alt="" className={`portada portada-real ${className}`} />
  return <Portada semilla={`${l.title}${l.artist}`} grupo={l.artist} etiqueta={l.catalog_no ?? undefined} className={className} />
}

function Lista({ datos, onVolver, onAbrir, onNuevo }: { datos: Datos; onVolver: () => void; onAbrir: (id: string) => void; onNuevo: () => void }) {
  const hoy = hoyMadrid()
  const [fase, setFase] = useState('todas')
  const activos = datos.lista.filter((l) => l.stage !== 'publicado')
  const publicados = datos.lista.filter((l) => l.stage === 'publicado').sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''))
  const visibles = fase === 'todas' ? activos : activos.filter((l) => l.stage === fase)

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">DANZ Records</p>
        <h1 className="titulo-grande">Sello</h1>
        <p className="muted small">Cada lanzamiento, con su fecha y sus tareas.</p>
        <ComoFunciona>
          <p>Pon la fecha y la app reparte las tareas: máster, arte, distribuidora (con 4 semanas para optar a playlists), presave, redes y prensa.</p>
          <p>Los que tienen fecha salen también en el Google Calendar «DANZ Sello». Si allí cambias la fecha o el título, cambia aquí (tarda hasta 10 minutos).</p>
          <p>¿Quieres datos de escuchas o de otros sellos y artistas? Pídeselo a Claude: tiene conectado Viberate y te prepara un informe.</p>
        </ComoFunciona>
      </header>
      <button type="button" className="button" onClick={onNuevo}>+ Nuevo</button>
      {activos.length > 0 && (
        <div className="fases" role="group" aria-label="Fases">
          <button type="button" className={fase === 'todas' ? 'chip on' : 'chip'} onClick={() => setFase('todas')}>En marcha ({activos.length})</button>
          {FASES.filter((f) => f.id !== 'publicado').map((f) => {
            const n = activos.filter((l) => l.stage === f.id).length
            return n ? <button key={f.id} type="button" className={fase === f.id ? 'chip on' : 'chip'} onClick={() => setFase(f.id)}>{f.label} ({n})</button> : null
          })}
        </div>
      )}
      {datos.cargando && <p className="muted">Cargando…</p>}
      {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
      {!datos.cargando && !datos.error && datos.lista.length === 0 && (
        <div className="card"><p className="muted">Aún no hay lanzamientos. Apunta el primero.</p></div>
      )}
      <div className="discos-sello">
        {visibles.map((l) => {
          const tareas = limpiarLista(l.checklist)
          const hechas = tareas.filter((t) => t.hecho).length
          const tarde = atrasadas(tareas, l.release_date, hoy).length
          return (
            <button key={l.id} type="button" className="disco-sello" onClick={() => onAbrir(l.id)}>
              <PortadaDe l={l} className="disco-sello-arte" />
              <span className="disco-sello-texto">
                <strong>{l.title}</strong>
                <span className="muted small">{l.artist} · {TIPOS_LANZAMIENTO.find((t) => t.id === l.kind)?.label}</span>
                <span className="disco-sello-fase">{faseLabel(l.stage)} · {cuentaAtras(l.release_date, hoy)}</span>
                <span className={`disco-sello-tareas${tarde ? ' tarde' : ''}`}>{hechas}/{tareas.length} tareas{tarde ? ` · ${tarde} atrasada${tarde > 1 ? 's' : ''}` : ''}</span>
              </span>
            </button>
          )
        })}
      </div>
      {publicados.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo">Catálogo</h2>
          <div className="carrusel">
            {publicados.map((l) => (
              <button key={l.id} type="button" className="disco" onClick={() => onAbrir(l.id)}>
                <PortadaDe l={l} className="disco-arte" />
                <span className="disco-titulo">{l.title}</span>
                <span className="disco-sub">{l.artist}{l.release_date ? ` · ${fechaCorta(l.release_date)}` : ''}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function Ficha({ l, member, datos, onVolver, onEditar }: { l: Lanzamiento; member: Member; datos: Datos; onVolver: () => void; onEditar: () => void }) {
  const hoy = hoyMadrid()
  const [tareas, setTareas] = useState<Tarea[]>(limpiarLista(l.checklist))
  const hechas = tareas.filter((t) => t.hecho).length
  const tarde = atrasadas(tareas, l.release_date, hoy)

  async function guardar(cambios: Partial<Lanzamiento>) {
    if (!supabase) return
    await supabase.from('studio_releases').update({ ...cambios, updated_at: new Date().toISOString() }).eq('id', l.id)
    void datos.recargar()
  }
  function marcar(i: number) {
    const nuevas = tareas.map((t, k) => (k === i ? { ...t, hecho: !t.hecho } : t))
    setTareas(nuevas)
    void guardar({ checklist: nuevas })
  }
  async function borrar() {
    if (!supabase || !window.confirm(`¿Borrar «${l.title}»?`)) return
    await supabase.from('studio_releases').delete().eq('id', l.id)
    void datos.recargar()
    onVolver()
  }
  const enlaces = PLATAFORMAS.filter((p) => l.links?.[p.id])

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Sello</button>
      <div className="lanzamiento-cabecera">
        <PortadaDe l={l} className="lanzamiento-arte" />
        <div className="lanzamiento-info">
          <p className="eyebrow">{TIPOS_LANZAMIENTO.find((t) => t.id === l.kind)?.label}{l.catalog_no ? ` · ${l.catalog_no}` : ''}</p>
          <h1 className="titulo-grande lanzamiento-titulo">{l.title}</h1>
          <p className="lanzamiento-artista">{l.artist}</p>
          <p className="lanzamiento-fecha">{l.release_date ? `${fechaCorta(l.release_date)} · ` : ''}{cuentaAtras(l.release_date, hoy)}</p>
        </div>
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">Fase</h2>
        <div className="fases-linea">
          {FASES.map((f, i) => {
            const actual = FASES.findIndex((x) => x.id === l.stage)
            return <button key={f.id} type="button" className={`fase-paso${i < actual ? ' hecho' : i === actual ? ' actual' : ''}`} onClick={() => void guardar({ stage: f.id })}>{f.label}</button>
          })}
        </div>
      </div>

      <div className="marcador pop oscura">
        <Anillo valor={hechas} total={tareas.length} />
        <div>
          <h2 className="seccion-titulo sin-margen">Tareas</h2>
          <p className="marcador-texto">{tarde.length ? `${tarde.length} atrasada${tarde.length > 1 ? 's' : ''}. ¡A por ellas!` : hechas === tareas.length && tareas.length ? 'Todo listo.' : 'Vais bien.'}{l.owner_id ? ` Lo lleva ${datos.nombre(l.owner_id)}.` : ''}</p>
        </div>
      </div>
      <ul className="tareas-sello">
        {tareas.map((t, i) => {
          const fecha = l.release_date ? fechaTarea(l.release_date, t.dias) : null
          const atrasada = !t.hecho && fecha !== null && fecha < hoy
          return (
            <li key={`${t.texto}-${i}`}>
              <button type="button" className={`tarea-sello${t.hecho ? ' hecha' : ''}${atrasada ? ' tarde' : ''}`} onClick={() => marcar(i)} aria-pressed={t.hecho}>
                <span className="tarea-check" aria-hidden="true">{t.hecho ? '✓' : ''}</span>
                <span className="tarea-texto">{t.texto}</span>
                {fecha && <span className="tarea-fecha">{fechaCorta(fecha)}</span>}
              </button>
            </li>
          )
        })}
      </ul>

      {enlaces.length > 0 && (
        <div className="acciones-contacto">
          {enlaces.map((p) => <a key={p.id} className="accion" href={l.links[p.id]} target="_blank" rel="noopener noreferrer">{p.label}</a>)}
        </div>
      )}
      <div className="card lanzamiento-avisos">
        <p className="ficha-label">A quién le salta</p>
        <p>{textoPublico(l.audience ?? 'todos', l.audience_areas ?? [], l.audience_members ?? [], datos.nombre)}</p>
        <p className="muted small">{(l.reminders ?? []).length ? `Recordatorios: ${RECORDATORIOS.filter((r) => l.reminders.includes(r.id)).map((r) => r.label.toLowerCase()).join(', ')}.` : 'Sin recordatorios.'}{l.release_date ? ' Sale en el Google Calendar «DANZ Sello».' : ' Ponle fecha para que salga en Google Calendar.'}</p>
      </div>
      {l.notes && <div className="card"><p className="ficha-descripcion">{l.notes}</p></div>}
      <div className="ficha-gestion">
        <button type="button" className="chip" onClick={onEditar}>Editar</button>
        {(l.created_by === member.id || member.role === 'admin') && <button type="button" className="chip" onClick={() => void borrar()}>Borrar</button>}
      </div>
    </section>
  )
}

function Editar({ member, lanzamiento, miembros, onListo }: { member: Member; lanzamiento: Lanzamiento | null; miembros: MiembroBreve[]; onListo: (id: string | null) => void }) {
  const [f, setF] = useState({
    title: lanzamiento?.title ?? '', artist: lanzamiento?.artist ?? '', kind: lanzamiento?.kind ?? 'single', catalog_no: lanzamiento?.catalog_no ?? '',
    release_date: lanzamiento?.release_date ?? '', owner_id: lanzamiento?.owner_id ?? member.id, notes: lanzamiento?.notes ?? '',
  })
  const [enlaces, setEnlaces] = useState<Record<string, string>>(lanzamiento?.links ?? {})
  const [publico, setPublico] = useState<Publico>(lanzamiento?.audience ?? 'todos')
  const [areas, setAreas] = useState<string[]>(lanzamiento?.audience_areas ?? [])
  const [personas, setPersonas] = useState<string[]>(lanzamiento?.audience_members ?? [])
  const [avisos, setAvisos] = useState<string[]>(lanzamiento?.reminders ?? RECORDATORIOS_DE_SERIE)
  const [portada, setPortada] = useState<string | null>(lanzamiento?.cover_data ?? null)
  const listaSecciones = secciones(miembros)
  const alternar = (lista: string[], valor: string) => (lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor])
  const [error, setError] = useState<string | null>(null)

  async function elegirPortada(file: File | undefined) {
    if (!file) return
    try { setPortada(await portadaCuadrada(file)); setError(null) } catch { setError('Esa imagen no se puede usar. Prueba con otra (JPG o PNG).') }
  }

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !f.title.trim() || !f.artist.trim()) return
    const catalogo = f.catalog_no.trim().toUpperCase().replace(/\s+/g, '')
    if (catalogo && !/^[A-Z0-9-]{2,20}$/.test(catalogo)) return setError('El número de catálogo solo lleva letras, números y guiones (ej.: DANZ001).')
    const links: Record<string, string> = {}
    for (const p of PLATAFORMAS) {
      const v = enlaces[p.id]?.trim()
      if (!v) continue
      const limpio = limpiarEnlace(p.id, v)
      if (!limpio) return setError(`Revisa el enlace de ${p.label} (tiene que empezar por https:// y ser de su web).`)
      links[p.id] = limpio
    }
    if (publico === 'areas' && !areas.length) return setError('Elige al menos una sección, o «Todo el colectivo».')
    if (publico === 'personas' && !personas.length) return setError('Elige al menos una persona, o «Todo el colectivo».')
    const fila = {
      title: f.title.trim(), artist: f.artist.trim(), kind: f.kind, catalog_no: catalogo || null, release_date: f.release_date || null, owner_id: f.owner_id || null, notes: f.notes.trim() || null, links, cover_data: portada,
      audience: publico, audience_areas: publico === 'areas' ? areas : [], audience_members: publico === 'personas' ? personas : [], reminders: avisos,
    }
    const res = lanzamiento
      ? await supabase.from('studio_releases').update({ ...fila, updated_at: new Date().toISOString() }).eq('id', lanzamiento.id).select('id').single()
      : await supabase.from('studio_releases').insert({ ...fila, checklist: listaBase(), created_by: member.id }).select('id').single()
    if (res.error || !res.data) return setError(res.error?.message.includes('catalog') ? 'Ese número de catálogo ya existe.' : 'No se ha podido guardar.')
    onListo(res.data.id)
  }

  return (
    <form className="stack" onSubmit={guardar}>
      <button type="button" className="volver" onClick={() => onListo(lanzamiento?.id ?? null)}>‹ Sello</button>
      <h1 className="titulo-grande">{lanzamiento ? 'Editar' : 'Nuevo lanzamiento'}</h1>
      <div className="portada-elegir">
        {portada && <img src={portada} alt="Portada elegida" className="portada-real" />}
        <label className="button ghost file-button"><Ic n="foto" /> {portada ? 'Cambiar portada' : 'Poner portada'}
          <input type="file" accept="image/*" onChange={(e) => void elegirPortada(e.target.files?.[0])} />
        </label>
        {portada && <button type="button" className="link" onClick={() => setPortada(null)}>Quitar</button>}
      </div>
      <label>Título<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} required autoFocus={!lanzamiento} /></label>
      <label>Artista<input value={f.artist} onChange={(e) => setF({ ...f, artist: e.target.value })} maxLength={80} required placeholder="Ej.: León" /></label>
      <div className="chips">{TIPOS_LANZAMIENTO.map((t) => <button key={t.id} type="button" className={f.kind === t.id ? 'chip on' : 'chip'} onClick={() => setF({ ...f, kind: t.id })}>{t.label}</button>)}</div>
      <div className="fila-campos">
        <label>Salida<input type="date" value={f.release_date} onChange={(e) => setF({ ...f, release_date: e.target.value })} /></label>
        <label>Catálogo<input value={f.catalog_no} onChange={(e) => setF({ ...f, catalog_no: e.target.value })} placeholder="DANZ001" maxLength={20} /></label>
      </div>
      <label>Lo lleva
        <select value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>
          <option value="">Nadie en concreto</option>
          {miembros.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
        </select>
      </label>
      <fieldset className="lanzamiento-publico">
        <legend className="ficha-label">¿A quién le salta?</legend>
        <div className="chips">
          {([['todos', 'Todo el colectivo'], ['areas', 'Secciones'], ['personas', 'Personas']] as const).map(([id, texto]) => (
            <button key={id} type="button" className={publico === id ? 'chip on' : 'chip'} aria-pressed={publico === id} onClick={() => setPublico(id)}>{texto}</button>
          ))}
        </div>
        {publico === 'areas' && (listaSecciones.length
          ? <div className="chips">{listaSecciones.map((a) => <button key={a} type="button" className={areas.includes(a) ? 'chip on' : 'chip'} aria-pressed={areas.includes(a)} onClick={() => setAreas(alternar(areas, a))}>{a}</button>)}</div>
          : <p className="muted small">Aún nadie tiene secciones puestas. Elige personas o todo el colectivo.</p>)}
        {publico === 'personas' && (
          <div className="chips">{miembros.map((m) => <button key={m.id} type="button" className={personas.includes(m.id) ? 'chip on' : 'chip'} aria-pressed={personas.includes(m.id)} onClick={() => setPersonas(alternar(personas, m.id))}>{m.display_name}</button>)}</div>
        )}
        <p className="muted small">{publico === 'todos' ? 'Lo ven todos en el Google Calendar «DANZ Sello».' : 'Además, les llega como invitación a su propio Google Calendar.'}</p>
      </fieldset>
      <fieldset className="lanzamiento-publico">
        <legend className="ficha-label">Recordatorios</legend>
        <div className="chips">
          {RECORDATORIOS.map((r) => <button key={r.id} type="button" className={avisos.includes(r.id) ? 'chip on' : 'chip'} aria-pressed={avisos.includes(r.id)} onClick={() => setAvisos(alternar(avisos, r.id))}>{r.label}</button>)}
        </div>
        <p className="muted small">Llegan como aviso de la app al móvil a quienes les salta.</p>
      </fieldset>
      <p className="ficha-label">Enlaces <span className="muted small">(cuando existan)</span></p>
      {PLATAFORMAS.map((p) => (
        <label key={p.id} className="enlace-campo">{p.label}<input value={enlaces[p.id] ?? ''} onChange={(e) => setEnlaces({ ...enlaces, [p.id]: e.target.value })} placeholder="https://…" inputMode="url" /></label>
      ))}
      <label>Notas<textarea className="motivo" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={10000} placeholder="Opcional: distribuidora, colaboraciones, ideas de promo…" /></label>
      {!lanzamiento && <p className="muted small">Se crea con la lista de tareas habitual y sus fechas, contadas desde el día de salida.</p>}
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button" disabled={!f.title.trim() || !f.artist.trim()}>Guardar</button>
    </form>
  )
}
