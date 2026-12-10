import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { DANZ_APP_URL } from './config'
import { supabase, loadCurrentMember, type Member } from './supabase'
import { Entrar } from './screens/Entrar'
import { Inicio } from './screens/Inicio'
import { Yo } from './screens/Yo'
import { Notas } from './screens/Notas'
import { Mesa } from './screens/Mesa'
import { Agente } from './screens/Agente'
import { Material } from './screens/Material'
import { Reuniones } from './screens/Reuniones'
import { Comunicados } from './screens/Comunicados'
import { Contactos } from './screens/Contactos'
import { Agenda } from './screens/Agenda'
import { Sello } from './screens/Sello'
import { Carta } from './screens/Carta'
import { Guia, contarGuia, guiaVista } from './screens/Guia'
import { Llamada } from './screens/Llamada'
import { Opinion } from './screens/Opinion'
import { contarPantalla, escucharFallos, estrenoMiembro, estrenoPantalla } from './estreno'
import { useWelcome } from './useWelcome'
import { IconoCaja, IconoDebate, IconoNota, IconoPizarra, IconoBandera } from './brand/Iconos'

const TABS = [
  { id: 'inicio', label: 'Inicio', Icon: IconoBandera },
  { id: 'notas', label: 'Notas', Icon: IconoNota },
  { id: 'mesa', label: 'Mesa', Icon: IconoPizarra },
  { id: 'material', label: 'Material', Icon: IconoCaja },
  { id: 'agente', label: 'Agente', Icon: IconoDebate },
] as const
// Cinco pestañas en la barra. «Yo» se abre desde tu cara en Inicio; el resto, desde Inicio o la Mesa.
const SECUNDARIAS = ['yo', 'reuniones', 'comunicados', 'contactos', 'agenda', 'sello', 'llamada'] as const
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
  const memberId = member && member !== 'cargando' ? member.id : null

  useEffect(() => { escucharFallos() }, [])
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
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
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
        {tab === 'inicio' && <Inicio member={member} welcome={welcome} onGo={go} onOpenLetter={() => setLetterOpen(true)} onOpenGuia={() => setGuiaOpen(true)} onOpinion={() => setOpinion(true)} onIdea={(id) => { setIdeaId(id); go('mesa') }} />}
        {tab === 'llamada' && <Llamada member={member} onVolver={() => go('inicio')} />}
        {tab === 'notas' && <Notas key={notaModo ?? 'lista'} member={member} startNew={notaModo !== null} startDictation={notaModo === 'dictar'} />}
        {tab === 'mesa' && <Mesa member={member} onReuniones={() => go('reuniones')} onLlamada={() => go('llamada')} inicial={ideaId} />}
        {tab === 'sello' && <Sello member={member} onVolver={() => go('inicio')} />}
        {tab === 'agenda' && <Agenda member={member} onVolver={() => go('inicio')} onReuniones={() => go('reuniones')} onSello={() => go('sello')} />}
        {tab === 'contactos' && <Contactos member={member} onVolver={() => go('inicio')} />}
        {tab === 'comunicados' && <Comunicados member={member} inicial={comunicadoInicial} onVolver={() => go('inicio')} />}
        {tab === 'reuniones' && <Reuniones member={member} onVolver={() => go('mesa')} />}
        {tab === 'material' && <Material member={member} />}
        {tab === 'agente' && <Agente member={member} onAjustes={() => go('yo')} onMesa={() => go('mesa')} />}
        {tab === 'yo' && <Yo member={member} onVolver={() => go('inicio')} onOpinion={() => setOpinion(true)} />}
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
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="shell">{children}</div>
}
