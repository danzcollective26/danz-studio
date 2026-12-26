import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { atrasCapa, soltarCapas, useCapa } from './atras'
import type { Session } from '@supabase/supabase-js'
import { DANZ_APP_URL } from './config'
import { supabase, loadCurrentMember, type Member } from './supabase'
import { Entrar } from './screens/Entrar'
import { Inicio } from './screens/Inicio'
import { Yo, Notas, Mesa, Agente, Material, Reuniones, Comunicados, Contactos, Agenda, Tareas, Sello, Llamada, adelantarPantallas } from './pantallas'
import { FalloPantalla } from './FalloPantalla'
import { Carta } from './screens/Carta'
import { Guia, contarGuia, guiaVista } from './screens/Guia'
import { Opinion } from './screens/Opinion'
import { AvisosImportantes } from './screens/AvisosCard'
import { Pendientes } from './screens/Pendientes'
import { contarPantalla, escucharFallos, estrenoMiembro, estrenoPantalla } from './estreno'
import { useWelcome } from './useWelcome'
import { borrarBorradores } from './borrador'
import { IconoCaja, IconoDebate, IconoNota, IconoPizarra, IconoCasa } from './brand/Iconos'

const TABS = [
  { id: 'inicio', label: 'Inicio', Icon: IconoCasa },
  { id: 'notas', label: 'Notas', Icon: IconoNota },
  { id: 'mesa', label: 'Mesa', Icon: IconoPizarra },
  { id: 'material', label: 'Material', Icon: IconoCaja },
  { id: 'agente', label: 'Agente', Icon: IconoDebate },
] as const
// Cinco pestañas en la barra. «Yo» se abre desde tu cara en Inicio; el resto, desde Inicio o la Mesa.
const SECUNDARIAS = ['yo', 'reuniones', 'comunicados', 'contactos', 'agenda', 'sello', 'llamada', 'tareas'] as const
export type Tab = (typeof TABS)[number]['id'] | (typeof SECUNDARIAS)[number]
export type NotaModo = 'nueva' | 'dictar' | null

const startNew = new URLSearchParams(window.location.search).get('nueva') === '1'
const comunicadoInicial = new URLSearchParams(window.location.search).get('id')

function initialTab(): Tab {
  const wanted = new URLSearchParams(window.location.search).get('pestana')
  if ((SECUNDARIAS as readonly string[]).includes(wanted ?? '')) return wanted as Tab
  return TABS.find((tab) => tab.id === wanted)?.id ?? 'inicio'
}

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null | 'cargando'>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [letterOpen, setLetterOpen] = useState(false)
  const [guiaOpen, setGuiaOpen] = useState(() => {
    if (guiaVista()) return false
    contarGuia()
    return true
  })
  const [notaModo, setNotaModo] = useState<NotaModo>(startNew ? 'nueva' : null)
  const welcome = useWelcome(member && member !== 'cargando' ? member.id : null)
  const [opinion, setOpinion] = useState(false)
  const [ideaId, setIdeaId] = useState<string | null>(comunicadoInicial)
  const [reunionId, setReunionId] = useState<string | null>(comunicadoInicial)
  const [salir, setSalir] = useState(false)
  const [comunicadoId, setComunicadoId] = useState<string | null>(comunicadoInicial)
  const [pendientesListos, setPendientesListos] = useState(false)
  const pendientesHechos = useCallback(() => setPendientesListos(true), [])
  const memberId = member && member !== 'cargando' ? member.id : null

  // Flecha atrás (D068): pila de pestañas en el historial; en Inicio, pregunta antes de salir.
  const tabRef = useRef(tab)
  tabRef.current = tab
  const salirRef = useRef(salir)
  salirRef.current = salir
  const pilaTabs = useRef<Tab[]>([])
  useEffect(() => {
    window.history.replaceState({ danz: 'base' }, '')
    window.history.pushState({ danz: 'tab', tab: tabRef.current }, '')
    pilaTabs.current = [tabRef.current]
    const onPop = (event: PopStateEvent) => {
      if (atrasCapa()) return
      const estado = event.state as { danz?: string; tab?: Tab } | null
      if (estado?.danz === 'capa') { window.history.back(); return }
      if (estado?.danz === 'tab' && estado.tab) {
        pilaTabs.current = pilaTabs.current.slice(0, -1)
        if (pilaTabs.current[pilaTabs.current.length - 1] !== estado.tab) pilaTabs.current.push(estado.tab)
        setNotaModo(null)
        setTab(estado.tab)
        window.scrollTo(0, 0)
        return
      }
      // Ha llegado al principio del historial.
      if (salirRef.current) { window.history.back(); return }
      window.history.pushState({ danz: 'tab', tab: 'inicio' }, '')
      pilaTabs.current = ['inicio']
      if (tabRef.current !== 'inicio') { setTab('inicio'); window.scrollTo(0, 0); return }
      setSalir(true)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useCapa(opinion, () => setOpinion(false))
  useCapa(letterOpen, () => setLetterOpen(false))

  useEffect(() => { escucharFallos() }, [])
  // Con la app ya en marcha se bajan las demás pantallas, para que abran al momento y sin conexión.
  useEffect(() => { if (memberId) return adelantarPantallas() }, [memberId])
  useEffect(() => { estrenoMiembro(memberId) }, [memberId])
  useEffect(() => {
    if (!memberId) return
    estrenoPantalla(tab)
    contarPantalla(tab)
  }, [tab, memberId])

  const refreshMember = useCallback(async () => {
    setLoadError(false)
    setMember((current) => (current && current !== 'cargando' ? current : 'cargando'))
    try {
      setMember(await loadCurrentMember())
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') borrarBorradores()
      setSession(next)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (session) void refreshMember()
    else setMember(null)
  }, [session, refreshMember])

  if (!supabase) {
    return (
      <Shell>
        <section className="card">
          <h1>DANZ Studio</h1>
          <p>Falta conectar la base de datos. Sigue <code>docs/PUESTA_EN_MARCHA.md</code>.</p>
          <a className="button" href={DANZ_APP_URL} target="_blank" rel="noopener noreferrer">Abrir DANZ App ↗</a>
        </section>
      </Shell>
    )
  }
  if (loading) return <Shell><p className="muted center">Cargando…</p></Shell>
  if (loadError) {
    return (
      <Shell>
        <section className="card">
          <p>No se ha podido cargar tu perfil.</p>
          <button className="button" onClick={() => void refreshMember()}>Reintentar</button>
        </section>
      </Shell>
    )
  }
  if (!session || !member || member === 'cargando') {
    // Entrar sigue montado mientras se comprueba el miembro, para no perder el estado del canje.
    return <Shell><Entrar onLinked={refreshMember} checking={Boolean(session) && member === 'cargando'} /></Shell>
  }

  const go = (next: Tab, modo: NotaModo = null) => {
    setNotaModo(modo)
    if (next === 'comunicados') setComunicadoId(null)
    if (next !== tab) {
      soltarCapas()
      const pila = pilaTabs.current
      // Si es la pestaña de la que venías, se vuelve atrás de verdad (sin amontonar historial).
      if (pila.length >= 2 && pila[pila.length - 2] === next) { window.history.back(); return }
      pila.push(next)
      window.history.pushState({ danz: 'tab', tab: next }, '')
    }
    setTab(next)
    window.scrollTo(0, 0)
  }

  if (welcome.letter && (letterOpen || !welcome.letter.seen_at)) {
    return (
      <Carta
        letter={welcome.letter}
        name={member.display_name}
        onClose={() => {
          setLetterOpen(false)
          if (!welcome.letter?.seen_at) void welcome.markSeen()
        }}
      />
    )
  }


  if (guiaOpen && !welcome.loading) {
    return (
      <Guia
        nombre={member.display_name}
        onClose={() => { setGuiaOpen(false); go('inicio') }}
        onPrimeraNota={() => { setGuiaOpen(false); go('notas', 'nueva') }}
      />
    )
  }

  return (
    <div className="app">
      <main className="content">
        <FalloPantalla key={tab}>
          <Suspense fallback={<p className="muted center" role="status">Cargando…</p>}>
            {tab === 'inicio' && <Inicio member={member} welcome={welcome} onGo={go} onOpenLetter={() => setLetterOpen(true)} onOpenGuia={() => setGuiaOpen(true)} onOpinion={() => setOpinion(true)} onIdea={(id) => { setIdeaId(id); go('mesa') }} onReunion={(id) => { setReunionId(id); go('reuniones') }} />}
            {tab === 'llamada' && <Llamada member={member} onVolver={() => go('inicio')} />}
            {tab === 'notas' && <Notas key={notaModo ?? 'lista'} member={member} startNew={notaModo !== null} startDictation={notaModo === 'dictar'} />}
            {tab === 'mesa' && <Mesa member={member} onReuniones={(id) => { setReunionId(id ?? null); go('reuniones') }} onLlamada={() => go('llamada')} inicial={ideaId} />}
            {tab === 'tareas' && <Tareas member={member} onVolver={() => go('inicio')} />}
            {tab === 'sello' && <Sello member={member} onVolver={() => go('inicio')} />}
            {tab === 'agenda' && <Agenda member={member} onVolver={() => go('inicio')} onReuniones={() => { setReunionId(null); go('reuniones') }} onSello={() => go('sello')} />}
            {tab === 'contactos' && <Contactos member={member} onVolver={() => go('inicio')} />}
            {tab === 'comunicados' && <Comunicados key={comunicadoId ?? 'lista'} member={member} inicial={comunicadoId} onVolver={() => go('inicio')} />}
            {tab === 'reuniones' && <Reuniones member={member} inicial={reunionId} onVolver={() => go('mesa')} />}
            {tab === 'material' && <Material member={member} />}
            {tab === 'agente' && <Agente member={member} onAjustes={() => go('yo')} onMesa={() => go('mesa')} onVer={(tipo) => go(tipo === 'tarea' ? 'tareas' : tipo === 'prestamo' ? 'material' : 'agenda')} />}
            {tab === 'yo' && <Yo member={member} onVolver={() => go('inicio')} onOpinion={() => setOpinion(true)} />}
          </Suspense>
        </FalloPantalla>
      </main>
      <nav className="tabbar" aria-label="Secciones">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={item.id === tab || (tab === 'reuniones' && item.id === 'mesa') || (tab !== 'reuniones' && (SECUNDARIAS as readonly string[]).includes(tab) && item.id === 'inicio') ? 'tab active' : 'tab'}
            aria-current={item.id === tab ? 'page' : undefined}
            onClick={() => go(item.id)}
          >
            <item.Icon className="tab-icono" />
            {item.label}
          </button>
        ))}
      </nav>
      {opinion && <Opinion member={member} screen={tab} onClose={() => setOpinion(false)} />}
      {!letterOpen && !opinion && member.role !== 'vip' && (
        <Pendientes
          member={member}
          onListo={pendientesHechos}
          onIr={(d) => {
            if (d.tab === 'reuniones') { setReunionId(d.id ?? null); go('reuniones') }
            else if (d.tab === 'comunicados') { go('comunicados'); setComunicadoId(d.id ?? null) }
          }}
        />
      )}
      {!letterOpen && !opinion && (pendientesListos || member.role === 'vip') && <AvisosImportantes />}
      {salir && (
        <div className="salir-fondo" role="dialog" aria-modal="true" aria-labelledby="salir-titulo">
          <div className="salir-caja">
            <p id="salir-titulo" className="salir-titulo">¿Salir de DANZ Studio?</p>
            <p className="muted small">Si solo querías volver atrás, quédate.</p>
            <div className="fila-botones">
              <button type="button" className="button" onClick={() => setSalir(false)}>Quedarme</button>
              <button type="button" className="button ghost" onClick={() => { setSalir(false); salirRef.current = true; window.history.go(-2) }}>Salir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="shell">{children}</div>
}
