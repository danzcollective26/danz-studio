import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Ic } from '../brand/Ic'
import { activarAvisos, desactivarAvisos, estadoAvisos, probarAvisos, type EstadoAvisos } from '../pwa/push'

const TEXTO: Record<EstadoAvisos, string> = {
  no_disponible: 'Este navegador no permite avisos. Prueba con la app instalada en Chrome (Android) o en Safari (iPhone).',
  instalar_primero: 'En iPhone, los avisos solo funcionan con la app instalada: Compartir → «Añadir a pantalla de inicio» y ábrela desde el icono.',
  bloqueados: 'Los avisos están bloqueados. Actívalos en los ajustes del móvil (Notificaciones → DANZ Studio) y vuelve aquí.',
  apagados: 'De serie solo llegan decisiones importantes: fechas de reuniones, confirmar asistencia, eventos y comunicados importantes. Abajo eliges qué más quieres.',
  activos: 'Activados en este móvil. Abajo eliges qué quieres que te avise.',
}

/** Tarjeta para activar los avisos en el móvil. `compacta` se usa en Inicio como sugerencia. */
type Prefs = Record<string, boolean>
const OPCIONES: { id: string; label: string; detalle: string; serie: boolean }[] = [
  { id: 'empieza', label: 'Empieza una reunión', detalle: 'Para entrar desde casa', serie: true },
  { id: 'recordatorios', label: 'Recordatorios de reuniones', detalle: 'Votar fecha, confirmar asistencia y el mismo día', serie: true },
  { id: 'semana', label: 'Tu semana', detalle: 'Los lunes: tus tareas y lo que viene', serie: true },
  { id: 'eventos', label: 'Eventos del día', detalle: 'Fiestas, bolos, sesiones…', serie: true },
  { id: 'lanzamientos', label: 'Lanzamientos del sello', detalle: 'Los recordatorios de los que te tocan', serie: true },
  { id: 'comunicados', label: 'Comunicados importantes', detalle: 'Los marcados importantes o que piden respuesta', serie: true },
  { id: 'comunicados_todos', label: 'Todos los comunicados', detalle: 'También los normales', serie: false },
  { id: 'material', label: 'Material prestado', detalle: 'El día antes de devolver y si te retrasas', serie: false },
  { id: 'misiones', label: 'Misiones y tareas nuevas', detalle: 'Cuando te toca algo', serie: false },
  { id: 'hilos', label: 'Respuestas en tus ideas', detalle: 'Cuando alguien comenta en la Mesa', serie: false },
  { id: 'llamadas', label: 'Llamadas del colectivo', detalle: 'Cuando alguien abre una llamada', serie: false },
]

/** Qué quiere que le avise cada uno (D070). La votación y la fecha fijada de una reunión llegan siempre. */
function QueAvisar({ memberId }: { memberId: string }) {
  const [prefs, setPrefs] = useState<Prefs>({})
  const [guardado, setGuardado] = useState(false)
  useEffect(() => {
    void supabase?.from('studio_notify_prefs').select('prefs').eq('member_id', memberId).maybeSingle()
      .then(({ data }) => setPrefs(((data as { prefs?: Prefs } | null)?.prefs) ?? {}))
  }, [memberId])
  async function cambiar(id: string, valor: boolean) {
    const nuevas = { ...prefs, [id]: valor }
    setPrefs(nuevas)
    setGuardado(false)
    const { error } = await supabase!.from('studio_notify_prefs').upsert({ member_id: memberId, prefs: nuevas, updated_at: new Date().toISOString() })
    if (!error) setGuardado(true)
  }
  return (
    <div className="que-avisar">
      <p className="ficha-label">Qué quieres que te avise</p>
      <div className="que-avisar-fila fija"><span><strong><Ic n="calendario" /> Votación y fecha de reuniones</strong><span className="muted small">Llega siempre a todos</span></span><span className="que-avisar-siempre">Siempre</span></div>
      {OPCIONES.map((o) => {
        const on = prefs[o.id] ?? o.serie
        return (
          <label key={o.id} className="que-avisar-fila">
            <span><strong>{o.label}</strong><span className="muted small">{o.detalle}</span></span>
            <input type="checkbox" role="switch" className="interruptor" checked={on} onChange={(e) => void cambiar(o.id, e.target.checked)} />
          </label>
        )
      })}
      {guardado && <p className="muted small" role="status">Guardado ✓</p>}
    </div>
  )
}

export function AvisosCard({ compacta = false, onCerrar, memberId }: { compacta?: boolean; onCerrar?: () => void; memberId?: string }) {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)

  useEffect(() => { void estadoAvisos().then(setEstado).catch(() => setEstado('no_disponible')) }, [])
  if (!estado || (compacta && estado !== 'apagados')) return null

  async function activar() {
    setOcupado(true)
    setMensaje(null)
    try {
      const nuevo = await activarAvisos()
      setEstado(nuevo)
      if (nuevo === 'activos') setMensaje((await probarAvisos()) ? 'Te hemos enviado un aviso de prueba.' : 'Activados. Si no ves el aviso de prueba, revisa los ajustes de notificaciones.')
    } catch {
      setMensaje('No se han podido activar. Inténtalo de nuevo.')
    }
    setOcupado(false)
  }

  async function apagar() {
    setOcupado(true)
    setEstado(await desactivarAvisos())
    setOcupado(false)
  }

  if (compacta) {
    return (
      <div className="avisos-sugerencia">
        <div>
          <strong>¿Te avisamos?</strong>
          <span>Solo decisiones importantes: fechas de reuniones, eventos y comunicados importantes.</span>
        </div>
        <div className="fila-botones">
          <button type="button" className="button" disabled={ocupado} onClick={() => void activar()}>{ocupado ? '…' : 'Activar avisos'}</button>
          {onCerrar && <button type="button" className="button ghost" onClick={onCerrar}>Ahora no</button>}
        </div>
        {mensaje && <p className="muted small" role="status">{mensaje}</p>}
      </div>
    )
  }

  return (
    <section className="card stack">
      <h2>Avisos en el móvil</h2>
      <p className="muted">{TEXTO[estado]}</p>
      {estado === 'apagados' && <button type="button" className="button" disabled={ocupado} onClick={() => void activar()}>{ocupado ? 'Activando…' : 'Activar avisos'}</button>}
      {estado === 'activos' && (
        <div className="fila-botones">
          <button type="button" className="button ghost" disabled={ocupado} onClick={() => void probarAvisos().then((ok) => setMensaje(ok ? 'Aviso de prueba enviado.' : 'No se ha podido enviar. Inténtalo más tarde.'))}>Probar</button>
          <button type="button" className="button ghost" disabled={ocupado} onClick={() => void apagar()}>Desactivar</button>
        </div>
      )}
      {mensaje && <p className="muted small" role="status">{mensaje}</p>}
      {memberId && supabase && <QueAvisar memberId={memberId} />}
    </section>
  )
}

let cerradoEstaVez = false

/** Al abrir la app (D070): si los avisos no están activos, se pide activarlos. «Ahora no» solo vale hasta la próxima vez que se abra. */
export function AvisosImportantes() {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null)
  const [abierto, setAbierto] = useState(!cerradoEstaVez)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  useEffect(() => { void estadoAvisos().then(setEstado).catch(() => setEstado('no_disponible')) }, [])
  if (!abierto || !estado || estado === 'activos' || estado === 'no_disponible') return null

  const cerrar = () => { cerradoEstaVez = true; setAbierto(false) }
  async function activar() {
    setOcupado(true)
    setMensaje(null)
    try {
      const nuevo = await activarAvisos()
      setEstado(nuevo)
      if (nuevo === 'activos') { void probarAvisos(); cerrar(); return }
      if (nuevo === 'bloqueados') setMensaje('El móvil los ha bloqueado. Mira los pasos de abajo.')
    } catch {
      setMensaje('No se han podido activar. Inténtalo de nuevo.')
    }
    setOcupado(false)
  }

  return (
    <div className="avisos-fondo" role="dialog" aria-modal="true" aria-labelledby="avisos-titulo">
      <div className="avisos-caja">
        <span className="avisos-icono" aria-hidden="true"><Ic n="campana" /></span>
        <h2 id="avisos-titulo" className="avisos-titulo">Activa las notificaciones</h2>
        <p>Es importante que actives las notificaciones para que esto funcione: así te enteras de las reuniones y puedes confirmar si vienes.</p>
        <p className="avisos-solo">Solo se enviarán decisiones importantes, como fechas de reuniones o eventos importantes.</p>
        <p className="muted small">Luego, en Yo (tu foto, arriba a la derecha), eliges qué más quieres que te avise.</p>
        {estado === 'apagados' && (
          <button type="button" className="button grande" disabled={ocupado} onClick={() => void activar()}>{ocupado ? 'Activando…' : <><Ic n="campana" /> Activar notificaciones</>}</button>
        )}
        {estado === 'instalar_primero' && (
          <ol className="avisos-pasos">
            <li>En Safari, toca <strong>Compartir</strong> (el cuadrado con la flecha).</li>
            <li>Elige <strong>«Añadir a pantalla de inicio»</strong>.</li>
            <li>Abre DANZ Studio <strong>desde ese icono</strong> y aquí te saldrá el botón para activarlas.</li>
          </ol>
        )}
        {estado === 'bloqueados' && (
          <ol className="avisos-pasos">
            <li>Abre los <strong>Ajustes</strong> del móvil.</li>
            <li>Entra en <strong>Notificaciones → DANZ Studio</strong> (en Android, también desde Chrome → Configuración de sitios).</li>
            <li>Permítelas y vuelve a abrir la app.</li>
          </ol>
        )}
        {mensaje && <p className="muted small" role="status">{mensaje}</p>}
        <button type="button" className="button ghost" onClick={cerrar}>Ahora no</button>
      </div>
    </div>
  )
}
