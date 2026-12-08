import { useState } from 'react'
import { kindOf } from '../domain/share'
import { supabase } from '../supabase'

const LABEL = { audio: '▶ Escuchar audio', imagen: 'Ver foto', video: 'Ver vídeo', archivo: 'Abrir archivo' }

/** Adjuntos de una nota: se piden con un enlace temporal solo al tocarlos. */
export function Adjuntos({ paths }: { paths: string[] }) {
  return (
    <ul className="attachments">
      {paths.map((path) => <Adjunto key={path} path={path} />)}
    </ul>
  )
}

function Adjunto({ path }: { path: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const kind = kindOf(path)

  async function open() {
    if (!supabase) return
    const { data, error: signError } = await supabase.storage.from('studio-adjuntos').createSignedUrl(path, 3600)
    if (signError || !data) setError(true)
    else setSrc(data.signedUrl)
  }

  if (error) return <li className="muted small">No se ha podido abrir el adjunto.</li>
  if (!src) return <li><button className="chip" onClick={() => void open()}>{LABEL[kind]}</button></li>
  return (
    <li>
      {kind === 'audio' && <audio controls autoPlay src={src} />}
      {kind === 'imagen' && <img src={src} alt="Foto adjunta" loading="lazy" />}
      {kind === 'video' && <video controls src={src} />}
      {kind === 'archivo' && <a href={src} target="_blank" rel="noopener noreferrer">Abrir</a>}
    </li>
  )
}
