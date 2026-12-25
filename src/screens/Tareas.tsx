// Tareas del colectivo (D086): qué, quién y para cuándo, a la vista de todos.
import { useEffect, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { SinConexion } from '../SinConexion'
import { Ic } from '../brand/Ic'
import { hoyMadrid } from '../domain/material'
import { abiertas, hechasHacePoco, plazoTarea, textoPlazoTarea, type FiltroTareas, type TareaC } from '../domain/tareas'
import { useTareas } from '../useTareas'

type Persona = { id: string; display_name: string }
const NO_GUARDADO = 'No se ha podido guardar. Prueba otra vez.'
const ORIGEN: Record<TareaC['source'], string> = { persona: '', acuerdo: 'Acordada en reunión', acta: 'Del acta' }

function usePersonas() {
  const [personas, setPersonas] = useState<Persona[]>([])
  useEffect(() => {
    void supabase?.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip').order('display_name')
      .then(({ data }) => setPersonas((data ?? []) as Persona[]))
  }, [])
  return personas
}

function Campos({ personas, quien, para, onQuien, onPara }: { personas: Persona[]; quien: string; para: string; onQuien: (v: string) => void; onPara: (v: string) => void }) {
  return (
    <div className="fila-campos">
      <label>Quién
        <select value={quien} onChange={(e) => onQuien(e.target.value)}>
          <option value="">Sin dueño</option>
          {personas.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </select>
      </label>
      <label>Para cuándo<input type="date" value={para} onChange={(e) => onPara(e.target.value)} /></label>
    </div>
  )
}

function Fila({ t, member, personas, datos }: { t: TareaC; member: Member; personas: Persona[]; datos: ReturnType<typeof useTareas> }) {
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState(t.title)
  const [quien, setQuien] = useState(t.owner_member_id ?? '')
  const [para, setPara] = useState(t.due_on ?? '')
  const [aviso, setAviso] = useState<string | null>(null)
  const hoy = hoyMadrid()
  const nombre = personas.find((p) => p.id === t.owner_member_id)?.display_name
  const puedeBorrar = member.role === 'admin' || t.created_by === member.id || t.owner_member_id === member.id

  function abrir() {
    setTitulo(t.title); setQuien(t.owner_member_id ?? ''); setPara(t.due_on ?? ''); setAviso(null)
    setEditando((v) => !v)
  }
  async function hacer(cambios: Parameters<typeof datos.cambiar>[1], cerrar = false) {
    const ok = await datos.cambiar(t.id, cambios)
    setAviso(ok ? null : NO_GUARDADO)
    if (ok && cerrar) setEditando(false)
  }
  async function borrar() {
    if (!supabase || !window.confirm(`¿Borrar la tarea «${t.title}»?`)) return
    const { error } = await supabase.from('studio_shared_tasks').delete().eq('id', t.id)
    if (error) setAviso(NO_GUARDADO); else void datos.recargar()
  }

  return (
    <li className={`tarea-c${t.done_at ? ' hecha' : ` ${plazoTarea(t.due_on, hoy)}`}`}>
      <div className="tarea-c-fila">
        <button type="button" className="tarea-c-check" role="checkbox" aria-checked={Boolean(t.done_at)} aria-label={`Hecha: ${t.title}`} onClick={() => void hacer({ done_at: t.done_at ? null : new Date().toISOString() })}>
          <span className="tarea-check" aria-hidden="true">{t.done_at && <Ic n="check" />}</span>
        </button>
        <button type="button" className="tarea-c-abrir" aria-expanded={editando} onClick={abrir}>
          <strong>{t.title}</strong>
          <span className="tarea-c-datos">
            <span>{nombre ?? 'Sin dueño'}</span>
            {!t.done_at && <span className="tarea-c-plazo">{textoPlazoTarea(t.due_on, hoy)}</span>}
            {ORIGEN[t.source] && <span>{ORIGEN[t.source]}</span>}
          </span>
        </button>
        {!t.owner_member_id && !t.done_at && <button type="button" className="chip" onClick={() => void hacer({ owner_member_id: member.id })}>Me la quedo</button>}
      </div>
      {editando && (
        <form className="tarea-c-editar" onSubmit={(e) => { e.preventDefault(); void hacer({ title: titulo.trim(), owner_member_id: quien || null, due_on: para || null }, true) }}>
          <label>Qué<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={1000} /></label>
          <Campos personas={personas} quien={quien} para={para} onQuien={setQuien} onPara={setPara} />
          <div className="fila-chips">
            <button className="chip on" disabled={titulo.trim().length < 3}>Guardar</button>
            {puedeBorrar && <button type="button" className="chip" onClick={() => void borrar()}>Borrar</button>}
          </div>
        </form>
      )}
      {aviso && <p role="alert" className="alert">{aviso}</p>}
    </li>
  )
}

/** Las tareas que han salido de una reunión, debajo de su acta. */
export function TareasDeReunion({ reunion, member, version }: { reunion: string; member: Member; version?: string | null }) {
  const datos = useTareas(reunion)
  const personas = usePersonas()
  const { recargar } = datos
  // Al rehacer el acta cambian sus tareas.
  useEffect(() => { void recargar() }, [version, recargar])
  if (datos.error) return <SinConexion onReintentar={() => void datos.recargar()} />
  if (!datos.lista.length) return null
  return (
    <div className="seccion">
      <h2 className="seccion-titulo sin-margen">Tareas de esta reunión</h2>
      <p className="muted small sin-margen">Repasad quién lleva cada una y para cuándo. Se ven también en «Tareas».</p>
      <ul className="tareas-c">{datos.lista.map((t) => <Fila key={t.id} t={t} member={member} personas={personas} datos={datos} />)}</ul>
    </div>
  )
}

export function Tareas({ member, onVolver }: { member: Member; onVolver: () => void }) {
  const datos = useTareas()
  const personas = usePersonas()
  const [filtro, setFiltro] = useState<FiltroTareas>('mias')
  const [nueva, setNueva] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [quien, setQuien] = useState(member.id)
  const [para, setPara] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const visibles = abiertas(datos.lista, filtro, member.id)
  const hechas = hechasHacePoco(datos.lista, filtro, member.id)

  async function crear(event: FormEvent) {
    event.preventDefault()
    if (!supabase || guardando || titulo.trim().length < 3) return
    setGuardando(true)
    const { error } = await supabase.from('studio_shared_tasks').insert({ title: titulo.trim(), owner_member_id: quien || null, due_on: para || null, created_by: member.id })
    setGuardando(false)
    if (error) { setAviso(NO_GUARDADO); return }
    setAviso(null); setTitulo(''); setPara(''); setNueva(false)
    setFiltro(quien === member.id ? 'mias' : quien ? 'todas' : 'sin')
    void datos.recargar()
  }

  const filtros: { id: FiltroTareas; label: string }[] = [{ id: 'mias', label: 'Mías' }, { id: 'todas', label: 'De todos' }, { id: 'sin', label: 'Sin dueño' }]
  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">Quién hace qué</p>
        <h1 className="titulo-grande">Tareas</h1>
      </header>
      {nueva ? (
        <form className="card stack" onSubmit={crear}>
          <label>¿Qué hay que hacer?<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={1000} autoFocus placeholder="Ej.: pedir presupuesto de camisetas" /></label>
          <Campos personas={personas} quien={quien} para={para} onQuien={setQuien} onPara={setPara} />
          <div className="fila-botones">
            <button className="button" disabled={guardando || titulo.trim().length < 3}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" className="button ghost" onClick={() => setNueva(false)}>Cancelar</button>
          </div>
        </form>
      ) : <button type="button" className="button" onClick={() => setNueva(true)}>+ Nueva tarea</button>}
      {aviso && <p role="alert" className="alert">{aviso}</p>}
      <div className="chips" role="group" aria-label="Qué tareas ver">
        {filtros.map((f) => <button key={f.id} type="button" className={filtro === f.id ? 'chip on' : 'chip'} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.label} ({abiertas(datos.lista, f.id, member.id).length})</button>)}
      </div>
      {datos.cargando && <p className="muted">Cargando…</p>}
      {datos.error && <SinConexion onReintentar={() => void datos.recargar()} />}
      {!datos.cargando && !datos.error && visibles.length === 0 && (
        <p className="card muted">{filtro === 'mias' ? 'No tienes tareas pendientes.' : filtro === 'sin' ? 'Todas tienen dueño.' : 'No hay tareas pendientes.'}</p>
      )}
      {!datos.error && visibles.length > 0 && <ul className="tareas-c">{visibles.map((t) => <Fila key={t.id} t={t} member={member} personas={personas} datos={datos} />)}</ul>}
      {!datos.error && hechas.length > 0 && (
        <div className="seccion">
          <h2 className="seccion-titulo sin-margen">Hechas esta semana</h2>
          <ul className="tareas-c">{hechas.map((t) => <Fila key={t.id} t={t} member={member} personas={personas} datos={datos} />)}</ul>
        </div>
      )}
    </section>
  )
}
