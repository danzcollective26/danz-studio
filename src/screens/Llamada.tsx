import { useCallback, useEffect, useState } from 'react'
import { supabase, type Member } from '../supabase'
import { IconoTelefono, IconoVideo } from '../brand/Iconos'

export type Call = { id: string; started_by: string; kind: 'voz' | 'video'; topic: string | null; room: string; started_at: string; ended_at: string | null; studio_members: { display_name: string } | null }

const VIGENCIA = 3 * 3_600_000

/** Enlace a la sala de Jitsi: sin cuentas para entrar; voz o vídeo según el tipo. */
export function enlaceSala(call: Pick<Call, 'room' | 'kind'>, nombre: string) {
  const opciones = [
    `userInfo.displayName=${encodeURIComponent(JSON.stringify(nombre))}`,
    'config.prejoinConfig.enabled=false',
    ...(call.kind === 'voz' ? ['config.startWithVideoMuted=true', 'config.startAudioOnly=true'] : []),
  ]
  return `https://meet.jit.si/${encodeURIComponent(call.room)}#${opciones.join('&')}`
}

/** Llamadas abiertas en las últimas horas y sin colgar. */
export function useLlamadas() {
  const [abiertas, setAbiertas] = useState<Call[]>([])
  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase
      .from('studio_calls')
      .select('id, started_by, kind, topic, room, started_at, ended_at, studio_members(display_name)')
      .is('ended_at', null)
      .gte('started_at', new Date(Date.now() - VIGENCIA).toISOString())
      .order('started_at', { ascending: false })
    setAbiertas((data ?? []) as unknown as Call[])
  }, [])
  useEffect(() => {
    void cargar()
    const t = window.setInterval(() => void cargar(), 30_000)
    return () => window.clearInterval(t)
  }, [cargar])
  return { abiertas, cargar }
}

function haceMin(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return min < 1 ? 'ahora mismo' : min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`
}

export function Llamada({ member, onVolver }: { member: Member; onVolver: () => void }) {
  const { abiertas, cargar } = useLlamadas()
  const [tema, setTema] = useState('')
  const [estado, setEstado] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function abrir(kind: 'voz' | 'video') {
    if (!supabase || ocupado) return
    // La ventana se abre antes de esperar a la red: si no, el móvil la bloquea.
    const ventana = window.open('', '_blank')
    setOcupado(true)
    const { data, error } = await supabase
      .from('studio_calls')
      .insert({ started_by: member.id, kind, topic: tema.trim() || null })
      .select('id, started_by, kind, topic, room, started_at, ended_at, studio_members(display_name)')
      .single()
    setOcupado(false)
    if (error || !data) {
      ventana?.close()
      setEstado('No se ha podido abrir la sala. Prueba otra vez.')
      return
    }
    const call = data as unknown as Call
    const url = enlaceSala(call, member.display_name)
    if (ventana) ventana.location.href = url
    else window.location.href = url
    setEstado('Sala abierta. Hemos avisado al colectivo.')
    setTema('')
    void supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'llamada', id: call.id } }).catch(() => null)
    void cargar()
  }

  async function colgar(id: string) {
    if (!supabase) return
    await supabase.from('studio_calls').update({ ended_at: new Date().toISOString() }).eq('id', id)
    void cargar()
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">Hablar en directo</p>
        <h1 className="titulo-grande">Llamada</h1>
      </header>

      {abiertas.map((c) => (
        <article key={c.id} className="llamada-viva">
          <span className="llamada-pulso" aria-hidden="true" />
          <div className="llamada-texto">
            <strong>{c.topic ?? (c.kind === 'voz' ? 'Llamada de voz' : 'Videollamada')}</strong>
            <span>{c.studio_members?.display_name ?? 'Alguien'} · {haceMin(c.started_at)}</span>
          </div>
          <a className="button pequeno" href={enlaceSala(c, member.display_name)} target="_blank" rel="noopener noreferrer">Entrar</a>
          {(c.started_by === member.id || member.role === 'admin') && (
            <button type="button" className="enlace-suave" onClick={() => void colgar(c.id)}>Cerrar sala</button>
          )}
        </article>
      ))}

      <div className="card stack">
        <label className="stack-sm">
          <span>¿De qué va? <span className="muted">(opcional)</span></span>
          <input value={tema} maxLength={80} onChange={(e) => setTema(e.target.value)} placeholder="Cerrar cartel de la fiesta, repaso de la semana…" />
        </label>
        <div className="llamada-botones">
          <button type="button" className="llamada-boton" onClick={() => void abrir('voz')} disabled={ocupado}>
            <IconoTelefono className="llamada-icono" />
            <span>Llamada de voz</span>
          </button>
          <button type="button" className="llamada-boton video" onClick={() => void abrir('video')} disabled={ocupado}>
            <IconoVideo className="llamada-icono" />
            <span>Videollamada</span>
          </button>
        </div>
        {estado && <p role="status" className="muted small">{estado}</p>}
      </div>

      <p className="muted small">
        Al abrir una sala, a todos les llega un aviso al móvil para unirse. La llamada va por Jitsi, gratis y sin instalar nada.
        La primera persona en entrar puede tener que iniciar sesión con Google para abrir la sala. Cada llamada dura como mucho 95 minutos.
      </p>
    </section>
  )
}
