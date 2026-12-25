import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useCapa } from '../atras'
import { useAgentSettings } from '../useAgentSettings'
import { greetingFor } from '../domain/rules'
import { supabase, type Member } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'
import type { useWelcome } from '../useWelcome'
import type { NotaModo, Tab } from '../App'
import { DANZ_APP_URL } from '../config'
import { hoyMadrid, plazo } from '../domain/material'
import { resumenTareas } from '../domain/tareas'
import { Tarea } from './Tarea'
import { useLlamadas, enlaceSala } from '../useLlamadas'
import { useComunicados } from '../useComunicados'
import { estadoDe } from '../domain/comunicados'
import { Anillo, Portada } from '../brand/Portada'
import { YeppoFlor } from '../brand/YeppoFlor'
import { FichaReunion, useReunionViva } from './ReunionViva'
import { Resumen } from './Resumen'
import {
  IconoBocadillo, IconoCalendario, IconoCheck, IconoDiana, IconoFlecha, IconoGente, IconoMegafono, IconoMenu, IconoMicro, IconoNota, IconoPizarra,
  IconoPluma, IconoTareas, IconoTelefono, IconoVinilo,
} from '../brand/Iconos'

type Welcome = ReturnType<typeof useWelcome>
type Icono = ComponentType<{ className?: string }>

/** Botón NeoPOP: borde marcado y canto en 3D que se hunde al pulsar. */
function Baldosa({ Icon, label, detail, onClick, href }: {
  Icon: Icono; label: string; detail?: string; onClick?: () => void; href?: string
}) {
  const body = (
    <>
      <Icon className="baldosa-icono" />
      <span className="baldosa-nombre">{label}</span>
      {detail && <span className="baldosa-detalle">{detail}</span>}
    </>
  )
  if (href) return <a className="baldosa pop oscura" href={href} target="_blank" rel="noopener noreferrer">{body}</a>
  return <button type="button" className="baldosa pop oscura" onClick={onClick}>{body}</button>
}

const YeppoMini = ({ className }: { className?: string }) => <YeppoFlor gesto="guino" className={`${className ?? ''} yeppo-mini`} />

type MiPrestamo = { id: string; due_on: string; studio_items: { name: string } | null }

/** Lo que tengo prestado ahora, para recordarlo en Inicio. */
function useMisPrestamos(memberId: string) {
  const [lista, setLista] = useState<MiPrestamo[]>([])
  const [error, setError] = useState(false)
  const recargar = useCallback(() => {
    if (!supabase) return
    void supabase
      .from('studio_loans')
      .select('id, due_on, studio_items(name)')
      .eq('member_id', memberId)
      .is('returned_at', null)
      .order('due_on')
      .then(({ data, error: e }) => { setError(Boolean(e)); if (!e) setLista((data ?? []) as unknown as MiPrestamo[]) })
  }, [memberId])
  useEffect(recargar, [recargar])
  return { lista, error, recargar }
}

/** Mis tareas abiertas del colectivo, para Inicio. */
function useMisTareas(memberId: string) {
  const [lista, setLista] = useState<{ title: string; due_on: string | null }[]>([])
  const [error, setError] = useState(false)
  const recargar = useCallback(() => {
    void supabase?.from('studio_shared_tasks').select('title, due_on').eq('owner_member_id', memberId).is('done_at', null).limit(200)
      .then(({ data, error: e }) => { setError(Boolean(e)); if (!e) setLista(data ?? []) })
  }, [memberId])
  useEffect(recargar, [recargar])
  return { lista, error, recargar }
}

/** Todo lo que no cabe en Inicio, a un toque: secciones, misiones, carta, guía y opinión. */
function Menu({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="hoja-fondo" role="presentation" onClick={onClose}>
      <div className="hoja menu" role="dialog" aria-modal="true" aria-label="Todo DANZ" onClick={(e) => e.stopPropagation()}>
        <span className="hoja-asa" aria-hidden="true" />
        <div className="menu-cabeza">
          <h2 className="seccion-titulo sin-margen">Todo DANZ</h2>
          <button type="button" className="mini" onClick={onClose}>Cerrar</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Misiones({ tasks, onAbrir, onVolver }: { tasks: Welcome['tasks']; onAbrir: (id: string) => void; onVolver: () => void }) {
  const hechas = tasks.filter((t) => t.completed).length
  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero"><h1 className="titulo-grande">Tus misiones</h1></header>
      <div className="marcador pop oscura">
        <Anillo valor={hechas} total={tasks.length} />
        <p className="marcador-texto">{hechas < tasks.length ? `Te quedan ${tasks.length - hechas}. ¡Vamos!` : 'Todo hecho. Eres un crack.'}</p>
      </div>
      <ul className="lista-pistas">
        {tasks.map((item) => (
          <li key={item.id}>
            <button type="button" className={item.completed ? 'pista hecha' : 'pista'} onClick={() => onAbrir(item.id)}>
              <Portada semilla={item.title} className="pista-arte" />
              <span className="pista-texto">
                <span className="pista-titulo">{item.title}</span>
                <span className="pista-sub">{item.completed ? 'Hecha' : `${item.done.length}/${item.steps.length} pasos`}</span>
              </span>
              {item.completed ? <IconoCheck className="pista-check" /> : <span className="pista-flecha" aria-hidden="true">›</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Inicio({ member, welcome, onGo, onOpenLetter, onOpenGuia, onOpinion, onIdea, onReunion }: {
  member: Member; welcome: Welcome; onGo: (tab: Tab, modo?: NotaModo) => void; onOpenLetter: () => void; onOpenGuia: () => void; onOpinion: () => void; onIdea: (id: string) => void; onReunion: (id: string) => void
}) {
  const { abiertas } = useLlamadas()
  const llamada = abiertas[0]
  const { settings } = useAgentSettings(member.id)
  const [taskId, setTaskId] = useState<string | null>(null)
  const [verMisiones, setVerMisiones] = useState(false)
  const [menu, setMenu] = useState(false)
  useCapa(verMisiones, () => setVerMisiones(false))
  useCapa(taskId !== null, () => setTaskId(null))
  useCapa(menu, () => setMenu(false))
  const { lista: prestamos, error: sinPrestamos, recargar: recargarPrestamos } = useMisPrestamos(member.id)
  const tareas = useMisTareas(member.id)
  const viva = useReunionViva(member.id)
  const comunicados = useComunicados()
  const sinLeer = comunicados.lista.filter((c) => c.author_id !== member.id && estadoDe(comunicados.lecturas, c.id, member.id) !== 'leido')
  const primero = prestamos[0]
  const task = welcome.tasks.find((item) => item.id === taskId)

  if (task) {
    return <Tarea task={task} onBack={() => setTaskId(null)} onProgress={(done) => void welcome.saveProgress(task.id, done)} />
  }

  if (verMisiones) return <Misiones tasks={welcome.tasks} onAbrir={setTaskId} onVolver={() => setVerMisiones(false)} />

  const pending = welcome.tasks.filter((item) => !item.completed)
  const enMarcha = viva?.status === 'en_curso'
  const ir = (accion: () => void) => () => { setMenu(false); accion() }

  return (
    <section className="stack inicio">
      <header className="inicio-cabeza">
        <h1 className="titulo-grande">{greetingFor(settings, member.display_name)}</h1>
        <button type="button" className="avatar" onClick={() => onGo('yo')} aria-label="Tu perfil y tu agente">
          {member.display_name.slice(0, 1).toUpperCase()}
        </button>
      </header>

      {enMarcha && viva && <FichaReunion viva={viva} onAbrir={onReunion} />}
      {llamada && (
        <a className="llamada-viva" href={enlaceSala(llamada, member.display_name)} target="_blank" rel="noopener noreferrer">
          <span className="llamada-pulso" aria-hidden="true" />
          <span className="llamada-texto">
            <strong>{llamada.topic ?? (llamada.kind === 'voz' ? 'Llamada de voz en marcha' : 'Videollamada en marcha')}</strong>
            <span>{llamada.studio_members?.display_name ?? 'Alguien'} te espera · toca para entrar</span>
          </span>
          <span className="pastilla pop crema">Entrar</span>
        </a>
      )}

      <Resumen
        memberId={member.id}
        fallo={comunicados.error || tareas.error || sinPrestamos || welcome.error}
        onReintentar={() => { void comunicados.recargar(); recargarPrestamos(); tareas.recargar(); welcome.recargar() }}
        comunicados={{ total: sinLeer.length, importantes: sinLeer.filter((c) => c.important || c.options || c.deadline).length, primero: sinLeer[0]?.title }}
        prestamos={{ total: prestamos.length, vencidos: prestamos.filter((p) => plazo(p.due_on).estado === 'tarde').length, primero: primero?.studio_items?.name }}
        tareas={resumenTareas(tareas.lista, hoyMadrid())}
        misiones={{ pendientes: pending.length, primera: pending[0] ? { id: pending[0].id, title: pending[0].title } : undefined }}
        onIr={(d) => {
          if (d.tab === 'mision') { if (d.id) setTaskId(d.id); else setVerMisiones(true) }
          else if (d.tab === 'reuniones' && d.id) onReunion(d.id)
          else if (d.tab === 'mesa' && d.id) onIdea(d.id)
          else onGo(d.tab)
        }}
      >
        <div className="apuntar">
          <button type="button" className="button grande" onClick={() => onGo('notas', 'nueva')}><IconoPluma className="ic" /> Apuntar</button>
          <button type="button" className="apuntar-dictar pop crema" onClick={() => onGo('notas', 'dictar')} aria-label="Dictar una nota"><IconoMicro className="ic" /></button>
        </div>
      </Resumen>

      <button type="button" className="button ghost todo-danz" onClick={() => setMenu(true)}><IconoMenu className="ic" /> Todo DANZ</button>

      {menu && (
        <Menu onClose={() => setMenu(false)}>
          <div className="baldosas">
            <Baldosa Icon={IconoPizarra} label="Reuniones" detail={enMarcha ? 'en marcha' : undefined} onClick={ir(() => onGo('reuniones'))} />
            <Baldosa Icon={IconoTareas} label="Tareas" detail={tareas.lista.length ? `${tareas.lista.length}` : undefined} onClick={ir(() => onGo('tareas'))} />
            <Baldosa Icon={IconoCalendario} label="Agenda" onClick={ir(() => onGo('agenda'))} />
            <Baldosa Icon={IconoMegafono} label="Comunicados" detail={sinLeer.length ? `${sinLeer.length} nuevo${sinLeer.length > 1 ? 's' : ''}` : undefined} onClick={ir(() => onGo('comunicados'))} />
            <Baldosa Icon={IconoVinilo} label="Sello" onClick={ir(() => onGo('sello'))} />
            <Baldosa Icon={IconoGente} label="Contactos" onClick={ir(() => onGo('contactos'))} />
            <Baldosa Icon={IconoTelefono} label="Llamada" detail={llamada ? 'en marcha' : undefined} onClick={ir(() => onGo('llamada'))} />
            {welcome.tasks.length > 0 && <Baldosa Icon={IconoDiana} label="Misiones" detail={pending.length ? `${pending.length}` : undefined} onClick={ir(() => setVerMisiones(true))} />}
            {welcome.letter && <Baldosa Icon={IconoNota} label="Tu carta" onClick={ir(onOpenLetter)} />}
            <Baldosa Icon={YeppoMini} label="Guía" onClick={ir(onOpenGuia)} />
            <Baldosa Icon={IconoBocadillo} label="Opinión" onClick={ir(onOpinion)} />
            <Baldosa Icon={IconoFlecha} label="DANZ App" href={DANZ_APP_URL} />
          </div>
          <InstallButton />
        </Menu>
      )}
    </section>
  )
}
