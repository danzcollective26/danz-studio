import { useEffect, useState } from 'react'
import { ATAJO_URL } from '../config'
import { supabase } from '../supabase'

/** Código personal para el Atajo «Compartir con DANZ» del iPhone. Se muestra una sola vez. */
export function AtajoIphone() {
  const [hasToken, setHasToken] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void supabase?.rpc('studio_has_capture_token').then(({ data }) => setHasToken(Boolean(data)))
  }, [])

  async function create() {
    if (!supabase || busy) return
    setBusy(true)
    const { data, error } = await supabase.rpc('studio_new_capture_token')
    setBusy(false)
    if (error || typeof data !== 'string') {
      setStatus('No se ha podido crear el código.')
      return
    }
    setToken(data)
    setHasToken(true)
    setStatus(null)
  }

  async function copy() {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setStatus('Copiado. Pégalo cuando el atajo te lo pida.')
    } catch {
      setStatus('No se ha podido copiar: mantén pulsado el código y cópialo a mano.')
    }
  }

  return (
    <section className="card stack">
      <h2>Compartir desde el iPhone</h2>
      <p className="muted">
        Con el atajo «Compartir con DANZ», cualquier audio, foto o texto de WhatsApp llega a tus notas desde el
        menú Compartir. Se guarda como nota privada; luego decides si la haces pública.
      </p>
      <ol className="roadmap">
        <li>{ATAJO_URL ? <a href={ATAJO_URL} target="_blank" rel="noopener noreferrer">Instala el atajo</a> : 'Instala el atajo (Cosa te pasará el enlace)'}.</li>
        <li>Crea tu código aquí abajo y pégalo cuando el atajo lo pida.</li>
        <li>En WhatsApp: mantén pulsado el audio → Compartir → «Compartir con DANZ».</li>
      </ol>
      {token ? (
        <>
          <p className="token" aria-label="Tu código">{token}</p>
          <button className="button" onClick={() => void copy()}>Copiar código</button>
          <p className="muted small">Solo se muestra ahora. No lo compartas: quien lo tenga puede escribir notas a tu nombre.</p>
        </>
      ) : (
        <button className="button ghost" onClick={() => void create()} disabled={busy}>
          {hasToken ? 'Crear un código nuevo (el anterior deja de valer)' : 'Crear mi código del atajo'}
        </button>
      )}
      {status && <p role="status" className="muted">{status}</p>}
    </section>
  )
}
