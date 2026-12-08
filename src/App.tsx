import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { DANZ_APP_URL } from './config'
import { supabase, loadCurrentMember, type Member } from './supabase'
import { Entrar } from './screens/Entrar'
import { Inicio } from './screens/Inicio'
import { Yo } from './screens/Yo'
import { Proximamente } from './screens/Proximamente'
import { Notas } from './screens/Notas'
import { Mesa } from './screens/Mesa'
import { Carta } from './screens/Carta'
import { useWelcome } from './useWelcome'

const TABS = [
  { id: 'inicio', label: 'Inicio', icon: '◎' },
  { id: 'notas', label: 'Notas', icon: '✎' },
  { id: 'mesa', label: 'Mesa', icon: '▦' },
  { id: 'material', label: 'Material', icon: '◫' },
  { id: 'yo', label: 'Yo', icon: '☺' },
] as const
type Tab = (typeof TABS)[number]['id']

const startNew = new URLSearchParams(window.location.search).get('nueva') === '1'

function initialTab(): Tab {
  const wanted = new URLSearchParams(window.location.search).get('pestana')
  return TABS.find((tab) => tab.id === wanted)?.id ?? 'inicio'
}

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null | 'cargando'>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [letterOpen, setLetterOpen] = useState(false)
  const welcome = useWelcome(member && member !== 'cargando' ? member.id : null)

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

  return (
    <div className="app">
      <main className="content">
        {tab === 'inicio' && <Inicio member={member} welcome={welcome} onOpenLetter={() => setLetterOpen(true)} />}
        {tab === 'notas' && <Notas member={member} startNew={startNew} />}
        {tab === 'mesa' && <Mesa member={member} />}
        {tab === 'material' && <Proximamente title="Material" text="Ropa, piezas 3D, filamento y préstamos, con avisos para devolver." />}
        {tab === 'yo' && <Yo member={member} />}
      </main>
      <nav className="tabbar" aria-label="Secciones">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={item.id === tab ? 'tab active' : 'tab'}
            aria-current={item.id === tab ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
          </button>
        ))}
        <a className="tab" aria-label="Abrir DANZ Collective App" href={DANZ_APP_URL} target="_blank" rel="noopener noreferrer">
          <span aria-hidden="true">↗</span>
          DANZ
        </a>
      </nav>
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="shell">{children}</div>
}
