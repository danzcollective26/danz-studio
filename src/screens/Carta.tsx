import { useState, type CSSProperties } from 'react'
import DanzFlower from '../brand/DanzFlower'
import type { Letter } from '../useWelcome'
import { envelopeName, inkJitter, isPostscript, splitSignature } from './cartaTexto'

/** Texto «a pluma»: cada palabra con un leve giro, altura y carga de tinta propias. */
function Mano({ text, seed = 0 }: { text: string; seed?: number }) {
  return (
    <>
      {text.split(/(\s+)/).map((part, i) => {
        if (/^\s+$/.test(part)) return <span key={i} className="hueco"> </span>
        const j = inkJitter(part, i + seed)
        return (
          <span key={i} className="trazo" style={{ '--r': `${j.r}deg`, '--y': `${j.y}px`, '--o': j.o } as CSSProperties}>
            {part}
          </span>
        )
      })}
    </>
  )
}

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
  const [stage, setStage] = useState<'cerrada' | 'abriendo' | 'saliendo' | 'abierta'>('cerrada')
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function open() {
    if (stage !== 'cerrada') return
    if (reduced) return setStage('abierta')
    // 1) se rompe el lacre y se abre la solapa, 2) la hoja sube y el sobre se retira,
    // 3) la carta se despliega a pantalla completa.
    setStage('abriendo')
    window.setTimeout(() => setStage('saliendo'), 1150)
    window.setTimeout(() => setStage('abierta'), 1750)
  }

  const [firma, firmaLinea] = splitSignature(letter.signature)
  const parrafos = letter.body.split(/\n{2,}/)
  const cuerpo = parrafos.filter((p) => !isPostscript(p))
  const posdata = parrafos.filter(isPostscript)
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
          <img className="membrete-logo" src="/brand/danz-collective-wordmark.png" alt="DANZ Collective" />
        </header>
        <p className="carta-fecha mano"><Mano text={today()} /></p>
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

        <h1 className="carta-saludo mano"><Mano text={letter.title} seed={7} /></h1>
        <div className="carta-cuerpo mano">
          {cuerpo.map((paragraph, index) => <p key={index}><Mano text={paragraph} seed={index * 97} /></p>)}
        </div>

        <Ornamento />
        <footer className="carta-despedida">
          <p className="mano"><Mano text="Con todo el cariño," seed={501} /></p>
          <p className="carta-firma mano"><Mano text={firma} seed={777} /></p>
          {firmaLinea && <p className="carta-firma-linea mano"><Mano text={firmaLinea} seed={901} /></p>}
        </footer>
        {posdata.map((paragraph, index) => <p key={index} className="carta-pd mano"><Mano text={paragraph} seed={1201 + index} /></p>)}
      </article>
      <button className="carta-entrar" onClick={onClose}>Entrar en DANZ Studio</button>
    </div>
  )
}
