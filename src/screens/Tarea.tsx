import { toggleStep } from '../domain/tasks'
import type { Task } from '../useWelcome'

/** Una tarea guiada en pasos numerados, como un ticket con matrices que se van marcando. */
export function Tarea({ task, onProgress, onBack }: { task: Task; onProgress: (done: number[]) => void; onBack: () => void }) {
  return (
    <section className="stack">
      <button className="link back" onClick={onBack}>← Volver</button>
      <header className="hero">
        <p className="eyebrow">Tu misión</p>
        <h1>{task.title}</h1>
        {task.intro && <p className="muted">{task.intro}</p>}
      </header>
      <ol className="stubs">
        {task.steps.map((step, index) => {
          const done = task.done.includes(index)
          return (
            <li key={index} className={done ? 'stub done' : 'stub'}>
              <span className="stub-num" aria-hidden="true">{index + 1}</span>
              <div className="stub-body">
                <h2>{step.title}</h2>
                {step.text && <p className="muted">{step.text}</p>}
                {step.url && (
                  <a className="button" href={step.url} target="_blank" rel="noopener noreferrer">{step.button}</a>
                )}
                <label className="row check">
                  <input type="checkbox" checked={done} onChange={() => onProgress(toggleStep(task.done, index, task.steps.length))} />
                  Hecho
                </label>
              </div>
            </li>
          )
        })}
      </ol>
      {task.completed && <p className="card done-card">¡Misión cumplida! Gracias.</p>}
    </section>
  )
}
