// Lo que el agente propone crear (D092): se revisa, se cambia si hace falta y solo se guarda al confirmar.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { Ic } from '../brand/Ic'
import { TIPOS_EVENTO } from '../domain/agenda'
import { errorMaterial, hoyMadrid, sumarDias } from '../domain/material'
import { desdeLocal } from '../domain/reuniones'
import { crearEvento } from '../eventos'

export type Propuesta =
  | { tipo: 'tarea'; title: string; due_on: string | null }
  | { tipo: 'prestamo'; item_id: string; name: string; reason: string; due_on: string }
  | { tipo: 'evento'; title: string; kind: string; day: string; time: string | null; place: string | null }

const TEXTOS = {
  tarea: { icono: 'tareas', titulo: 'Tarea para ti', boton: 'Crear tarea', hecho: 'Apuntada en Tareas.', ver: 'Verla', quien: 'La verá todo el colectivo.' },
  prestamo: { icono: 'caja', titulo: 'Préstamo', boton: 'Me lo llevo', hecho: 'Te lo llevas. Queda apuntado en Material.', ver: 'Verlo', quien: 'Queda a tu nombre hasta que lo devuelvas.' },
  evento: { icono: 'calendario', titulo: 'Para la Agenda', boton: 'Añadir', hecho: 'Ya está en la Agenda y sales como que vas.', ver: 'Verlo', quien: 'Lo verá todo el colectivo.' },
} as const

export function PropuestaAgente({ inicial, member, onVer, onDescartar }: { inicial: Propuesta; member: Member; onVer: (tipo: Propuesta['tipo']) => void; onDescartar: () => void }) {
  const [p, setP] = useState(inicial)
  const [estado, setEstado] = useState<'pregunta' | 'guardando' | 'hecho'>('pregunta')
  const [error, setError] = useState<string | null>(null)
  const caja = useRef<HTMLFormElement>(null)
  // La ficha entera a la vista: si no, los botones quedan debajo de la barra de escribir.
  useEffect(() => { caja.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [])
  const t = TEXTOS[p.tipo]
  const hoy = hoyMadrid()

  async function crear(): Promise<string | null> {
    if (!supabase) return 'No hay conexión.'
    const generico = 'No se ha podido guardar. Prueba otra vez.'
    if (p.tipo === 'tarea') {
      const { error: e } = await supabase.from('studio_shared_tasks').insert({ title: p.title.trim(), owner_member_id: member.id, due_on: p.due_on, created_by: member.id })
      return e ? generico : null
    }
    if (p.tipo === 'prestamo') {
      const { error: e } = await supabase.rpc('studio_take_item', { p_item: p.item_id, p_reason: p.reason.trim(), p_due: p.due_on })
      return e ? errorMaterial(e.message) : null
    }
    const id = await crearEvento({ title: p.title.trim(), kind: p.kind, starts_at: desdeLocal(`${p.day}T${p.time ?? '12:00'}`), ends_at: null, all_day: !p.time, place: p.place?.trim() || null, notes: null }, member.id)
    return id ? null : generico
  }
  async function confirmar(e: FormEvent) {
    e.preventDefault()
    if (estado !== 'pregunta') return
    setEstado('guardando')
    setError(null)
    const fallo = await crear()
    setError(fallo)
    setEstado(fallo ? 'pregunta' : 'hecho')
  }

  if (estado === 'hecho') {
    return (
      <div className="idea-propuesta" role="status">
        <p className="leido-ok">{t.hecho} <button type="button" className="enlace-suave" onClick={() => onVer(p.tipo)}>{t.ver}</button></p>
      </div>
    )
  }
  const texto = p.tipo === 'prestamo' ? p.reason : p.title
  return (
    <form ref={caja} className="idea-propuesta ficha-agente" aria-label={t.titulo} onSubmit={(e) => void confirmar(e)}>
      <p className="idea-propuesta-eyebrow"><Ic n={t.icono} /> {t.titulo}</p>
      {p.tipo === 'prestamo' && <><strong>{p.name}</strong><label>Para qué<input value={p.reason} onChange={(e) => setP({ ...p, reason: e.target.value })} maxLength={300} /></label></>}
      {p.tipo === 'tarea' && <label>Qué hay que hacer<textarea value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} rows={2} maxLength={1000} /></label>}
      {p.tipo === 'evento' && <label>Qué<input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} maxLength={120} /></label>}
      {p.tipo === 'evento' ? (
        <>
          <div className="fila-campos">
            <label>Día<input type="date" value={p.day} min={hoy} required onChange={(e) => setP({ ...p, day: e.target.value })} /></label>
            <label>Hora<input type="time" value={p.time ?? ''} onChange={(e) => setP({ ...p, time: e.target.value || null })} /></label>
          </div>
          <div className="fila-campos">
            <label>Tipo<select value={p.kind} onChange={(e) => setP({ ...p, kind: e.target.value })}>{TIPOS_EVENTO.filter((x) => x.id !== 'reunion' && x.id !== 'lanzamiento').map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <label>Dónde<input value={p.place ?? ''} onChange={(e) => setP({ ...p, place: e.target.value })} maxLength={80} placeholder="Opcional" /></label>
          </div>
        </>
      ) : (
        <label>{p.tipo === 'prestamo' ? 'Lo devuelves el' : 'Para cuándo'}
          <input type="date" value={p.due_on ?? ''} min={hoy} max={p.tipo === 'prestamo' ? sumarDias(hoy, 60) : undefined} required={p.tipo === 'prestamo'}
            onChange={(e) => setP(p.tipo === 'prestamo' ? { ...p, due_on: e.target.value } : { ...p, due_on: e.target.value || null })} />
        </label>
      )}
      {error && <p role="alert" className="alert">{error}</p>}
      <div className="fila-botones">
        <button className="button" disabled={estado === 'guardando' || texto.trim().length < 3}>{estado === 'guardando' ? 'Guardando…' : t.boton}</button>
        <button type="button" className="button ghost" onClick={onDescartar}>Ahora no</button>
      </div>
      <p className="muted small sin-margen">{t.quien} Tu conversación sigue siendo privada.</p>
    </form>
  )
}
