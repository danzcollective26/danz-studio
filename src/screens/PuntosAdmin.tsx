import { useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { useMaterial } from '../useMaterial'
import { errorMaterial, nivel } from '../domain/material'

/** Solo administradores: puntos de confianza por la cuota del estudio u otros ajustes. */
export function PuntosAdmin({ member }: { member: Member }) {
  const datos = useMaterial(member.id)
  const otros = datos.miembros.filter((m) => m.id !== member.id)
  const [quien, setQuien] = useState('')
  const [puntos, setPuntos] = useState(2)
  const [tipo, setTipo] = useState<'cuota' | 'ajuste'>('cuota')
  const [motivo, setMotivo] = useState('Cuota del estudio a tiempo')
  const [estado, setEstado] = useState<string | null>(null)

  async function dar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !quien) return
    const { error } = await supabase.rpc('studio_award_points', { p_member: quien, p_points: puntos, p_kind: tipo, p_reason: motivo })
    if (error) { setEstado(errorMaterial(error.message)); return }
    setEstado(`Hecho: ${puntos > 0 ? '+' : ''}${puntos} a ${datos.nombreDe(quien)}.`)
    void datos.recargar()
  }

  return (
    <section className="card stack">
      <h2>Puntos de confianza</h2>
      <p className="muted small">Para la cuota del estudio o para agradecer una ayuda. Los préstamos suman y restan solos. No puedes darte puntos a ti mismo.</p>
      <ul className="tabla-puntos">
        {otros.map((m) => {
          const p = datos.puntosDe(m.id)
          return <li key={m.id}><span>{m.display_name}</span><span className="muted small">{nivel(p).nombre}</span><strong>{p}</strong></li>
        })}
      </ul>
      <form className="stack" onSubmit={dar}>
        <label>¿A quién?
          <select value={quien} onChange={(e) => setQuien(e.target.value)} required>
            <option value="">Elige…</option>
            {otros.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
          </select>
        </label>
        <div className="chips">
          {[-2, -1, 1, 2, 3].map((n) => <button key={n} type="button" className={puntos === n ? 'chip on' : 'chip'} onClick={() => setPuntos(n)}>{n > 0 ? `+${n}` : n}</button>)}
        </div>
        <div className="chips">
          <button type="button" className={tipo === 'cuota' ? 'chip on' : 'chip'} onClick={() => { setTipo('cuota'); setMotivo(puntos > 0 ? 'Cuota del estudio a tiempo' : 'Cuota del estudio con retraso') }}>Cuota</button>
          <button type="button" className={tipo === 'ajuste' ? 'chip on' : 'chip'} onClick={() => { setTipo('ajuste'); setMotivo('Echó una mano') }}>Otro motivo</button>
        </div>
        <label>Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} required /></label>
        <button className="button" disabled={!quien || motivo.trim().length < 3}>Guardar</button>
      </form>
      {estado && <p role="status" className="muted">{estado}</p>}
    </section>
  )
}
