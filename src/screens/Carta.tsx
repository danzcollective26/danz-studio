import { useState } from 'react'
import type { Letter } from '../useWelcome'

/** Carta de bienvenida: un sobre con el sello de la flor que se abre al tocarlo. */
export function Carta({ letter, name, onClose }: { letter: Letter; name: string; onClose: () => void }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="carta-screen" role="dialog" aria-modal="true" aria-label="Carta de bienvenida">
      {!open ? (
        <button className="sobre" onClick={() => setOpen(true)} aria-label="Abrir la carta">
          <span className="sobre-para">Para {name}</span>
          <span className="sobre-sello" aria-hidden="true">
            <svg viewBox="-50 -50 100 100" width="64" height="64">
              {[0, 72, 144, 216, 288].map((angle) => (
                <ellipse key={angle} rx="11" ry="24" transform={`rotate(${angle}) translate(0 -20)`} fill="currentColor" />
              ))}
              <circle r="9" fill="var(--sello)" />
            </svg>
          </span>
          <span className="sobre-pista">Toca para abrir</span>
        </button>
      ) : (
        <article className="carta">
          {letter.photo_data?.startsWith('data:image/') && (
            <img className="carta-foto" src={letter.photo_data} alt="" />
          )}
          <h1>{letter.title}</h1>
          {letter.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          <p className="carta-firma">— {letter.signature}</p>
          <button className="button" onClick={onClose}>Entrar en DANZ Studio</button>
        </article>
      )}
    </div>
  )
}
