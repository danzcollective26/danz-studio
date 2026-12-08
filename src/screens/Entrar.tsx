import { useState, type FormEvent } from 'react'
import { normalizeInviteCode } from '../domain/rules'
import { supabase, friendlyError } from '../supabase'
import { InstallButton } from '../pwa/InstallButton'

/**
 * Entrada con el código personal: se escribe una vez y el móvil queda dentro.
 * Por debajo se crea una sesión anónima de Supabase y se vincula al miembro con
 * el código (de un solo uso). El correo queda como alternativa.
 */
export function Entrar({ onLinked, checking }: { onLinked: () => Promise<void>; checking: boolean }) {
  const [raw, setRaw] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [mode, setMode] = useState<'codigo' | 'correo'>('codigo')
  const code = normalizeInviteCode(raw)

  async function enterWithCode(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !code || busy) return
    setBusy(true)
    setMessage(null)
    const { data } = await supabase.auth.getSession()
    let createdAnonymous = false
    if (!data.session) {
      const { error } = await supabase.auth.signInAnonymously()
      if (error) {
        setBusy(false)
        setMessage(/anonymous/i.test(error.message)
          ? 'La entrada con código aún no está activada. Avisa al administrador o entra con tu correo.'
          : friendlyError(error))
        return
      }
      createdAnonymous = true
    }
    const { error } = await supabase.rpc('studio_claim_invitation', { p_code: code })
    if (error) {
      if (createdAnonymous) await supabase.auth.signOut()
      setBusy(false)
      setMessage(friendlyError(error))
      return
    }
    await onLinked()
    setBusy(false)
  }

  if (checking && !busy) return <p className="muted center">Cargando…</p>

  return (
    <section className="card">
      <h1>DANZ Studio</h1>
      {mode === 'codigo' ? (
        <>
          <p className="muted">Escribe tu código DANZ. Solo hace falta una vez en este móvil.</p>
          <form onSubmit={enterWithCode} className="stack">
            <label>
              Tu código
              <input
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="XXXX-XXXX-XXXX"
              />
            </label>
            <button className="button" disabled={!code || busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
          </form>
          <button type="button" className="button ghost" onClick={() => setMode('correo')}>Prefiero entrar con mi correo</button>
        </>
      ) : (
        <CorreoForm onBack={() => setMode('codigo')} />
      )}
      {message && <p role="alert" className="alert">{message}</p>}
      <InstallButton />
    </section>
  )
}

/** Alternativa: código de 6 cifras o enlace por correo. Después se pide el código DANZ igualmente. */
function CorreoForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (error) setMessage(friendlyError(error))
    else setSent(true)
  }

  async function verify(event: FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp.trim(), type: 'email' })
    setBusy(false)
    if (error) setMessage(friendlyError(error))
  }

  return (
    <>
      {!sent ? (
        <form onSubmit={send} className="stack">
          <label>
            Correo
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="button" disabled={busy}>{busy ? 'Enviando…' : 'Enviarme el acceso'}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <p>Te hemos enviado un correo a <strong>{email}</strong>. Pulsa el enlace o escribe el código.</p>
          <label>
            Código del correo
            <input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} />
          </label>
          <button className="button" disabled={busy || otp.trim().length < 6}>Entrar</button>
        </form>
      )}
      <button type="button" className="button ghost" onClick={onBack}>Volver al código</button>
      {message && <p role="alert" className="alert">{message}</p>}
    </>
  )
}
