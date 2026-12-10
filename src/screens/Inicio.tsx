import { useEffect, useState, type ComponentType } from 'react'
import { useAgentSettings } from '../useAgentSettings'
import { greetingFor } from '../domain/rules'
import { supabase, type Member } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'
import type { useWelcome } from '../useWelcome'
import type { NotaModo, Tab } from '../App'
import { DANZ_APP_URL } from '../config'
import { fechaCorta, plazo } from '../domain/material'
import { fechaHora } from '../domain/reuniones'
import { Tarea } from './Tarea'
import { useLlamadas, enlaceSala } from './Llamada'
import { AvisosCard } from './AvisosCard'
import { useComunicados } from './Comunicados'
import { estadoDe } from '../domain/comunicados'
import { Anillo, Portada } from '../brand/Portada'
import { YeppoFlor } from '../brand/YeppoFlor'
import { FichaReunion, useReunionViva } from './Reuniones'
import {
  IconoCaja, IconoCalendario, IconoVinilo, IconoGente, IconoMegafono, IconoCheck, IconoFlecha, IconoMicro, IconoPizarra, IconoPluma, IconoTelefono,
} from '../brand/Iconos'

type Welcome = ReturnType<typeof useWelcome>
type Icono = ComponentType<{ className?: string }>
type Idea = { id: string; title: string; area: string | null; board_column: string; origin: string | null; studio_members: { display_name: string } | null }

const COLUMNA: Record<string, string> = { nuevas: 'Nueva', debate: 'En debate', aceptadas: 'Aceptada', aparcadas: 'Aparcada' }

/** Botón NeoPOP: borde marcado y canto en 3D que se hunde al pulsar. */
function Baldosa({ Icon, label, detail, tone = 'acido', onClick, href }: {
  Icon: Icono; label: string; detail?: string; tone?: 'acido' | 'crema' | 'oscura'; onClick?: () => void; href?: string
}) {
  const body = (
    <>
      <Icon className="baldosa-icono" />
      <span className="baldosa-nombre">{label}</span>
      {detail && <span className="baldosa-detalle">{detail}</span>}
    </>
  )
  if (href) return <a className={`baldosa pop ${tone}`} href={href} target="_blank" rel="noopener noreferrer">{body}</a>
  return <button type="button" className={`baldosa pop ${tone}`} onClick={onClick}>{body}</button>
}

const YeppoMini = ({ className }: { className?: string }) => <YeppoFlor gesto="guino" className={`${className ?? ''} yeppo-mini`} />

type MiPrestamo = { id: string; due_on: string; studio_items: { name: string } | null }

/** Lo que tengo prestado ahora, para recordarlo en Inicio. */
function useMisPrestamos(memberId: string) {
  const [lista, setLista] = useState<MiPrestamo[]>([])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase
      .from('studio_loans')
      .select('id, due_on, studio_items(name)')
      .eq('member_id', memberId)
      .is('returned_at', null)
      .order('due_on')
      .then(({ data }) => { if (alive) setLista((data ?? []) as unknown as MiPrestamo[]) })
    return () => { alive = false }
  }, [memberId])
  return lista
}

type ProximaReunion = { id: string; title: string; scheduled_at: string; status: string }

function useProximaReunion() {
  const [reunion, setReunion] = useState<ProximaReunion | null>(null)
  useEffect(() => {
    if (!supabase) return
    let alive = true
    const desde = new Date(Date.now() - 6 * 3_600_000).toISOString()
    void supabase
      .from('studio_meetings')
      .select('id, title, scheduled_at, status')
      .in('status', ['preparada', 'en_curso'])
      .gte('scheduled_at', desde)
      .order('scheduled_at')
      .limit(1)
      .then(({ data }) => { if (alive) setReunion(((data ?? [])[0] ?? null) as ProximaReunion | null) })
    return () => { alive = false }
  }, [])
  return reunion
}

function useIdeas() {
  const [ideas, setIdeas] = useState<Idea[]>([])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase
      .from('studio_board_items')
      .select('id, title, area, board_column, origin, studio_members(display_name)')
      .order('updated_at', { ascending: false })
      .limit(10)
      .then(({ data }) => { if (alive) setIdeas((data ?? []) as unknown as Idea[]) })
    return () => { alive = false }
  }, [])
  return ideas
}

export function Inicio({ member, welcome, onGo, onOpenLetter, onOpenGuia, onOpinion, onIdea, onReunion }: {
  member: Member; welcome: Welcome; onGo: (tab: Tab, modo?: NotaModo) => void; onOpenLetter: () => void; onOpenGuia: () => void; onOpinion: () => void; onIdea: (id: string) => void; onReunion: (id: string) => void
}) {
  const { abiertas } = useLlamadas()
  const llamada = abiertas[0]
  const { settings } = useAgentSettings(member.id)
  const [taskId, setTaskId] = useState<string | null>(null)
  const ideas = useIdeas()
  const prestamos = useMisPrestamos(member.id)
  const reunion = useProximaReunion()
  const viva = useReunionViva(member.id)
  const comunicados = useComunicados()
  const sinLeer = comunicados.lista.filter((c) => c.author_id !== member.id && estadoDe(comunicados.lecturas, c.id, member.id) !== 'leido')
  const [sinSugerencia, setSinSugerencia] = useState(() => { try { return localStorage.getItem('danz-avisos-sugerencia') === 'no' } catch { return false } })
  const cerrarSugerencia = () => { setSinSugerencia(true); try { localStorage.setItem('danz-avisos-sugerencia', 'no') } catch { /* sin almacenamiento */ } }
  const primero = prestamos[0]
  const plazoPrimero = primero ? plazo(primero.due_on) : null
  const task = welcome.tasks.find((item) => item.id === taskId)

  if (task) {
    return <Tarea task={task} onBack={() => setTaskId(null)} onProgress={(done) => void welcome.saveProgress(task.id, done)} />
  }

  const pending = welcome.tasks.filter((item) => !item.completed)
  const doneCount = welcome.tasks.length - pending.length
  const destacada = pending[0]

  return (
    <section className="stack inicio">
      <div className="barra-sup">
        <button type="button" className="boton-opinion" onClick={onOpinion} aria-label="Dar tu opinión sobre la app">
          <span aria-hidden="true">💬</span> Opinión
        </button>
        <button type="button" className="avatar" onClick={() => onGo('yo')} aria-label="Tu perfil y tu agente">
          {member.display_name.slice(0, 1).toUpperCase()}
        </button>
      </div>
      <header className="hero">
        <p className="eyebrow">{settings.agentName}</p>
        <h1 className="titulo-grande">{greetingFor(settings, member.display_name)}</h1>
      </header>

      {destacada && (
        <button type="button" className="destacada" onClick={() => setTaskId(destacada.id)}>
          <Portada semilla={destacada.title} className="destacada-arte" />
          <span className="destacada-velo" />
          <span className="destacada-texto">
            <span className="eyebrow">Misión destacada</span>
            <span className="destacada-titulo">{destacada.title}</span>
            <span className="destacada-pie">
              <span className="pastilla pop acido">Seguir</span>
              <span>{destacada.done.length} de {destacada.steps.length} pasos</span>
            </span>
          </span>
        </button>
      )}

      {llamada && (
        <a className="llamada-viva" href={enlaceSala(llamada, member.display_name)} target="_blank" rel="noopener noreferrer">
          <span className="llamada-pulso" aria-hidden="true" />
          <span className="llamada-texto">
            <strong>{llamada.topic ?? (llamada.kind === 'voz' ? 'Llamada de voz en marcha' : 'Videollamada en marcha')}</strong>
            <span>{llamada.studio_members?.display_name ?? 'Alguien'} te espera · toca para entrar</span>
          </span>
          <span className="pastilla pop acido">Entrar</span>
        </a>
      )}

      <InstallButton />

      {sinLeer.length > 0 && (
        <button type="button" className={`comunicado-aviso${sinLeer.some((c) => c.important) ? ' importante' : ''}`} onClick={() => onGo('comunicados')}>
          <span className="eyebrow">{sinLeer.length === 1 ? 'Comunicado sin leer' : `${sinLeer.length} comunicados sin leer`}</span>
          <strong>{sinLeer[0].title}</strong>
          <span className="muted small">De {comunicados.nombre(sinLeer[0].author_id)} · {sinLeer[0].options ? 'toca para responder' : sinLeer[0].deadline ? 'toca para confirmar' : 'toca para leerlo'}</span>
        </button>
      )}

      {!sinSugerencia && <AvisosCard compacta onCerrar={cerrarSugerencia} />}

      {viva && <FichaReunion viva={viva} onAbrir={onReunion} />}

      {reunion && reunion.status !== 'en_curso' && (
        <button type="button" className="recordatorio" onClick={() => onReunion(reunion.id)}>
          <IconoPizarra className="recordatorio-icono" />
          <span className="recordatorio-texto">
            <strong>{reunion.status === 'en_curso' ? `${reunion.title}: en marcha` : reunion.title}</strong>
            <span>{reunion.status === 'en_curso' ? 'Entra a la sala' : fechaHora(reunion.scheduled_at)}</span>
          </span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      )}

      {primero && plazoPrimero && (
        <button type="button" className={`recordatorio ${plazoPrimero.estado}`} onClick={() => onGo('material')}>
          <IconoCaja className="recordatorio-icono" />
          <span className="recordatorio-texto">
            <strong>{prestamos.length === 1 ? `Tienes «${primero.studio_items?.name ?? 'material'}»` : `Tienes ${prestamos.length} cosas prestadas`}</strong>
            <span>{plazoPrimero.texto} · {fechaCorta(primero.due_on)}</span>
          </span>
          <span className="pista-flecha" aria-hidden="true">›</span>
        </button>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo">Apuntar</h2>
        <div className="baldosas">
          <Baldosa Icon={IconoPluma} label="Nueva nota" onClick={() => onGo('notas', 'nueva')} />
          <Baldosa Icon={IconoMicro} label="Dictar" onClick={() => onGo('notas', 'dictar')} />
          <Baldosa Icon={IconoTelefono} label="Llamar al colectivo" tone="crema" onClick={() => onGo('llamada')} />
        </div>
      </div>

      {welcome.tasks.length > 0 && (
        <div className="seccion">
          <div className="marcador pop oscura">
            <Anillo valor={doneCount} total={welcome.tasks.length} />
            <div>
              <h2 className="seccion-titulo sin-margen">Tus misiones</h2>
              <p className="marcador-texto">{pending.length ? `Te quedan ${pending.length}. ¡Vamos!` : 'Todo hecho. Eres un crack.'}</p>
            </div>
          </div>
          <ul className="lista-pistas">
            {welcome.tasks.map((item) => (
              <li key={item.id}>
                <button type="button" className={item.completed ? 'pista hecha' : 'pista'} onClick={() => setTaskId(item.id)}>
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
        </div>
      )}

      <div className="seccion">
        <h2 className="seccion-titulo">
          En la mesa
          <button type="button" className="ver-todo" onClick={() => onGo('mesa')}>Ver todo</button>
        </h2>
        {ideas.length === 0 ? (
          <p className="muted small">Aún no hay ideas. Propón una en la Mesa, escribe una nota «Para todos» o cuéntasela a tu agente.</p>
        ) : (
          <div className="carrusel">
            {ideas.map((idea) => (
              <button type="button" key={idea.id} className="disco" onClick={() => onIdea(idea.id)}>
                <Portada semilla={idea.title} etiqueta={idea.area ?? undefined} className="disco-arte" />
                <span className="disco-titulo">{idea.title}</span>
                <span className="disco-sub">{idea.studio_members?.display_name ? `de ${idea.studio_members.display_name} · ` : ''}{COLUMNA[idea.board_column] ?? ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="seccion">
        <h2 className="seccion-titulo">Todo DANZ</h2>
        <div className="baldosas">
          <Baldosa Icon={IconoMegafono} label="Comunicados" tone={sinLeer.length ? 'acido' : 'oscura'} detail={sinLeer.length ? `${sinLeer.length} nuevo${sinLeer.length > 1 ? 's' : ''}` : undefined} onClick={() => onGo('comunicados')} />
          <Baldosa Icon={IconoCalendario} label="Agenda" tone="oscura" onClick={() => onGo('agenda')} />
          <Baldosa Icon={IconoPizarra} label="Reuniones" tone={reunion?.status === 'en_curso' ? 'acido' : 'oscura'} detail={reunion?.status === 'en_curso' ? 'en marcha' : undefined} onClick={() => onGo('reuniones')} />
          <Baldosa Icon={IconoTelefono} label="Llamada" tone={llamada ? 'acido' : 'oscura'} detail={llamada ? 'en marcha' : undefined} onClick={() => onGo('llamada')} />
          <Baldosa Icon={IconoGente} label="Contactos" tone="oscura" onClick={() => onGo('contactos')} />
          <Baldosa Icon={IconoVinilo} label="Sello" tone="oscura" onClick={() => onGo('sello')} />
          {welcome.letter && <Baldosa Icon={IconoPluma} label="Tu carta" tone="crema" onClick={onOpenLetter} />}
          <Baldosa Icon={YeppoMini} label="Guía" tone="crema" onClick={onOpenGuia} />
          <Baldosa Icon={IconoFlecha} label="DANZ App" tone="crema" href={DANZ_APP_URL} />
        </div>
      </div>
    </section>
  )
}
