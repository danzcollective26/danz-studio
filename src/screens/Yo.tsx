import { useEffect, useState, type FormEvent } from 'react'
import { LENGTHS, TONES, greetingFor, type AgentSettings } from '../domain/rules'
import { Ic } from '../brand/Ic'
import { supabase, type Member } from '../supabase'
import { useAgentSettings } from '../useAgentSettings'
import { AtajoIphone } from './AtajoIphone'
import { FotosCartas } from './FotosCartas'
import { PuntosAdmin } from './PuntosAdmin'
import { Estreno } from './Estreno'
import { Copias } from './Copias'
import { AvisosCard } from './AvisosCard'
import { CorreoGoogle } from './CorreoGoogle'

const HUMOR = ['Serio', 'Un toque', 'Con gracia', 'Sin filtro']

/** Perfil y personalización del agente personal (D027). */
export function Yo({ member, onVolver, onOpinion }: { member: Member; onVolver: () => void; onOpinion: () => void }) {
  const { settings, ready, save } = useAgentSettings(member.id)
  const [draft, setDraft] = useState<AgentSettings>(settings)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => setDraft(settings), [settings])

  const set = <K extends keyof AgentSettings>(key: K, value: AgentSettings[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setStatus(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setStatus('Guardando…')
    setStatus((await save(draft)) ? 'Guardado.' : 'No se ha podido guardar.')
  }

  return (
    <section className="stack">
      <button type="button" className="volver" onClick={onVolver}>‹ Inicio</button>
      <header className="hero">
        <p className="eyebrow">{member.role === 'admin' ? 'Administrador' : member.role === 'vip' ? 'Invitado VIP' : 'Miembro'}</p>
        <h1>{member.display_name}</h1>
      </header>

      <button type="button" className="opinion-banda" onClick={onOpinion}>
        <span aria-hidden="true"><Ic n="bocadillo" /></span>
        <span><strong>¿Qué te parece la app?</strong><span className="muted small"> Cuéntaselo a Cosa en un momento.</span></span>
      </button>
      {member.role === 'admin' && <Estreno yo={member.id} />}

      <form className="card stack" onSubmit={submit} aria-busy={!ready}>
        <h2>Tu agente personal</h2>
        <p className="muted">Así te hablará. Lo puedes cambiar cuando quieras.</p>

        <label>
          Nombre del agente
          <input value={draft.agentName} maxLength={30} onChange={(e) => set('agentName', e.target.value)} />
        </label>
        <label>
          Cómo te llama
          <input value={draft.nickname} maxLength={30} placeholder={member.display_name} onChange={(e) => set('nickname', e.target.value)} />
        </label>

        <fieldset>
          <legend>Tono</legend>
          <div className="chips">
            {TONES.map((tone) => (
              <button type="button" key={tone} className={draft.tone === tone ? 'chip on' : 'chip'} aria-pressed={draft.tone === tone} onClick={() => set('tone', tone)}>
                {tone}
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          Humor: {HUMOR[draft.humor]}
          <input type="range" min={0} max={3} step={1} value={draft.humor} onChange={(e) => set('humor', Number(e.target.value) as AgentSettings['humor'])} />
        </label>

        <fieldset>
          <legend>Respuestas</legend>
          <div className="chips">
            {LENGTHS.map((length) => (
              <button type="button" key={length} className={draft.length === length ? 'chip on' : 'chip'} aria-pressed={draft.length === length} onClick={() => set('length', length)}>
                {length}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="row">
          <input type="checkbox" checked={draft.emojis} onChange={(e) => set('emojis', e.target.checked)} />
          Usar emojis
        </label>

        <label>
          Saludo propio (opcional)
          <input value={draft.greeting} maxLength={120} placeholder={greetingFor({ ...draft, greeting: '' }, member.display_name)} onChange={(e) => set('greeting', e.target.value)} />
        </label>

        <div className="row">
          <label>
            Sin avisos desde
            <input type="time" value={draft.quietFrom} onChange={(e) => set('quietFrom', e.target.value)} />
          </label>
          <label>
            hasta
            <input type="time" value={draft.quietTo} onChange={(e) => set('quietTo', e.target.value)} />
          </label>
        </div>

        <p className="muted small">En ese rato no te llega ningún aviso al móvil, tampoco los de reuniones. Lo importante te sale al abrir la app. Los recordatorios del día salen entre las 10:00 y las 11:00: si tu silencio pisa esa hora, tampoco te llegan.</p>

        <button className="button" disabled={!ready}>Guardar</button>
        {status && <p role="status" className="muted">{status}</p>}
      </form>

      {member.role !== 'vip' && <AtajoIphone />}
      <AvisosCard memberId={member.id} />
      {member.role !== 'vip' && <CorreoGoogle memberId={member.id} />}
      {member.role === 'admin' && <FotosCartas />}
      {member.role === 'admin' && <PuntosAdmin member={member} />}
      {member.role === 'admin' && <Copias />}

      <button className="button ghost" onClick={() => void supabase?.auth.signOut()}>Cerrar sesión</button>
    </section>
  )
}
