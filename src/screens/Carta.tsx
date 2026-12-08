import { useState } from 'react'
import DanzFlower from '../brand/DanzFlower'
import type { Letter } from '../useWelcome'
import { envelopeName, splitSignature } from './cartaTexto'

function Ornamento() {
  return (
    <div className="ornamento" aria-hidden="true">
      <span /><DanzFlower /><span />
    </div>
  )
}

const today = () => new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

/** Carta de bienvenida: sobre de papel con lacre de la flor DANZ que se abre en una carta. */
export function Carta({ letter, name, onClose }: { letter: Letter; name: string; onClose: () => void }) {
  const [stage, setStage] = useState<'cerrada' | 'abriendo' | 'abierta'>('cerrada')
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function open() {
    if (stage !== 'cerrada') return
    if (reduced) return setStage('abierta')
    setStage('abriendo')
    window.setTimeout(() => setStage('abierta'), 1100)
  }

  const [firma, firmaLinea] = splitSignature(letter.signature)
  const destinatario = envelopeName(letter.title, name)

  if (stage !== 'abierta') {
    return (
      <div className="carta-escena" role="dialog" aria-modal="true" aria-label="Carta de bienvenida">
        <button className={`sobre ${stage}`} onClick={open} aria-label={`Abrir la carta para ${destinatario}`}>
          <span className="sobre-papel" />
          <span className="sobre-hoja" aria-hidden="true" />
          <span className="sobre-pliegue izq" aria-hidden="true" />
          <span className="sobre-pliegue der" aria-hidden="true" />
          <span className="sobre-pliegue abajo" aria-hidden="true" />
          <span className="sobre-solapa" aria-hidden="true" />
          <span className="lacre" aria-hidden="true"><DanzFlower /></span>
          <span className="sobre-nombre">{destinatario}</span>
        </button>
        <p className="sobre-pista">{stage === 'cerrada' ? 'Rompe el lacre para abrirla' : ' '}</p>
      </div>
    )
  }

  return (
    <div className="carta-escena abierta" role="dialog" aria-modal="true" aria-label="Carta de bienvenida">
      <article className="carta-papel">
        <header className="membrete">
          <DanzFlower />
          <span>DANZ Collective</span>
        </header>
        <p className="carta-fecha">{today()}</p>
        <Ornamento />

        {letter.photo_data?.startsWith('data:image/') && (
          <figure className="carta-foto">
            <img src={letter.photo_data} alt="" />
            <span className="esquina a" aria-hidden="true" />
            <span className="esquina b" aria-hidden="true" />
            <span className="esquina c" aria-hidden="true" />
            <span className="esquina d" aria-hidden="true" />
          </figure>
        )}

        <h1 className="carta-saludo">{letter.title}</h1>
        <div className="carta-cuerpo">
          {letter.body.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        </div>

        <Ornamento />
        <footer className="carta-despedida">
          <p>Con todo el cariño,</p>
          <p className="carta-firma">{firma}</p>
          {firmaLinea && <p className="carta-firma-linea">{firmaLinea}</p>}
        </footer>
      </article>
      <button className="carta-entrar" onClick={onClose}>Entrar en DANZ Studio</button>
    </div>
  )
}
