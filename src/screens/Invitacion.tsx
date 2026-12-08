import { useState, type FormEvent } from 'react'
import { normalizeInviteCode } from '../domain/rules'
import { supabase, friendlyError } from '../supabase'

/** Primer acceso: vincular la cuenta a un miembro con un código de invitación. */
export function Invitacion({ onLinked }: { onLinked: () => Promise<void> }) {
  const [raw, setRaw] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const code = normalizeInviteCode(raw)

  async function claim(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !code || busy) return
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.rpc('studio_claim_invitation', { p_code: code })
    setBusy(false)
    if (error) setMessage(friendlyError(error))
    else await onLinked()
  }

  return (
    <section className="card">
      <h1>Bienvenido a DANZ Studio</h1>
      <p className="muted">
        Escribe el código de invitación que te ha pasado el colectivo. Solo hace falta la primera vez;
        puedes vincular como mucho dos formas de entrar (por ejemplo correo y Google).
      </p>
      <form onSubmit={claim} className="stack">
        <label>
          Código de invitación
          <input value={raw} onChange={(e) => setRaw(e.target.value)} autoCapitalize="characters" autoComplete="off" />
        </label>
        <button className="button" disabled={!code || busy}>{busy ? 'Comprobando…' : 'Unirme'}</button>
      </form>
      {message && <p role="alert" className="alert">{message}</p>}
      <button className="button ghost" onClick={() => void supabase?.auth.signOut()}>Salir</button>
    </section>
  )
}
