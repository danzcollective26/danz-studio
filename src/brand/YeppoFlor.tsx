// Yeppo para DANZ Studio: la flor real de DANZ (seis pétalos en anillo y corazón macizo) convertida en personaje.
// Geometría limpia, colores de la marca y animación solo con CSS.
export type Gesto = 'feliz' | 'guino' | 'curioso' | 'calma' | 'sorpresa'

const PETALOS: [number, number][] = [[100, 58], [136.4, 79], [136.4, 121], [100, 142], [63.6, 121], [63.6, 79]]

export function YeppoFlor({ gesto = 'feliz', hablando = false, className = '' }: { gesto?: Gesto; hablando?: boolean; className?: string }) {
  const ojoIzq = gesto === 'guino'
    ? <path d="M80 99q6 5 12 0" className="yf-trazo" />
    : gesto === 'calma'
      ? <path d="M80 100q6 -5 12 0" className="yf-trazo" />
      : <rect x="82" y={gesto === 'sorpresa' ? 90 : 92} width="8" height={gesto === 'sorpresa' ? 14 : 12} rx="4" className="yf-ojo" />
  const ojoDer = gesto === 'calma'
    ? <path d="M108 100q6 -5 12 0" className="yf-trazo" />
    : <rect x="110" y={gesto === 'sorpresa' ? 90 : 92} width="8" height={gesto === 'sorpresa' ? 14 : 12} rx="4" className="yf-ojo" />
  const boca = gesto === 'sorpresa'
    ? <ellipse cx="100" cy="114" rx="4.5" ry="5.5" className="yf-boca-llena" />
    : gesto === 'curioso'
      ? <path d="M92 113q8 4 16 -2" className="yf-trazo" />
      : <path d="M90 110q10 10 20 0" className="yf-trazo" />
  return (
    <svg className={`yeppo-flor gesto-${gesto}${hablando ? ' hablando' : ''} ${className}`} viewBox="0 0 200 220" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="yf-halo" cx="50%" cy="46%" r="50%">
          <stop offset="0" stopColor="#d9ff6b" stopOpacity=".45" />
          <stop offset="1" stopColor="#d9ff6b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="yf-petalo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#efffb8" />
          <stop offset=".55" stopColor="#d9ff6b" />
          <stop offset="1" stopColor="#9fc23a" />
        </linearGradient>
        <radialGradient id="yf-corazon" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".5" stopColor="#f3f0e8" />
          <stop offset="1" stopColor="#cfc8b4" />
        </radialGradient>
      </defs>
      <ellipse className="yf-sombra" cx="100" cy="206" rx="42" ry="7" />
      <g className="yf-cuerpo">
        <circle cx="100" cy="100" r="96" fill="url(#yf-halo)" className="yf-halo" />
        <g className="yf-petalos">
          {PETALOS.map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="24" className="yf-petalo" style={{ animationDelay: `${i * 0.12}s` }} />
          ))}
        </g>
        <circle cx="100" cy="100" r="30" className="yf-corazon" fill="url(#yf-corazon)" />
        <g className="yf-cara">
          <g className="yf-ojos">{ojoIzq}{ojoDer}</g>
          <circle cx="76" cy="108" r="4.5" className="yf-moflete" />
          <circle cx="124" cy="108" r="4.5" className="yf-moflete" />
          <g className="yf-boca">{boca}</g>
        </g>
        <path className="yf-brillo" d="M84 80q8 -6 18 -5" />
      </g>
    </svg>
  )
}
