import { useEffect, useState } from 'react'
import { activarAvisos, desactivarAvisos, estadoAvisos, probarAvisos, type EstadoAvisos } from '../pwa/push'

const TEXTO: Record<EstadoAvisos, string> = {
  no_disponible: 'Este navegador no permite avisos. Prueba con la app instalada en Chrome (Android) o en Safari (iPhone).',
  instalar_primero: 'En iPhone, los avisos solo funcionan con la app instalada: Compartir → «Añadir a pantalla de inicio» y ábrela desde el icono.',
  bloqueados: 'Los avisos están bloqueados. Actívalos en los ajustes del móvil (Notificaciones → DANZ Studio) y vuelve aquí.',
  apagados: 'Te avisamos el día antes de devolver algo, cuando hay reunión y cuando tienes una misión nueva. Una vez al día como mucho.',
  activos: 'Activados en este móvil. Te llegan las devoluciones, las reuniones y las misiones nuevas.',
}

/** Tarjeta para activar los avisos en el móvil. `compacta` se usa en Inicio como sugerencia. */
export function AvisosCard({ compacta = false, onCerrar }: { compacta?: boolean; onCerrar?: () => void }) {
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
          <span>El día antes de devolver algo, cuando hay reunión y con misiones nuevas.</span>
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
    </section>
  )
}
