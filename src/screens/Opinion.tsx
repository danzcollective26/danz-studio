import { useState, type FormEvent } from 'react'
import { supabase, type Member } from '../supabase'
import { YeppoFlor } from '../brand/YeppoFlor'

type Mood = 'bien' | 'regular' | 'mal'
const MOODS: { id: Mood; cara: string; texto: string }[] = [
  { id: 'bien', cara: '😍', texto: 'Me mola' },
  { id: 'regular', cara: '🤔', texto: 'Regular' },
  { id: 'mal', cara: '😵‍💫', texto: 'Me lía' },
]

/** Hoja para dejar una opinión sobre la app. Le llega a Cosa para mejorarla. */
export function Opinion({ member, screen, onClose }: { member: Member; screen: string; onClose: () => void }) {
  const [mood, setMood] = useState<Mood | null>(null)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'editando' | 'enviando' | 'hecho' | 'error'>('editando')

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !texto.trim()) return
    setEstado('enviando')
    const { error } = await supabase.from('studio_feedback').insert({
      member_id: member.id, kind: 'opinion', body: texto.trim().slice(0, 10000), screen: screen.slice(0, 40), mood,
    })
    setEstado(error ? 'error' : 'hecho')
  }

  return (
    <div className="hoja-fondo" role="presentation" onClick={onClose}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label="Tu opinión" onClick={(e) => e.stopPropagation()}>
        <span className="hoja-asa" aria-hidden="true" />
        {estado === 'hecho' ? (
          <div className="stack centrado">
            <YeppoFlor gesto="feliz" className="hoja-yeppo" />
            <h2>¡Gracias, {member.display_name}!</h2>
            <p className="muted">Cosa lo leerá para mejorar la app.</p>
            <button type="button" className="button" onClick={onClose}>Cerrar</button>
          </div>
        ) : (
          <form className="stack" onSubmit={enviar}>
            <h2>¿Qué te parece?</h2>
            <p className="muted small">Lo que escribas aquí le llega a Cosa para mejorar la app. Tus chats con tu agente no.</p>
            <div className="caras" role="radiogroup" aria-label="Cómo te sientes con la app">
              {MOODS.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={mood === m.id} className={mood === m.id ? 'cara elegida' : 'cara'} onClick={() => setMood(m.id)}>
                  <span aria-hidden="true">{m.cara}</span>{m.texto}
                </button>
              ))}
            </div>
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={4}
              maxLength={10000}
              placeholder="Algo que no entiendes, que falla, que echas en falta o que te flipa…"
              aria-label="Tu opinión"
              autoFocus
            />
            {estado === 'error' && <p role="alert" className="muted">No se ha podido enviar. Prueba otra vez.</p>}
            <button className="button" disabled={!texto.trim() || estado === 'enviando'}>{estado === 'enviando' ? 'Enviando…' : 'Enviar a Cosa'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
