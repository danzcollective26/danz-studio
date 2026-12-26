import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import { useAgentSettings } from '../useAgentSettings'
import { useDictation } from '../useDictation'
import { YeppoFlor } from '../brand/YeppoFlor'
import { IconoMicro } from '../brand/Iconos'
import { PropuestaAgente, type Propuesta } from './PropuestaAgente'
import { useBorrador } from '../borrador'

type Mensaje = { id: string; role: 'user' | 'assistant'; content: string }

const LIMITE = 30
const SUGERENCIAS = [
  'Necesito desahogarme un rato',
  'Ayúdame a ordenar una idea',
  'Quiero decirle algo difícil a alguien del colectivo',
  '¿Qué hay ahora en la mesa?',
  'Tengo una idea para el colectivo',
  'Prepárame para la próxima reunión',
  'Apúntame una tarea',
]

const ERRORES: Record<string, string> = {
  limite: 'Por hoy hemos llegado al límite de mensajes. Mañana sigo aquí. Si lo necesitas ya, puedes seguir en tu propio ChatGPT o Claude.',
  sin_clave: 'Aún me estoy despertando: falta que el administrador active mi conexión. En cuanto esté, te contesto.',
  agente: 'No he podido contestarte ahora. Vuelve a intentarlo en un momento; este mensaje no te ha contado.',
  forbidden: 'Tu cuenta no tiene acceso al agente personal.',
}

function inicioDiaMadrid(): Date {
  const ahora = new Date()
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)
  const madrid = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(ahora)) % 24
  const offset = ((madrid - ahora.getUTCHours()) + 24) % 24
  return new Date(Date.parse(`${hoy}T00:00:00Z`) - offset * 3_600_000)
}

type IdeaPropuesta = { title: string; summary: string; estado: 'pregunta' | 'subiendo' | 'subida' | 'descartada' | 'error' }

export function Agente({ member, onAjustes, onMesa, onVer }: { member: Member; onAjustes: () => void; onMesa: () => void; onVer: (tipo: Propuesta['tipo']) => void }) {
  const [propuesta, setPropuesta] = useState<IdeaPropuesta | null>(null)
  const [ficha, setFicha] = useState<{ id: string; datos: Propuesta } | null>(null)
  const { settings } = useAgentSettings(member.id)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [texto, setTexto] = useBorrador(`agente-${member.id}`)
  const [pensando, setPensando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [restantes, setRestantes] = useState<number | null>(null)
  const [cargado, setCargado] = useState(false)
  const fin = useRef<HTMLDivElement>(null)
  const dictado = useDictation((dicho) => setTexto((prev) => (prev ? `${prev} ${dicho}` : dicho)))

  useEffect(() => {
    if (!supabase) return
    let vivo = true
    void (async () => {
      const [{ data }, { count }] = await Promise.all([
        supabase.from('studio_agent_messages').select('id, role, content').order('created_at', { ascending: false }).limit(60),
        supabase.from('studio_agent_messages').select('id', { count: 'exact', head: true }).eq('role', 'user').gte('created_at', inicioDiaMadrid().toISOString()),
      ])
      if (!vivo) return
      setMensajes(((data ?? []) as Mensaje[]).reverse())
      setRestantes(Math.max(0, LIMITE - (count ?? 0)))
      setCargado(true)
    })()
    return () => { vivo = false }
  }, [])

  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [mensajes.length, pensando])

  async function enviar(contenido: string) {
    const limpio = contenido.trim()
    if (!supabase || !limpio || pensando) return
    if (limpio.length > 60000) { setAviso(`Es muy largo (${limpio.length.toLocaleString('es-ES')} caracteres). El máximo son 60.000: quita una parte y vuelve a enviarlo.`); return }
    if (dictado.listening) dictado.toggle()
    const temporal: Mensaje = { id: `tmp-${Date.now()}`, role: 'user', content: limpio }
    setMensajes((prev) => [...prev, temporal])
    setTexto('')
    setAviso(null)
    setPensando(true)
    const { data, error } = await supabase.functions.invoke('agente', { method: 'POST', body: { mensaje: limpio } })
    setPensando(false)
    if (error) {
      let codigo = 'agente'
      let quedan: number | undefined
      try {
        const cuerpo = await (error as { context?: Response }).context?.json()
        if (cuerpo?.error) codigo = cuerpo.error
        quedan = cuerpo?.restantes
      } catch { /* sin cuerpo */ }
      if (typeof quedan === 'number') setRestantes(quedan)
      setMensajes((prev) => prev.filter((m) => m.id !== temporal.id))
      setTexto(limpio)
      setAviso(ERRORES[codigo] ?? ERRORES.agente)
      return
    }
    setRestantes(typeof data?.restantes === 'number' ? data.restantes : null)
    setMensajes((prev) => [...prev, { id: data?.id ?? `r-${Date.now()}`, role: 'assistant', content: String(data?.respuesta ?? '') }])
    if (data?.idea?.title) setPropuesta({ title: String(data.idea.title), summary: String(data.idea.summary ?? ''), estado: 'pregunta' })
    if (data?.propuesta?.tipo) setFicha({ id: String(data.id ?? Date.now()), datos: data.propuesta as Propuesta })
  }

  async function subirIdea(anonima: boolean) {
    if (!supabase || !propuesta) return
    setPropuesta({ ...propuesta, estado: 'subiendo' })
    const { error } = await supabase.rpc('studio_propose_idea', { p_title: propuesta.title, p_summary: propuesta.summary, p_area: null, p_anonymous: anonima })
    setPropuesta({ ...propuesta, estado: error ? 'error' : 'subida' })
  }

  function alEnviar(event: FormEvent) {
    event.preventDefault()
    void enviar(texto)
  }

  async function borrarTodo() {
    if (!supabase || !window.confirm('¿Borrar toda tu conversación? No se puede deshacer. Desaparece ya de la app y, en unos 14 días, también de las copias de seguridad.')) return
    await supabase.from('studio_agent_messages').delete().eq('member_id', member.id)
    setMensajes([])
  }

  const nombre = settings.nickname || member.display_name
  const vacio = cargado && mensajes.length === 0

  return (
    <section className="agente">
      <header className="agente-cabecera">
        <YeppoFlor gesto={pensando ? 'curioso' : 'feliz'} hablando={pensando} className="agente-avatar" />
        <div className="agente-quien">
          <h1 className="agente-nombre">{settings.agentName}</h1>
          <p className="muted small">Tu oído y tu asistente · {restantes === null ? '…' : `${restantes} mensajes hoy`}</p>
        </div>
        <button type="button" className="agente-ajustes" onClick={onAjustes}>Personalizar</button>
      </header>

      {vacio && (
        <div className="agente-vacio">
          <YeppoFlor gesto="guino" className="agente-yeppo-grande" />
          <h2 className="agente-saludo">¿Qué tal, {nombre}?</h2>
          <p className="muted">Aquí puedes pensar en voz alta, desahogarte o pedirme ayuda con cosas del colectivo. En la app solo lo ves tú, ni los administradores.</p>
        </div>
      )}

      <div className="agente-hilo" aria-live="polite">
        {mensajes.map((m) => (
          <div key={m.id} className={`burbuja ${m.role === 'user' ? 'mia' : 'suya'}`}>{m.content}</div>
        ))}
        {pensando && <div className="burbuja suya pensando" aria-label={`${settings.agentName} está escribiendo`}><span /><span /><span /></div>}
        <div ref={fin} />
      </div>

      {propuesta && propuesta.estado !== 'descartada' && (
        <div className="idea-propuesta" role="region" aria-label="Llevar idea a la Mesa">
          <p className="idea-propuesta-eyebrow"><Ic n="bombilla" /> Idea para la Mesa</p>
          <strong>{propuesta.title}</strong>
          {propuesta.summary && <p className="muted small">{propuesta.summary}</p>}
          {propuesta.estado === 'subida' ? (
            <p className="leido-ok">Subida a la Mesa. <button type="button" className="enlace-suave" onClick={onMesa}>Verla</button></p>
          ) : (
            <div className="fila-chips">
              <button type="button" className="chip on" disabled={propuesta.estado === 'subiendo'} onClick={() => void subirIdea(false)}>Con mi nombre</button>
              <button type="button" className="chip" disabled={propuesta.estado === 'subiendo'} onClick={() => void subirIdea(true)}>Anónima</button>
              <button type="button" className="chip" onClick={() => setPropuesta({ ...propuesta, estado: 'descartada' })}>Ahora no</button>
            </div>
          )}
          {propuesta.estado === 'error' && <p className="muted small">No se ha podido subir. Prueba otra vez.</p>}
          <p className="muted small">Solo sube si tú lo decides. Tu conversación sigue siendo privada.</p>
        </div>
      )}

      {ficha && <PropuestaAgente key={ficha.id} inicial={ficha.datos} member={member} onVer={onVer} onDescartar={() => setFicha(null)} />}

      {(vacio || mensajes.length < 2) && !pensando && (
        <div className="agente-sugerencias">
          {SUGERENCIAS.map((s) => <button key={s} type="button" className="sugerencia" onClick={() => void enviar(s)}>{s}</button>)}
        </div>
      )}

      {aviso && <p role="alert" className="alert">{aviso}</p>}

      <form className="agente-entrada" onSubmit={alEnviar}>
        {dictado.supported && (
          <button type="button" className={dictado.listening ? 'agente-micro escuchando' : 'agente-micro'} onClick={dictado.toggle} aria-label={dictado.listening ? 'Parar dictado' : 'Dictar'}>
            <IconoMicro />
          </button>
        )}
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void enviar(texto) } }}
          placeholder={`Escríbele a ${settings.agentName}…`}
          rows={1}
          maxLength={60000}
          aria-label="Tu mensaje"
        />
        <button className="button agente-enviar" disabled={!texto.trim() || pensando || restantes === 0}>Enviar</button>
      </form>

      {mensajes.length > 0 && <button type="button" className="agente-borrar" onClick={() => void borrarTodo()}>Borrar mi conversación</button>}
      <p className="muted small agente-nota">Tu conversación solo la ves tú en la app. Para contestarte, tu mensaje, tus últimas notas (también las «Solo yo»), tus tareas, tus reuniones, el material libre y lo de la Mesa se envían a Claude, la IA de Anthropic. Si borras, tarda unos 14 días en salir de las copias de seguridad.</p>
      <p className="muted small agente-nota">No soy un psicólogo. Si algo pesa mucho, háblalo con alguien de confianza o con un profesional. Si estás en peligro: 112. Atención a la conducta suicida: 024.</p>
    </section>
  )
}
