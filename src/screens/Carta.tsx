import { useState } from 'react'
import DanzFlower from '../brand/DanzFlower'
import type { Letter } from '../useWelcome'

function Marca() {
  return (
    <div className="carta-marca">
      <DanzFlower />
      <img src="/brand/danz-collective-wordmark.png" alt="DANZ Collective" width="142" height="20" />
    </div>
  )
}

/** Carta de bienvenida con la identidad de DANZ Collective: sobre sellado con la flor y carta. */
export function Carta({ letter, name, onClose }: { letter: Letter; name: string; onClose: () => void }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="carta-screen" role="dialog" aria-modal="true" aria-label="Carta de bienvenida">
      <Marca />
      {!open ? (
        <div className="sobre-zona">
          <button className="sobre" onClick={() => setOpen(true)} aria-label={`Abrir la carta para ${name}`}>
            <svg className="sobre-solapa" viewBox="0 0 140 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 0 L70 54 L140 0" />
              <path d="M0 100 L56 44 M140 100 L84 44" />
            </svg>
            <span className="sobre-pista">Toca para abrir</span>
            <span className="sobre-sello" aria-hidden="true"><DanzFlower /></span>
            <span className="sobre-para">Para {name}</span>
          </button>
        </div>
      ) : (
        <article className="carta">
          {letter.photo_data?.startsWith('data:image/') && (
            <img className="carta-foto" src={letter.photo_data} alt="" />
          )}
          <p className="eyebrow">Una carta para ti</p>
          <h1>{letter.title}</h1>
          {letter.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          <p className="carta-firma">{letter.signature}</p>
          <button className="button" onClick={onClose}>Entrar en DANZ Studio</button>
        </article>
      )}
    </div>
  )
}
