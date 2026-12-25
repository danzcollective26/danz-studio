// La reunión en marcha (sala compartida) y su acta al cerrarla.
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { Ic } from '../brand/Ic'
import { IconoCheck, IconoDebate, IconoPausa, IconoVideo } from '../brand/Iconos'
import { duracionReal, errorReunion, quienEsta, reloj, textoActa, tiempoPunto, type Punto } from '../domain/reuniones'
import { hoyMadrid } from '../domain/material'
import { enlaceSala } from '../useLlamadas'
import { TareasDeReunion } from './Tareas'
import { type EnVivo, COLUMNA, REACCIONES, ICONO_VIVO, type DetalleProps } from './reunionBase'

function useAhora(activo: boolean, cada = 1000) {
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    if (!activo) return
    const t = window.setInterval(() => setAhora(Date.now()), cada)
    return () => window.clearInterval(t)
  }, [activo, cada])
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

/** Quién está y dónde. Cada uno elige «en el estudio» o «desde casa» (que abre la videollamada). */
function Presentes({ member, base, datos, setError }: Pick<DetalleProps, 'member' | 'base' | 'datos' | 'setError'>) {
  const { reunion, presencias } = datos
  const ahora = useAhora(true, 15000)
  const yo = presencias.find((p) => p.member_id === member.id)
  const { estudio, casa } = quienEsta(presencias, ahora)
  const [marcar, setMarcar] = useState(false)
  const enlace = enlaceSala({ room: reunion.room ?? `danz-reunion-${reunion.id.slice(0, 12)}`, kind: 'video' }, member.display_name)

  // Desde casa, el móvil avisa de que sigues conectado cada 45 s.
  useEffect(() => {
    if (yo?.place !== 'casa' || !supabase) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void supabase?.rpc('studio_meeting_join', { p_meeting: reunion.id, p_place: 'casa' })
    }, 45000)
    return () => window.clearInterval(t)
  }, [yo?.place, reunion.id])

  async function entrar(place: 'estudio' | 'casa', quien?: string) {
    if (!supabase) return
    const { error } = await supabase.rpc('studio_meeting_join', { p_meeting: reunion.id, p_place: place, p_member: quien ?? null })
    if (error) setError(errorReunion(error.message)); else void datos.recargar()
  }
  async function salir(quien?: string) {
    if (!supabase) return
    const { error } = await supabase.rpc('studio_meeting_leave', { p_meeting: reunion.id, p_member: quien ?? null })
    if (error) setError(errorReunion(error.message)); else void datos.recargar()
  }

  return (
    <div className="card presencia">
      {!yo || (yo.place === 'casa' && !casa.includes(member.id)) ? (
        <>
          <p className="ficha-label">¿Dónde estás?</p>
          <div className="presencia-elegir">
            {reunion.mode !== 'online' && <button type="button" className="button ghost" onClick={() => void entrar('estudio')}><Ic n="edificio" /> En el estudio</button>}
            <a className="button ghost" href={enlace} target="_blank" rel="noopener noreferrer" onClick={() => void entrar('casa')}><IconoVideo className="boton-icono" /> Desde casa</a>
          </div>
        </>
      ) : (
        <div className="presencia-yo">
          <span>{yo.place === 'estudio' ? <><Ic n="edificio" /> Estás en el estudio</> : <><Ic n="casa" /> Estás desde casa</>}</span>
          {yo.place === 'casa' && <a className="button" href={enlace} target="_blank" rel="noopener noreferrer"><IconoVideo className="boton-icono" /> Abrir la videollamada</a>}
          <button type="button" className="chip" onClick={() => void entrar(yo.place === 'estudio' ? 'casa' : 'estudio')}>{yo.place === 'estudio' ? 'Estoy en casa' : 'Estoy en el estudio'}</button>
        </div>
      )}
      <div className="presencia-grupos">
        <div><p className="presencia-titulo"><Ic n="edificio" /> En el estudio <span>{estudio.length}</span></p><p className="small">{estudio.length ? estudio.map(base.nombre).join(', ') : '—'}</p></div>
        <div><p className="presencia-titulo"><Ic n="casa" /> Desde casa <span>{casa.length}</span></p><p className="small">{casa.length ? casa.map(base.nombre).join(', ') : '—'}</p></div>
      </div>
      {reunion.mode !== 'online' && (
        <>
          <button type="button" className="enlace-suave" onClick={() => setMarcar((v) => !v)}>{marcar ? 'Listo' : '¿Hay alguien en el estudio sin móvil? Márcalo'}</button>
          {marcar && (
            <div className="chips presentes">
              {base.miembros.filter((m) => m.id !== member.id && !casa.includes(m.id)).map((m) => {
                const esta = estudio.includes(m.id)
                return <button key={m.id} type="button" className={esta ? 'chip on' : 'chip'} aria-pressed={esta} onClick={() => void (esta ? salir(m.id) : entrar('estudio', m.id))}>{m.display_name}</button>
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Opiniones en directo: reacciones de un toque, manos levantadas y comentarios, con la casa para los de casa. */
function EnDirecto({ member, base, datos, actual, setError }: Pick<DetalleProps, 'member' | 'base' | 'datos' | 'setError'> & { actual: Punto | null }) {
  const { reunion, vivo, presencias } = datos
  const [texto, setTexto] = useState('')
  const enCasa = new Set(presencias.filter((p) => p.place === 'casa').map((p) => p.member_id))
  const delPunto = vivo.filter((v) => v.point_id === (actual?.id ?? null))
  const manos = vivo.filter((v) => v.kind === 'mano' && !v.resolved_at)
  const cuenta = (k: EnVivo['kind']) => new Set(delPunto.filter((v) => v.kind === k).map((v) => v.member_id)).size
  const feed = delPunto.filter((v) => v.kind === 'comentario' || v.kind === 'duda' || v.body).slice(0, 20)

  async function enviar(kind: EnVivo['kind'], body: string | null = null) {
    if (!supabase) return
    if (kind === 'mano' && manos.some((m) => m.member_id === member.id)) return
    const { error } = await supabase.from('studio_meeting_live').insert({ meeting_id: reunion.id, point_id: actual?.id ?? null, member_id: member.id, kind, body })
    if (error) { setError(errorReunion(error.message)); return }
    void datos.recargar()
  }
  async function bajar(id: string) {
    if (!supabase) return
    await supabase.from('studio_meeting_live').update({ resolved_at: new Date().toISOString() }).eq('id', id)
    void datos.recargar()
  }

  return (
    <div className="card en-directo">
      <p className="ficha-label">Opina en directo {actual ? `sobre «${actual.title}»` : ''}</p>
      {manos.length > 0 && (
        <ul className="manos">
          {manos.map((m) => (
            <li key={m.id}><Ic n="mano" /> <strong>{base.nombre(m.member_id)}</strong>{enCasa.has(m.member_id) ? <> <Ic n="casa" /></> : ''} quiere hablar
              <button type="button" className="mini" onClick={() => void bajar(m.id)}>{m.member_id === member.id ? 'Bajar' : 'Ya ha hablado'}</button></li>
          ))}
        </ul>
      )}
      <div className="reacciones">
        {REACCIONES.map((r) => (
          <button key={r.id} type="button" className="chip" onClick={() => void enviar(r.id)}>
            <Ic n={r.icono} /> {r.label}{(r.id === 'acuerdo' || r.id === 'desacuerdo') && cuenta(r.id) > 0 ? ` · ${cuenta(r.id)}` : ''}
          </button>
        ))}
      </div>
      <form className="fila-anadir" onSubmit={(e: FormEvent) => { e.preventDefault(); if (texto.trim()) { void enviar('comentario', texto.trim().slice(0, 500)); setTexto('') } }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu opinión…" maxLength={2000} aria-label="Tu opinión en directo" />
        <button className="button ghost" disabled={!texto.trim()}>Enviar</button>
      </form>
      {feed.length > 0 && (
        <ul className="vivo-lista">
          {feed.map((v) => (
            <li key={v.id}><Ic n={ICONO_VIVO[v.kind]} /> <strong>{base.nombre(v.member_id)}</strong>{enCasa.has(v.member_id) ? <span className="vivo-casa"> <Ic n="casa" /></span> : ''}: {v.body ?? (v.kind === 'duda' ? 'tiene una duda' : '')}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Sala({ member, base, datos, error, setError }: DetalleProps) {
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
          <p className="eyebrow">En directo · tema {Math.min(hecho + 1, puntos.length)} de {puntos.length}</p>
          <h1 className="sala-titulo">{reunion.title}</h1>
        </div>
      </header>

      <Presentes member={member} base={base} datos={datos} setError={setError} />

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
          <label>Qué se decide<textarea className="motivo" value={acta} onChange={(e) => setActa(e.target.value)} onBlur={() => void guardarActa()} maxLength={10000} placeholder="El acuerdo en una o dos frases" /></label>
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
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: reservar el equipo de sonido" maxLength={1000} aria-label="Tarea acordada" />
            <div className="fila-campos">
              <select value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Responsable">
                <option value="">¿Quién?</option>
                {base.miembros.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
              </select>
              <input type="date" value={para} min={hoyMadrid()} onChange={(e) => setPara(e.target.value)} aria-label="Para cuándo (opcional)" />
            </div>
            <button className="button ghost" disabled={ocupado || texto.trim().length < 3}>Apuntar la tarea</button>
          </form>
          <div className="fila-botones">
            <button type="button" className="button" disabled={ocupado} onClick={() => void siguiente('hablado')}>Hecho, siguiente</button>
            <button type="button" className="button ghost" disabled={ocupado} onClick={() => void siguiente('aplazado')}><IconoPausa className="boton-icono" /> Aplazar</button>
          </div>
          <button type="button" className="chip mas-tiempo" onClick={() => void masTiempo()}>+5 minutos</button>
        </div>
      ) : (
        <div className="card">
          <h2 className="ficha-sub">No quedan temas</h2>
          <p className="muted">Podéis cerrar la reunión y hacer el acta.</p>
        </div>
      )}

      <EnDirecto member={member} base={base} datos={datos} actual={actual} setError={setError} />

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">Orden del día</h2>
        <ol className="orden mini-orden">
          {puntos.map((p, i) => (
            <li key={p.id} className={`orden-fila ${p.id === reunion.current_point ? 'ahora' : p.status}`}>
              <span className="orden-num">{p.status === 'hablado' ? <Ic n="check" /> : p.status === 'aplazado' ? <Ic n="pausa" /> : i + 1}</span>
              <span className="orden-titulo">{p.title}</span>
              <span className="muted small">{p.status === 'hablado' && p.started_at && p.ended_at ? `${duracionReal(p.started_at, p.ended_at)}′ de ${p.minutes}′` : `${p.minutes}′`}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="card cerrar-reunion">
        <label>Algo más para el acta <span className="muted small">(opcional)</span><textarea className="motivo" value={resumen} onChange={(e) => setResumen(e.target.value)} maxLength={20000} placeholder="Ambiente, próxima fecha, lo que quede pendiente…" /></label>
        <button type="button" className="button" disabled={ocupado} onClick={() => { if (window.confirm('¿Cerrar la reunión? El acta ya no se podrá cambiar.')) void cerrar() }}>Cerrar reunión y hacer el acta</button>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      <p className="muted small center">Todo se ve en los móviles de todos en unos segundos, estéis en el estudio o en casa.</p>
    </section>
  )
}

export function Acta({ member, base, datos, onVolver }: DetalleProps) {
  const { reunion, puntos, acuerdos, presencias } = datos
  const [copiado, setCopiado] = useState(false)
  const [movidas, setMovidas] = useState<Record<string, string>>({})
  const texto = textoActa(reunion, puntos, acuerdos, base.nombre, presencias.filter((p) => p.place === 'casa').map((p) => p.member_id))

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
      <TareasDeReunion reunion={reunion.id} member={member} version={reunion.ai_minutes_at} />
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

// ——— Ficha en directo para la Mesa e Inicio ———
