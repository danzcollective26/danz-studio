import { useState } from 'react'
import { useAgentSettings } from '../useAgentSettings'
import { greetingFor } from '../domain/rules'
import type { Member } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'
import type { useWelcome } from '../useWelcome'
import { Tarea } from './Tarea'

type Welcome = ReturnType<typeof useWelcome>

export function Inicio({ member, welcome, onOpenLetter }: { member: Member; welcome: Welcome; onOpenLetter: () => void }) {
  const { settings } = useAgentSettings(member.id)
  const [taskId, setTaskId] = useState<string | null>(null)
  const task = welcome.tasks.find((item) => item.id === taskId)

  if (task) {
    return <Tarea task={task} onBack={() => setTaskId(null)} onProgress={(done) => void welcome.saveProgress(task.id, done)} />
  }

  const pending = welcome.tasks.filter((item) => !item.completed)
  return (
    <section className="stack">
      <header className="hero">
        <p className="eyebrow">{settings.agentName}</p>
        <h1>{greetingFor(settings, member.display_name)}</h1>
      </header>
      <InstallButton />

      {welcome.tasks.length > 0 && (
        <article className="card stack">
          <h2>Tus misiones</h2>
          <ul className="missions">
            {welcome.tasks.map((item) => (
              <li key={item.id}>
                <button className={item.completed ? 'mission done' : 'mission'} onClick={() => setTaskId(item.id)}>
                  <span>{item.completed ? '✓' : `${item.done.length}/${item.steps.length}`}</span>
                  {item.title}
                </button>
              </li>
            ))}
          </ul>
          {pending.length === 0 && <p className="muted">Todo hecho. Gracias.</p>}
        </article>
      )}

      {welcome.letter && (
        <button className="button ghost" onClick={onOpenLetter}>Volver a leer tu carta</button>
      )}

      <article className="card">
        <h2>Qué viene</h2>
        <ol className="roadmap">
          <li>Tu agente personal para hablar con él.</li>
          <li>Conector para tu ChatGPT o Claude.</li>
          <li>Material y préstamos con puntos de confianza.</li>
          <li>Reuniones con acta y avisos en directo.</li>
        </ol>
      </article>
    </section>
  )
}
