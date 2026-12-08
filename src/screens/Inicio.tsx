import { useAgentSettings } from '../useAgentSettings'
import { greetingFor } from '../domain/rules'
import type { Member } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'

export function Inicio({ member }: { member: Member }) {
  const { settings } = useAgentSettings(member.id)
  return (
    <section className="stack">
      <header className="hero">
        <p className="eyebrow">{settings.agentName}</p>
        <h1>{greetingFor(settings, member.display_name)}</h1>
      </header>
      <InstallButton />
      <article className="card">
        <h2>Esto es la base</h2>
        <p className="muted">
          Ya tienes cuenta y tu agente personal guarda cómo quieres que te hable (pestaña «Yo»).
          Lo siguiente: notas, captura por voz, el agente de mesa y la pizarra.
        </p>
      </article>
      <article className="card">
        <h2>Qué viene</h2>
        <ol className="roadmap">
          <li>Notas y captura rápida («anótame esto en DANZ»).</li>
          <li>Agente de mesa y pizarra de ideas.</li>
          <li>Conector para tu ChatGPT o Claude.</li>
          <li>Material y préstamos con puntos de confianza.</li>
          <li>Reuniones con acta y avisos en directo.</li>
        </ol>
      </article>
    </section>
  )
}
