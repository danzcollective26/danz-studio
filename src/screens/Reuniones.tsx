import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { TareasDeReunion } from './Tareas'
import { Ic, type NombreIcono } from '../brand/Ic'
import {
  HORAS_CITA, MAX_FECHAS, aLocal, desdeLocal, diaLargo, duracionReal, errorReunion, fechaHora, hora, minutosTotales, nombreMes,
  citados, estaCitado, opcionesCita, opcionesPorDia, quienEsta, recuentoAsistencia, recuentoCita, reloj, semanasDelMes, textoActa, tiempoPunto,
  type Acuerdo, type Asistencia, type Opcion, type Presencia, type Punto, type Reunion, type Voto,
} from '../domain/reuniones'
import { hoyMadrid } from '../domain/material'
import { IconoCalendario, IconoCheck, IconoDebate, IconoPausa, IconoPizarra, IconoVideo } from '../brand/Iconos'
import { enlaceSala } from './Llamada'
import { useCapa } from '../atras'
import { SinConexion } from '../SinConexion'
import { normalizarHora, textoVisto } from '../domain/resumen'
import { Escuchar } from './Escuchar'

type MiembroBreve = { id: string; display_name: string }
type Visto = { member_id: string; kind: string; times: number; last_at: string }
type Idea = { id: string; title: string; board_column: string }
type Vista = { tipo: 'lista' } | { tipo: 'proponer' } | { tipo: 'reunion'; id: string }
type EnVivo = { id: string; point_id: string | null; member_id: string; kind: 'comentario' | 'acuerdo' | 'desacuerdo' | 'mano' | 'duda'; body: string | null; resolved_at: string | null; created_at: string }

const COLUMNA: Record<string, string> = { nuevas: 'Nueva', debate: 'En debate', aceptadas: 'Aceptada', aparcadas: 'Aparcada' }
const RESPUESTAS: { id: Voto['answer']; icono: NombreIcono; label: string }[] = [
  { id: 'si', icono: 'check', label: 'Me viene bien' },
  { id: 'quizas', icono: 'quizas', label: 'Si hace falta' },
  { id: 'no', icono: 'cruz', label: 'No puedo' },
]
const REACCIONES: { id: EnVivo['kind']; icono: NombreIcono; label: string }[] = [
  { id: 'acuerdo', icono: 'check', label: 'De acuerdo' },
  { id: 'desacuerdo', icono: 'cruz', label: 'En contra' },
  { id: 'mano', icono: 'mano', label: 'Quiero hablar' },
  { id: 'duda', icono: 'duda', label: 'Tengo una duda' },
]
const ICONO_VIVO: Record<EnVivo['kind'], NombreIcono> = { comentario: 'bocadillo', acuerdo: 'check', desacuerdo: 'cruz', mano: 'mano', duda: 'duda' }

/** Aviso al móvil del resto del colectivo (la función comprueba que te toca a ti avisar). */
function avisar(tipo: 'propuesta' | 'fijada' | 'empieza', id: string) {
  void supabase?.functions.invoke('avisos', { method: 'POST', body: { accion: 'reunion', tipo, id } }).catch(() => null)
}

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

/** Calendario de un mes. En modo varios se marcan y desmarcan días; en modo uno, se elige un día. */
function Calendario({ marcados, onCambiar, varios }: { marcados: string[]; onCambiar: (dias: string[]) => void; varios: boolean }) {
  const hoy = hoyMadrid()
  const [mes, setMes] = useState(() => {
    const ref = marcados[0] ?? hoy
    return { anio: Number(ref.slice(0, 4)), mes0: Number(ref.slice(5, 7)) - 1 }
  })
  const mover = (d: number) => setMes((m) => {
    const t = m.mes0 + d
    return { anio: m.anio + Math.floor(t / 12), mes0: ((t % 12) + 12) % 12 }
  })
  const esteMes = Number(hoy.slice(0, 4)) * 12 + Number(hoy.slice(5, 7)) - 1
  const tocar = (dia: string) => {
    if (!varios) { onCambiar([dia]); return }
    onCambiar(marcados.includes(dia) ? marcados.filter((d) => d !== dia) : [...marcados, dia].sort())
  }
  return (
    <div className="calendario">
      <div className="calendario-cabeza">
        <button type="button" className="mini" aria-label="Mes anterior" disabled={mes.anio * 12 + mes.mes0 <= esteMes} onClick={() => mover(-1)}>‹</button>
        <strong className="calendario-mes">{nombreMes(mes.anio, mes.mes0)}</strong>
        <button type="button" className="mini" aria-label="Mes siguiente" disabled={mes.anio * 12 + mes.mes0 >= esteMes + 5} onClick={() => mover(1)}>›</button>
      </div>
      <div className="calendario-rejilla" role="grid">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <span key={d} className="calendario-dia-semana">{d}</span>)}
        {semanasDelMes(mes.anio, mes.mes0).flat().map((dia, i) => dia ? (
          <button
            key={dia} type="button" role="gridcell"
            className={`calendario-dia${marcados.includes(dia) ? ' on' : ''}${dia === hoy ? ' hoy' : ''}`}
            disabled={dia < hoy} aria-pressed={marcados.includes(dia)} aria-label={dia}
            onClick={() => tocar(dia)}
          >{Number(dia.slice(8))}</button>
        ) : <span key={`h${i}`} />)}
      </div>
    </div>
  )
}

/** Horas: las habituales en un toque y una hora a medida. */
function Horas({ elegidas, onCambiar, varias }: { elegidas: string[]; onCambiar: (h: string[]) => void; varias: boolean }) {
  const [otra, setOtra] = useState('')
  const lista = [...new Set([...HORAS_CITA, ...elegidas])].sort()
  const tocar = (h: string) => onCambiar(varias ? (elegidas.includes(h) ? elegidas.filter((x) => x !== h) : [...elegidas, h].sort()) : [h])
  // Hora escrita a mano (D073): 19, 19:30, 1930, 7.30…
  const anadir = () => {
    const h = normalizarHora(otra)
    if (!h) return
    onCambiar(varias ? [...new Set([...elegidas, h])].sort() : [h])
    setOtra('')
  }
  return (
    <div className="horas">
      <div className="chips">
        {lista.map((h) => <button key={h} type="button" className={elegidas.includes(h) ? 'chip on' : 'chip'} aria-pressed={elegidas.includes(h)} onClick={() => tocar(h)}>{h}</button>)}
      </div>
      <div className="fila-anadir">
        <input
          type="text" inputMode="numeric" value={otra} placeholder="Escribe la hora: 19:30" aria-label="Escribe otra hora" maxLength={6}
          className={otra && !normalizarHora(otra) ? 'hora-mal' : undefined}
          onChange={(e) => setOtra(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); anadir() } }}
        />
        <button type="button" className="button ghost" disabled={!normalizarHora(otra)} onClick={anadir}>+ Añadir</button>
      </div>
      {otra && !normalizarHora(otra) && <p className="small aviso-hora">Escribe la hora así: 19, 19:30 o 1930.</p>}
    </div>
  )
}

/** A quién se cita (D071): a todo el colectivo o a quien elijas; quien convoca siempre va incluido. */
function ElegirCitados({ miembros, yo, valor, onCambiar }: { miembros: MiembroBreve[]; yo: string; valor: string[] | null; onCambiar: (v: string[] | null) => void }) {
  const elegidos = valor ?? []
  const tocar = (id: string) => {
    if (id === yo) return
    onCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id])
  }
  return (
    <div className="citados">
      <div className="como-fecha" role="radiogroup" aria-label="A quién citas">
        <button type="button" role="radio" aria-checked={valor === null} className={`como-opcion${valor === null ? ' on' : ''}`} onClick={() => onCambiar(null)}>
          <strong><Ic n="gente" /> A todo el colectivo</strong><span>Les llega el aviso a todos y todos confirman.</span>
        </button>
        <button type="button" role="radio" aria-checked={valor !== null} className={`como-opcion${valor !== null ? ' on' : ''}`} onClick={() => onCambiar(valor ?? [yo])}>
          <strong><Ic n="mano" /> Elegir a quién</strong><span>Solo los citados reciben el aviso. El resto la ve, pero sin avisos.</span>
        </button>
      </div>
      {valor !== null && (
        <>
          <div className="chips citados-chips">
            {miembros.map((m) => {
              const on = m.id === yo || elegidos.includes(m.id)
              return <button key={m.id} type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} disabled={m.id === yo} onClick={() => tocar(m.id)}>{m.display_name}{m.id === yo ? ' (tú)' : ''}</button>
            })}
          </div>
          <p className="muted small">{new Set([yo, ...elegidos]).size} citados</p>
        </>
      )}
    </div>
  )
}

function Proponer({ member, base, onVolver, onCreada }: { member: Member; base: Base; onVolver: () => void; onCreada: (id: string) => void }) {
  const [invitados, setInvitados] = useState<string[] | null>(null)
  const [titulo, setTitulo] = useState('Reunión del colectivo')
  const [dias, setDias] = useState<string[]>([])
  const [horas, setHoras] = useState<string[]>(['20:00'])
  // Votando, cada día tiene sus propias horas (D072).
  const [horasDia, setHorasDia] = useState<Record<string, string[]>>({})
  const [ultimas, setUltimas] = useState<string[]>(['20:00'])
  const [modo, setModo] = useState<'mixta' | 'online'>('mixta')
  const [lugar, setLugar] = useState('Estudio')
  const [temas, setTemas] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [como, setComo] = useState<'fija' | 'votar'>('fija')
  // Con fecha fija se elige un día y una hora; votando, varios.
  const elegirComo = (c: 'fija' | 'votar') => {
    setComo(c)
    if (c === 'fija') { setDias((d) => d.slice(0, 1)); setHoras((h) => h.slice(0, 1).length ? h.slice(0, 1) : ['20:00']) }
    else setHorasDia(Object.fromEntries(dias.map((d) => [d, horasDia[d] ?? horas])))
  }
  // Al marcar un día nuevo, se le ponen las últimas horas que elegiste; luego las cambias para ese día.
  const cambiarDias = (nuevos: string[]) => {
    setDias(nuevos)
    if (como === 'votar') setHorasDia((h) => Object.fromEntries(nuevos.map((d) => [d, h[d] ?? ultimas])))
  }
  const cambiarHorasDia = (dia: string, h: string[]) => {
    setHorasDia((prev) => ({ ...prev, [dia]: h }))
    if (h.length) setUltimas(h)
  }
  const opciones = como === 'votar'
    ? opcionesPorDia(Object.fromEntries(dias.map((d) => [d, horasDia[d] ?? []])))
    : opcionesCita(dias, horas)
  const demasiadas = opciones.length > MAX_FECHAS

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !opciones.length || demasiadas) return
    setEnviando(true)
    const { data, error: e } = await supabase.rpc('studio_meeting_propose', {
      p_title: titulo, p_description: temas, p_place: lugar, p_mode: modo, p_options: opciones.map((o) => o.iso),
      p_invitees: invitados ? [...new Set([member.id, ...invitados])] : null,
    })
    setEnviando(false)
    if (e || !data) { setError(errorReunion(e?.message)); return }
    avisar(opciones.length === 1 ? 'fijada' : 'propuesta', data as string)
    onCreada(data as string)
  }

  return (
    <form className="stack" onSubmit={enviar}>
      <button type="button" className="volver" onClick={onVolver}>‹ Reuniones</button>
      <header className="hero">
        <p className="eyebrow">Paso 1 de 3 · Proponer</p>
        <h1 className="titulo-grande">Nueva reunión</h1>
        <p className="muted">No empieza nada todavía: se avisa a todos y cada uno confirma o vota.</p>
      </header>
      <label>Nombre<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} /></label>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿Cómo se decide la fecha?</h2>
        <div className="como-fecha" role="radiogroup" aria-label="Cómo se decide la fecha">
          <button type="button" role="radio" aria-checked={como === 'fija'} className={`como-opcion${como === 'fija' ? ' on' : ''}`} onClick={() => elegirComo('fija')}>
            <strong><Ic n="chincheta" /> Fecha fija</strong><span>Eliges día y hora y se avisa a todos para que confirmen.</span>
          </button>
          <button type="button" role="radio" aria-checked={como === 'votar'} className={`como-opcion${como === 'votar' ? ' on' : ''}`} onClick={() => elegirComo('votar')}>
            <strong><Ic n="voto" /> Que voten</strong><span>Propones varias fechas y cada uno vota cuál le viene. Luego fijas la ganadora.</span>
          </button>
        </div>
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">{como === 'fija' ? '¿Qué día?' : '¿Qué días?'} <span>{como === 'fija' ? 'toca uno' : 'marca varios'}</span></h2>
        <Calendario marcados={dias} onCambiar={cambiarDias} varios={como === 'votar'} />
      </div>
      {como === 'fija' ? (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">¿A qué hora? <span>una</span></h2>
          <Horas elegidas={horas} onCambiar={setHoras} varias={false} />
        </div>
      ) : (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">¿A qué horas? <span>cada día las suyas</span></h2>
          {dias.length === 0 && <p className="muted small">Marca primero los días en el calendario.</p>}
          {[...dias].sort().map((dia) => (
            <div key={dia} className={`dia-horas${(horasDia[dia] ?? []).length ? '' : ' vacio'}`}>
              <div className="dia-horas-cabeza">
                <strong>{diaLargo(desdeLocal(`${dia}T12:00`))}</strong>
                <button type="button" className="mini" aria-label={`Quitar el ${diaLargo(desdeLocal(`${dia}T12:00`))}`} onClick={() => cambiarDias(dias.filter((d) => d !== dia))}>✕</button>
              </div>
              <Horas elegidas={horasDia[dia] ?? []} onCambiar={(h) => cambiarHorasDia(dia, h)} varias />
              {!(horasDia[dia] ?? []).length && <p className="small aviso-hora">Elige al menos una hora para este día.</p>}
            </div>
          ))}
        </div>
      )}

      {opciones.length > 0 && (
        <div className={`cita-resumen${demasiadas ? ' mal' : ''}`}>
          <strong>{opciones.length === 1 ? (como === 'votar' ? 'Solo hay una fecha: quedará fijada (marca más para votar)' : 'Quedará fijada y se avisará a todos') : `${opciones.length} fechas para votar`}</strong>
          <span className="muted small">{demasiadas ? `Como mucho ${MAX_FECHAS}. Quita algún día u hora.` : opciones.map((o) => `${diaLargo(o.iso)} ${o.hora}`).join(' · ')}</span>
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿A quién citas?</h2>
        <ElegirCitados miembros={base.miembros} yo={member.id} valor={invitados} onCambiar={setInvitados} />
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo sin-margen">¿Dónde?</h2>
        <div className="chips">
          <button type="button" className={modo === 'mixta' ? 'chip on' : 'chip'} onClick={() => setModo('mixta')}><Ic n="edificio" /> Estudio + <Ic n="casa" /> online</button>
          <button type="button" className={modo === 'online' ? 'chip on' : 'chip'} onClick={() => setModo('online')}><Ic n="casa" /> Solo online</button>
        </div>
        {modo === 'mixta' && <label>Lugar<input value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={80} /></label>}
        <p className="muted small">Quien no pueda venir entra desde casa por videollamada y opina en directo.</p>
      </div>
      <label>¿De qué vais a hablar? <span className="muted small">(opcional)</span>
        <textarea className="motivo" value={temas} onChange={(e) => setTemas(e.target.value)} maxLength={5000} placeholder="Fiesta de enero, cuota, sello…" />
      </label>
      {error && <p role="alert" className="alert">{error}</p>}
      <button className="button grande" disabled={enviando || !opciones.length || demasiadas || !titulo.trim()}>
        {enviando ? 'Enviando…' : opciones.length === 1 ? <><Ic n="chincheta" /> Fijar la reunión y avisar a todos</> : opciones.length ? <><Ic n="voto" /> Enviar las {opciones.length} fechas a votación</> : 'Marca al menos un día'}
      </button>
    </form>
  )
}

type Base = ReturnType<typeof useBase>

function useReunion(id: string) {
  const [reunion, setReunion] = useState<Reunion | null>(null)
  const [puntos, setPuntos] = useState<Punto[]>([])
  const [acuerdos, setAcuerdos] = useState<Acuerdo[]>([])
  const [opciones, setOpciones] = useState<Opcion[]>([])
  const [votos, setVotos] = useState<Voto[]>([])
  const [presencias, setPresencias] = useState<Presencia[]>([])
  const [vivo, setVivo] = useState<EnVivo[]>([])
  const [asistencia, setAsistencia] = useState<Asistencia[]>([])
  const [vistos, setVistos] = useState<Visto[]>([])
  const recargar = useCallback(async () => {
    if (!supabase) return
    const [r, p, a, o, v, pr, l, rs, vs] = await Promise.all([
      supabase.from('studio_meetings').select('*').eq('id', id).maybeSingle(),
      supabase.from('studio_meeting_points').select('id, position, title, minutes, status, outcome, started_at, ended_at, board_item_id').eq('meeting_id', id).order('position'),
      supabase.from('studio_meeting_actions').select('id, point_id, text, owner_member_id, due_on').eq('meeting_id', id).order('created_at'),
      supabase.from('studio_meeting_options').select('id, starts_at').eq('meeting_id', id).order('starts_at'),
      supabase.from('studio_meeting_votes').select('option_id, member_id, answer').eq('meeting_id', id),
      supabase.from('studio_meeting_presence').select('member_id, place, last_seen').eq('meeting_id', id),
      supabase.from('studio_meeting_live').select('id, point_id, member_id, kind, body, resolved_at, created_at').eq('meeting_id', id).order('created_at', { ascending: false }).limit(80),
      supabase.from('studio_meeting_rsvps').select('member_id, answer, auto').eq('meeting_id', id),
      supabase.from('studio_seen').select('member_id, kind, times, last_at').eq('ref_id', id),
    ])
    setVistos((vs.data ?? []) as Visto[])
    setAsistencia((rs.data ?? []) as Asistencia[])
    setReunion((r.data ?? null) as Reunion | null)
    setPuntos((p.data ?? []) as Punto[])
    setAcuerdos((a.data ?? []) as Acuerdo[])
    setOpciones((o.data ?? []) as Opcion[])
    setVotos((v.data ?? []) as Voto[])
    setPresencias((pr.data ?? []) as Presencia[])
    setVivo((l.data ?? []) as EnVivo[])
  }, [id])
  useEffect(() => { void recargar() }, [recargar])
  // En directo, cada móvil se pone al día solo; votando, un poco más despacio.
  useEffect(() => {
    if (reunion?.status !== 'en_curso' && reunion?.status !== 'propuesta') return
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void recargar() }, reunion.status === 'en_curso' ? 5000 : 20000)
    return () => window.clearInterval(t)
  }, [reunion?.status, recargar])
  return { reunion, puntos, acuerdos, opciones, votos, presencias, vivo, asistencia, vistos, recargar }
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

type DetalleProps = {
  member: Member
  base: Base
  datos: ReturnType<typeof useReunion> & { reunion: Reunion }
  onVolver: () => void
  error: string | null
  setError: (e: string | null) => void
}

const puedeGestionar = (reunion: Reunion, member: Member) => reunion.created_by === member.id || member.role === 'admin'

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

function Acta({ member, base, datos, onVolver }: DetalleProps) {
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

type Viva = { id: string; title: string; status: 'propuesta' | 'en_curso' | 'preparada'; scheduled_at: string; mode: string | null; place: string | null; current_point: string | null; votado: boolean; estudio: number; casa: number; punto: string | null }

/** La reunión en directo (o la que espera tu voto), para enseñarla arriba en la Mesa e Inicio. */
export function useReunionViva(memberId: string) {
  const [viva, setViva] = useState<Viva | null>(null)
  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('studio_meetings').select('id, title, status, scheduled_at, mode, place, current_point, invitees')
      .in('status', ['en_curso', 'propuesta', 'preparada']).order('status').order('created_at', { ascending: false }).limit(15)
    // Las fichas de «confirma» y «vota» solo salen a los citados; la de «en directo», a todos.
    const todas = (data ?? []) as (Omit<Viva, 'votado' | 'estudio' | 'casa' | 'punto'> & { invitees: string[] | null })[]
    const lista = todas.filter((r) => r.status === 'en_curso' || estaCitado(r, memberId))
    const enCurso = lista.find((r) => r.status === 'en_curso')
    if (enCurso) {
      const [pr, pt] = await Promise.all([
        supabase.from('studio_meeting_presence').select('member_id, place, last_seen').eq('meeting_id', enCurso.id),
        enCurso.current_point ? supabase.from('studio_meeting_points').select('title').eq('id', enCurso.current_point).maybeSingle() : Promise.resolve({ data: null }),
      ])
      const q = quienEsta((pr.data ?? []) as Presencia[])
      setViva({ ...enCurso, votado: true, estudio: q.estudio.length, casa: q.casa.length, punto: (pt.data as { title?: string } | null)?.title ?? null })
      return
    }
    // Reuniones con fecha (próximas 2 semanas) sin tu confirmación, y luego las que esperan tu voto.
    const conFecha = lista.filter((r) => r.status === 'preparada' && Date.parse(r.scheduled_at) > Date.now() - 3_600_000 && Date.parse(r.scheduled_at) < Date.now() + 14 * 86_400_000)
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    if (conFecha.length) {
      const { data: confirmadas } = await supabase.from('studio_meeting_rsvps').select('meeting_id').eq('member_id', memberId).in('meeting_id', conFecha.map((p) => p.id))
      const hechas = new Set(((confirmadas ?? []) as { meeting_id: string }[]).map((v) => v.meeting_id))
      const sinConfirmar = conFecha.find((p) => !hechas.has(p.id))
      if (sinConfirmar) { setViva({ ...sinConfirmar, votado: true, estudio: 0, casa: 0, punto: null }); return }
    }
    const propuestas = lista.filter((r) => r.status === 'propuesta')
    if (!propuestas.length) { setViva(null); return }
    const { data: mios } = await supabase.from('studio_meeting_votes').select('meeting_id').eq('member_id', memberId).in('meeting_id', propuestas.map((p) => p.id))
    const votadas = new Set(((mios ?? []) as { meeting_id: string }[]).map((v) => v.meeting_id))
    const pendiente = propuestas.find((p) => !votadas.has(p.id))
    setViva(pendiente ? { ...pendiente, votado: false, estudio: 0, casa: 0, punto: null } : null)
  }, [memberId])
  useEffect(() => {
    void cargar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void cargar() }, 30000)
    return () => window.clearInterval(t)
  }, [cargar])
  return viva
}

export function FichaReunion({ viva, onAbrir }: { viva: Viva; onAbrir: (id: string) => void }) {
  if (viva.status === 'en_curso') {
    return (
      <button type="button" className="ficha-reunion en-directo" onClick={() => onAbrir(viva.id)}>
        <span className="ficha-reunion-cabeza"><span className="reunion-luz" aria-hidden="true" /> EN DIRECTO</span>
        <strong className="ficha-reunion-titulo">{viva.title}</strong>
        {viva.punto && <span className="ficha-reunion-punto">Ahora: {viva.punto}</span>}
        <span className="ficha-reunion-pie">
          {viva.mode !== 'online' && <span><Ic n="edificio" /> {viva.estudio} en el estudio</span>}
          <span><Ic n="casa" /> {viva.casa} desde casa</span>
          <span className="ficha-reunion-entrar">Entrar ›</span>
        </span>
      </button>
    )
  }
  if (viva.status === 'preparada') {
    return (
      <button type="button" className="ficha-reunion confirmar" onClick={() => onAbrir(viva.id)}>
        <span className="ficha-reunion-cabeza"><Ic n="mano" /> CONFIRMA TU ASISTENCIA</span>
        <strong className="ficha-reunion-titulo">{viva.title}</strong>
        <span className="ficha-reunion-pie"><span>{diaLargo(viva.scheduled_at)} · {hora(viva.scheduled_at)}</span><span className="ficha-reunion-entrar">¿Vienes? ›</span></span>
      </button>
    )
  }
  return (
    <button type="button" className="ficha-reunion votar" onClick={() => onAbrir(viva.id)}>
      <span className="ficha-reunion-cabeza"><Ic n="calendario" /> FALTA TU VOTO</span>
      <strong className="ficha-reunion-titulo">{viva.title}</strong>
      <span className="ficha-reunion-pie"><span>¿Qué día te viene bien?</span><span className="ficha-reunion-entrar">Votar ›</span></span>
    </button>
  )
}
