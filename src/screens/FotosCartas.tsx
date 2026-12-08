import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Row = { member_id: string; title: string; has_photo: boolean; seen_at: string | null; studio_members: { display_name: string } | null }

/** Reduce la foto en el propio móvil (máx. 900 px, JPEG) antes de subirla. */
async function resize(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.78)
}

/** Solo administradores: estado de las cartas y foto de cada una. */
export function FotosCartas() {
  const [rows, setRows] = useState<Row[]>([])
  const [status, setStatus] = useState<string | null>(null)

  async function load() {
    if (!supabase) return
    const { data } = await supabase
      .from('studio_welcome_letters')
      .select('member_id, title, photo_data, seen_at, studio_members(display_name)')
    setRows(((data ?? []) as unknown as (Row & { photo_data: string | null })[]).map((row) => ({ ...row, has_photo: Boolean(row.photo_data) })))
  }

  useEffect(() => {
    void load()
  }, [])

  async function upload(memberId: string, file: File | undefined) {
    if (!supabase || !file) return
    setStatus('Subiendo foto…')
    try {
      const data = await resize(file)
      const { error } = await supabase.rpc('studio_admin_set_letter_photo', { p_member: memberId, p_photo: data })
      setStatus(error ? 'No se ha podido guardar la foto.' : 'Foto guardada.')
      void load()
    } catch {
      setStatus('No se ha podido leer la foto.')
    }
  }

  return (
    <section className="card stack">
      <h2>Cartas de bienvenida</h2>
      <p className="muted small">Quién tiene carta, si la ha abierto y su foto. La foto se reduce en tu móvil antes de subirla.</p>
      <ul className="missions">
        {rows.map((row) => (
          <li key={row.member_id} className="letter-row">
            <div>
              <strong>{row.studio_members?.display_name ?? 'Miembro'}</strong>
              <span className="muted small"> · {row.seen_at ? 'abierta' : 'sin abrir'} · {row.has_photo ? 'con foto' : 'sin foto'}</span>
            </div>
            <label className="button ghost file-button small-button">
              {row.has_photo ? 'Cambiar foto' : 'Poner foto'}
              <input type="file" accept="image/*" onChange={(e) => { void upload(row.member_id, e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </li>
        ))}
      </ul>
      {status && <p role="status" className="muted">{status}</p>}
    </section>
  )
}
