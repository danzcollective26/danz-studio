import { useState, type FormEvent } from 'react'
import { supabase, friendlyError } from '../supabase'

/** Entrada sin contraseña: código por correo (o enlace) y Google si está activado. */
export function Entrar() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function sendCode(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (error) setMessage(friendlyError(error))
    else setStep('code')
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setMessage(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) setMessage(friendlyError(error))
  }

  async function google() {
    if (!supabase) return
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setMessage('Google todavía no está activado. Entra con tu correo.')
  }

  return (
    <section className="card">
      <h1>DANZ Studio</h1>
      <p className="muted">La app del colectivo. Entra con tu correo; no hay contraseña.</p>
      {step === 'email' ? (
        <form onSubmit={sendCode} className="stack">
          <label>
            Correo
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="button" disabled={busy}>{busy ? 'Enviando…' : 'Enviarme el código'}</button>
          <button type="button" className="button ghost" onClick={() => void google()}>Entrar con Google</button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <p>Te hemos enviado un correo a <strong>{email}</strong>. Escribe el código o pulsa el enlace del correo.</p>
          <label>
            Código
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="button" disabled={busy || code.trim().length < 6}>{busy ? 'Comprobando…' : 'Entrar'}</button>
          <button type="button" className="button ghost" onClick={() => setStep('email')}>Cambiar correo</button>
        </form>
      )}
      {message && <p role="alert" className="alert">{message}</p>}
    </section>
  )
}
