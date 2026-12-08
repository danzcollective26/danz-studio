import { useState, type ComponentType } from 'react'
import { useAgentSettings } from '../useAgentSettings'
import { greetingFor } from '../domain/rules'
import type { Member } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'
import type { useWelcome } from '../useWelcome'
import type { NotaModo, Tab } from '../App'
import { DANZ_APP_URL } from '../config'
import { Tarea } from './Tarea'
import {
  IconoBandera, IconoCaja, IconoCara, IconoCheck, IconoFlecha, IconoMicro, IconoNota, IconoPizarra, IconoPluma,
} from '../brand/Iconos'

type Welcome = ReturnType<typeof useWelcome>
type Icono = ComponentType<{ className?: string }>

/** Baldosa al estilo Bring!: icono grande, nombre corto y color según el estado. */
function Baldosa({ Icon, label, detail, tone = 'acido', onClick, href }: {
  Icon: Icono; label: string; detail?: string; tone?: 'acido' | 'crema' | 'hecha' | 'oscura'; onClick?: () => void; href?: string
}) {
  const body = (
    <>
      <Icon className="baldosa-icono" />
      <span className="baldosa-nombre">{label}</span>
      {detail && <span className="baldosa-detalle">{detail}</span>}
    </>
  )
  if (href) return <a className={`baldosa ${tone}`} href={href} target="_blank" rel="noopener noreferrer">{body}</a>
  return <button type="button" className={`baldosa ${tone}`} onClick={onClick}>{body}</button>
}

export function Inicio({ member, welcome, onGo, onOpenLetter }: {
  member: Member; welcome: Welcome; onGo: (tab: Tab, modo?: NotaModo) => void; onOpenLetter: () => void
}) {
  const { settings } = useAgentSettings(member.id)
  const [taskId, setTaskId] = useState<string | null>(null)
  const task = welcome.tasks.find((item) => item.id === taskId)

  if (task) {
    return <Tarea task={task} onBack={() => setTaskId(null)} onProgress={(done) => void welcome.saveProgress(task.id, done)} />
  }

  const pending = welcome.tasks.filter((item) => !item.completed)
  const done = welcome.tasks.filter((item) => item.completed)
  return (
    <section className="stack">
      <header className="hero">
        <p className="eyebrow">{settings.agentName}</p>
        <h1>{greetingFor(settings, member.display_name)}</h1>
      </header>
      <InstallButton />

      <div className="seccion">
        <h2 className="seccion-titulo">Apuntar</h2>
        <div className="baldosas">
          <Baldosa Icon={IconoPluma} label="Nueva nota" onClick={() => onGo('notas', 'nueva')} />
          <Baldosa Icon={IconoMicro} label="Dictar" onClick={() => onGo('notas', 'dictar')} />
          <Baldosa Icon={IconoNota} label="Notas" tone="crema" onClick={() => onGo('notas')} />
        </div>
      </div>

      {welcome.tasks.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo">Tus misiones <span>{pending.length ? `${pending.length} por hacer` : 'todo hecho'}</span></h2>
          <div className="baldosas">
            {pending.map((item) => (
              <Baldosa key={item.id} Icon={IconoBandera} label={item.title} detail={`${item.done.length}/${item.steps.length}`} onClick={() => setTaskId(item.id)} />
            ))}
            {done.map((item) => (
              <Baldosa key={item.id} Icon={IconoCheck} label={item.title} tone="hecha" onClick={() => setTaskId(item.id)} />
            ))}
          </div>
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo">El colectivo</h2>
        <div className="baldosas">
          <Baldosa Icon={IconoPizarra} label="Mesa" tone="crema" onClick={() => onGo('mesa')} />
          <Baldosa Icon={IconoCaja} label="Material" tone="oscura" detail="pronto" onClick={() => onGo('material')} />
          <Baldosa Icon={IconoCara} label="Mi agente" tone="crema" onClick={() => onGo('yo')} />
          {welcome.letter && <Baldosa Icon={IconoPluma} label="Tu carta" tone="oscura" onClick={onOpenLetter} />}
          <Baldosa Icon={IconoFlecha} label="DANZ App" tone="oscura" href={DANZ_APP_URL} />
        </div>
      </div>
    </section>
  )
}
