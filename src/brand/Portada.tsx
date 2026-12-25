import type { Tono } from '../domain/areas'
import DanzFlower from './DanzFlower'

// Portadas generadas al estilo de un disco: siempre la misma para el mismo texto.
// El color sale del grupo (el área o el artista) y el dibujo, de la semilla (D085).
export const TONOS: readonly Tono[] = ['fiesta', 'redes', 'ropa', 'musica', '3d', 'dinero', 'idea']
const VARIANTES = [
  { fondo: 'var(--tono)', flor: 'var(--bg)' },
  { fondo: 'color-mix(in srgb, var(--tono) 22%, var(--bg))', flor: 'var(--tono)' },
  { fondo: 'linear-gradient(150deg, var(--tono) 0 50%, var(--bg) 50%)', flor: 'var(--fg)' },
]

export function hashTexto(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i += 1) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  return h >>> 0
}

export function Portada({ semilla, grupo = semilla, tono, etiqueta, className = '' }: {
  semilla: string; grupo?: string; tono?: Tono; etiqueta?: string; className?: string
}) {
  const h = hashTexto(semilla)
  const v = VARIANTES[(h >>> 5) % VARIANTES.length]
  const color = tono ?? TONOS[hashTexto(grupo) % TONOS.length]
  const x = 30 + (h >>> 3) % 40
  const y = 28 + (h >>> 7) % 40
  const escala = 0.9 + ((h >>> 11) % 8) / 10
  const giro = (h >>> 15) % 60
  return (
    <span className={`portada tono-${color} ${className}`} style={{ background: v.fondo }} aria-hidden="true">
      <span className="portada-flor" style={{ left: `${x}%`, top: `${y}%`, color: v.flor, transform: `translate(-50%, -50%) scale(${escala}) rotate(${giro}deg)` }}>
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
