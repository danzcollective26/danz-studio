import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { crearLlaves } from '../../supabase/functions/copia/logic'
import { fechaHora, tam } from '../domain/copias'

type Estado = { has_key: boolean; key_set_at: string | null; connected: boolean; last_at: string | null; last_files: number | null; last_bytes: number | null }

/** La copia semanal que vive fuera de Supabase (D093): cómo va y la llave que la abre. */
export function CopiaFuera() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  const cargar = useCallback(async () => {
    const { data } = await supabase!.rpc('studio_offsite_status')
    setEstado(((data ?? []) as Estado[])[0] ?? null)
  }, [])
  useEffect(() => { if (supabase) void cargar() }, [cargar])

  async function crearLlave() {
    if (!supabase || creando) return
    if (estado?.has_key && !window.confirm('¿Crear otra llave? Las copias nuevas solo se abrirán con la nueva. Guarda también la anterior hasta dentro de 14 días.')) return
    setCreando(true)
    setAviso(null)
    try {
      const { publica, privada } = await crearLlaves()
      const hoy = new Date().toISOString().slice(0, 10)
      const blob = new Blob([JSON.stringify({ que: 'Llave privada de las copias de DANZ Studio. No la compartas.', creada: hoy, privada })], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `DANZ-Studio-llave-copias-${hoy}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
      // Solo se activa si el archivo está de verdad a salvo: sin él, las copias no se podrían abrir.
      if (!window.confirm('Se ha descargado el archivo «llave». Guárdalo en un sitio seguro que no sea este móvil. ¿Ya lo tienes?')) { setAviso('Llave descartada. Puedes crear otra cuando quieras.'); return }
      const { error } = await supabase.rpc('studio_offsite_set_key', { p_key: publica })
      if (error) throw error
      setAviso('Llave lista. La copia sale cada domingo.')
      await cargar()
    } catch { setAviso('No se ha podido crear la llave. Prueba otra vez.') } finally { setCreando(false) }
  }

  if (!estado) return null
  const vieja = estado.last_at && Date.now() - Date.parse(estado.last_at) > 9 * 86_400_000
  return (
    <div className="stack-sm">
      <h2>Fuera de Supabase</h2>
      <p className={vieja ? 'alert sin-margen' : 'muted small'}>
        {estado.last_at ? `${vieja ? 'Atención: hace más de una semana. ' : ''}Última: ${fechaHora(estado.last_at)} · ${estado.last_files} archivos · ${tam(estado.last_bytes ?? 0)}.`
          : !estado.has_key ? 'Falta tu llave para que empiece.' : estado.connected ? 'La primera sale el domingo.' : 'Llave lista. Falta conectar el sitio donde se guarda.'}
      </p>
      <button type="button" className={estado.has_key ? 'enlace-suave' : 'button'} disabled={creando} onClick={() => void crearLlave()}>{creando ? 'Creando…' : estado.has_key ? 'Cambiar llave' : 'Crear llave'}</button>
      <p className="muted small">Cada domingo, cifrada, con las fotos y audios de las notas «Para todos». Sin chats con el agente ni notas anónimas o «solo yo». Solo se abre con tu llave y se borra a los 14 días.</p>
      {aviso && <p role="status" className="muted small">{aviso}</p>}
    </div>
  )
}
