import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { Ic } from '../brand/Ic'

/** Correo de Google para el calendario del sello (D082): al guardarlo, el calendario «DANZ Sello» se te comparte solo. */
export function CorreoGoogle({ memberId }: { memberId: string }) {
  const [email, setEmail] = useState('')
  const [guardado, setGuardado] = useState('')
  const [estado, setEstado] = useState<string | null>(null)
  useEffect(() => {
    if (!supabase) return
    void supabase.from('studio_google_accounts').select('email').eq('member_id', memberId).maybeSingle().then(({ data }) => {
      const e = (data as { email?: string } | null)?.email ?? ''
      setEmail(e); setGuardado(e)
    })
  }, [memberId])

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const limpio = email.trim().toLowerCase()
    if (limpio && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) return setEstado('Revisa el correo: parece mal escrito.')
    const { error } = await supabase.rpc('studio_set_google_email', { p_email: limpio })
    if (error) return setEstado('No se ha podido guardar.')
    setGuardado(limpio); setEmail(limpio)
    setEstado(limpio ? 'Guardado. En unos minutos te llega el calendario «DANZ Sello» a tu Google Calendar.' : 'Quitado. Ya no se te compartirá el calendario.')
  }

  return (
    <form className="card stack" onSubmit={guardar}>
      <h2><Ic n="calendario" /> Tu Google Calendar</h2>
      <p className="muted">Pon tu correo de Google y te llegan los lanzamientos del sello a tu calendario. Puedes cambiarlos desde allí o desde la app.</p>
      <label>
        Correo de Google
        <input type="email" inputMode="email" autoComplete="email" value={email} maxLength={120} placeholder="tunombre@gmail.com" onChange={(e) => { setEmail(e.target.value); setEstado(null) }} />
      </label>
      <button className="button" disabled={email.trim().toLowerCase() === guardado}>Guardar</button>
      {estado && <p className="muted small" role="status">{estado}</p>}
      <p className="muted small">Solo lo ves tú y el administrador.</p>
    </form>
  )
}
