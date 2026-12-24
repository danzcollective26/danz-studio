import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Copia = { created_at: string; tables: number; size_bytes: number }

const fecha = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(new Date(iso))
const tam = (b: number) => (b > 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`)

/** Copias de seguridad: estado de las nocturnas y descarga manual (solo admin). */
export function Copias() {
  const [copias, setCopias] = useState<Copia[]>([])
  const [estado, setEstado] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    void supabase.rpc('studio_backup_status').then(({ data }) => setCopias((data ?? []) as Copia[]))
  }, [])

  async function descargar() {
    if (!supabase) return
    setEstado('Preparando la copia…')
    const { data, error } = await supabase.rpc('studio_backup_export')
    if (error || !data) { setEstado('No se ha podido preparar. Prueba otra vez.'); return }
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `DANZ-Studio-copia-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    setEstado('Copia descargada. Guárdala en Drive o en tu ordenador.')
  }

  const ultima = copias[0]
  return (
    <div className="card stack">
      <h2>Copias de seguridad</h2>
      <p className="muted small">
        Cada noche se guarda una copia completa de todo (se conservan las 14 últimas).
        {ultima?.created_at ? ` Última: ${fecha(ultima.created_at)} · ${tam(ultima.size_bytes)}.` : ' La primera se hará esta noche.'}
      </p>
      <button type="button" className="button ghost" onClick={() => void descargar()}>Descargar copia ahora</button>
      <p className="muted small">La copia que descargas no lleva los chats con los agentes ni las notas anónimas o «solo yo» de nadie. Las copias de cada noche sí los llevan, se borran a los 14 días y no se pueden abrir desde la app.</p>
      {estado && <p role="status" className="muted small">{estado}</p>}
    </div>
  )
}
