import DanzFlower from './DanzFlower'

// Portadas generadas al estilo de un disco: cada idea o misión tiene la suya, siempre la misma para el mismo texto.
const PALETAS = [
  { fondo: 'linear-gradient(145deg, #e4ff8a 0%, #b9e04a 55%, #6f8f2a 100%)', flor: '#101011', tinta: '#101011' },
  { fondo: 'linear-gradient(160deg, #f3f0e8 0%, #d8d1bf 60%, #a59d88 100%)', flor: '#101011', tinta: '#101011' },
  { fondo: 'linear-gradient(150deg, #2c3a12 0%, #151a0a 60%, #101011 100%)', flor: '#d9ff6b', tinta: '#d9ff6b' },
  { fondo: 'linear-gradient(135deg, #26262a 0%, #101011 70%)', flor: '#f3f0e8', tinta: '#f3f0e8' },
  { fondo: 'radial-gradient(120% 90% at 20% 10%, #d9ff6b 0%, #4d6619 45%, #101011 100%)', flor: '#f3f0e8', tinta: '#f3f0e8' },
  { fondo: 'radial-gradient(110% 90% at 85% 15%, #f3f0e8 0%, #8f8a7c 40%, #19191a 100%)', flor: '#d9ff6b', tinta: '#f3f0e8' },
]

export function hashTexto(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i += 1) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  return h >>> 0
}

export function Portada({ semilla, etiqueta, className = '' }: { semilla: string; etiqueta?: string; className?: string }) {
  const h = hashTexto(semilla)
  const p = PALETAS[h % PALETAS.length]
  const x = 30 + (h >>> 3) % 40
  const y = 28 + (h >>> 7) % 40
  const escala = 0.9 + ((h >>> 11) % 8) / 10
  const giro = (h >>> 15) % 60
  return (
    <span className={`portada ${className}`} style={{ background: p.fondo, color: p.tinta }} aria-hidden="true">
      <span className="portada-flor" style={{ left: `${x}%`, top: `${y}%`, color: p.flor, transform: `translate(-50%, -50%) scale(${escala}) rotate(${giro}deg)` }}>
        <DanzFlower />
      </span>
      {etiqueta && <span className="portada-etiqueta">{etiqueta}</span>}
    </span>
  )
}

/** Anillo de progreso, como el marcador de CRED. */
export function Anillo({ valor, total, className = '' }: { valor: number; total: number; className?: string }) {
  const r = 26
  const c = 2 * Math.PI * r
  const parte = total > 0 ? Math.min(1, valor / total) : 0
  return (
    <span className={`anillo ${className}`} role="img" aria-label={`${valor} de ${total}`}>
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={r} className="anillo-fondo" />
        <circle cx="32" cy="32" r={r} className="anillo-valor" strokeDasharray={`${c * parte} ${c}`} />
      </svg>
      <span className="anillo-num">{valor}<small>/{total}</small></span>
    </span>
  )
}
