// Iconos de trazo para las baldosas (estilo Bring!, con la estética DANZ).
type P = { className?: string }
const base = { viewBox: '0 0 48 48', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const IconoNota = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 6h18l8 8v28H12z" /><path d="M30 6v8h8" /><path d="M18 24h14M18 30h14M18 36h8" /></svg>
)
export const IconoPluma = ({ className }: P) => (
  <svg {...base} className={className}><path d="M34 6l8 8-22 22-10 2 2-10z" /><path d="M30 10l8 8" /><path d="M8 42h16" /></svg>
)
export const IconoMicro = ({ className }: P) => (
  <svg {...base} className={className}><rect x="18" y="6" width="12" height="22" rx="6" /><path d="M11 22a13 13 0 0026 0" /><path d="M24 35v7M17 42h14" /></svg>
)
export const IconoPizarra = ({ className }: P) => (
  <svg {...base} className={className}><rect x="6" y="8" width="36" height="26" rx="3" /><path d="M12 15h10M12 21h7M28 15h8M28 21h6M28 27h4" /><path d="M18 34l-4 8M30 34l4 8" /></svg>
)
export const IconoBandera = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 42V6" /><path d="M12 8h22l-5 7 5 7H12" /></svg>
)
export const IconoCaja = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 16l18-9 18 9-18 9z" /><path d="M6 16v17l18 9 18-9V16" /><path d="M24 25v17" /></svg>
)
export const IconoCamiseta = ({ className }: P) => (
  <svg {...base} className={className}><path d="M17 6l-11 6 4 9 5-2v23h18V19l5 2 4-9-11-6c-1 4-4 6-7 6s-6-2-7-6z" /></svg>
)
export const IconoGente = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="17" cy="16" r="6" /><circle cx="33" cy="18" r="5" /><path d="M5 40c1-8 6-12 12-12s11 4 12 12" /><path d="M30 28c6 0 11 3 13 11" /></svg>
)
export const IconoCara = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="17" /><path d="M17 20h.01M31 20h.01" strokeWidth="4" /><path d="M16 29c2 4 5 6 8 6s6-2 8-6" /></svg>
)
export const IconoFlecha = ({ className }: P) => (
  <svg {...base} className={className}><path d="M16 32L32 16" /><path d="M18 16h14v14" /><rect x="6" y="6" width="36" height="36" rx="8" /></svg>
)
export const IconoCheck = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 25l8 8 16-17" /></svg>
)
export const IconoBombilla = ({ className }: P) => (
  <svg {...base} className={className}><path d="M17 30c-4-3-6-7-6-11a13 13 0 0126 0c0 4-2 8-6 11v5H17z" /><path d="M18 40h12" /></svg>
)
export const IconoPausa = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="17" /><path d="M20 17v14M28 17v14" /></svg>
)
export const IconoDebate = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 10h24v16H16l-6 5v-5H6z" /><path d="M34 18h8v16h-4v5l-6-5H20v-4" /></svg>
)
