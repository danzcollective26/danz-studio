// Hacer una foto con la cámara o elegirla de la galería. La usan Material y la Mesa.
import { useState } from 'react'
import { IconoCamara } from '../brand/Iconos'

export function ElegirFoto({ foto, preparar, onFoto, onError }: {
  foto: string | null; preparar: (file: File) => Promise<string>; onFoto: (foto: string | null) => void; onError: (texto: string | null) => void
}) {
  const [preparando, setPreparando] = useState(false)
  async function elegir(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setPreparando(true)
    try { onFoto(await preparar(file)); onError(null) } catch { onError('Esa foto no se puede usar. Prueba con otra.') }
    setPreparando(false)
    // Para poder elegir otra vez la misma foto.
    input.value = ''
  }
  return (
    <div className="foto-elegir">
      <label className={foto ? 'foto-hueco con-foto' : 'foto-hueco'}>
        {foto ? <img src={foto} alt="Foto elegida" /> : <><IconoCamara className="foto-icono" /><span>{preparando ? 'Preparando…' : 'Hacer foto'}</span></>}
        <input type="file" accept="image/*" capture="environment" aria-label={foto ? 'Repetir la foto' : 'Hacer foto'} onChange={(e) => void elegir(e.target)} />
      </label>
      <div className="foto-otras">
        <label className="chip file-button">Galería<input type="file" accept="image/*" aria-label="Elegir de la galería" onChange={(e) => void elegir(e.target)} /></label>
        {foto && <button type="button" className="chip" onClick={() => onFoto(null)}>Quitar foto</button>}
      </div>
    </div>
  )
}
