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
export const IconoBobina = ({ className }: P) => (
  <svg {...base} className={className}><ellipse cx="24" cy="10" rx="14" ry="5" /><path d="M10 10v28c0 3 6 5 14 5s14-2 14-5V10" /><path d="M10 18c0 3 6 5 14 5s14-2 14-5M10 26c0 3 6 5 14 5s14-2 14-5" /><circle cx="24" cy="10" r="3" /></svg>
)
export const IconoAltavoz = ({ className }: P) => (
  <svg {...base} className={className}><rect x="10" y="5" width="28" height="38" rx="4" /><circle cx="24" cy="29" r="8" /><circle cx="24" cy="29" r="2" /><circle cx="24" cy="13" r="3" /></svg>
)
export const IconoCamara = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 16h8l4-6h12l4 6h8v24H6z" /><circle cx="24" cy="27" r="8" /></svg>
)
export const IconoVinilo = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="18" /><circle cx="24" cy="24" r="6" /><circle cx="24" cy="24" r="1.5" /><path d="M24 11a13 13 0 0113 13" /></svg>
)
export const IconoImpresora = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8 8h32v32H8z" /><path d="M8 16h32" /><path d="M22 16v8l2 3 2-3v-8" /><path d="M16 40l4-8h8l4 8" /></svg>
)
export const IconoLlave = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="15" cy="24" r="8" /><path d="M23 24h19M36 24v7M42 24v5" /></svg>
)
export const IconoEstrella = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 6l5.5 11.5L42 19l-9 8.8 2.2 12.4L24 34.4 12.8 40.2 15 27.8 6 19l12.5-1.5z" /></svg>
)
export const IconoMegafono = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8 20v8h6l18 10V10L14 20z" /><path d="M14 28l3 12h6l-3-11" /><path d="M38 18a8 8 0 010 12" /></svg>
)
export const IconoCalendario = ({ className }: P) => (
  <svg {...base} className={className}><rect x="6" y="10" width="36" height="32" rx="4" /><path d="M6 20h36M16 6v8M32 6v8" /><path d="M14 28h4M22 28h4M30 28h4M14 35h4M22 35h4" /></svg>
)
export const IconoTelefono = ({ className }: P) => (
  <svg {...base} className={className}><path d="M14 6l6 1 3 9-4 3c2 5 6 9 11 11l3-4 9 3 1 6c0 3-3 6-6 6C22 41 7 26 7 12c0-3 3-6 6-6z" /></svg>
)
export const IconoVideo = ({ className }: P) => (
  <svg {...base} className={className}><rect x="5" y="13" width="26" height="22" rx="4" /><path d="M31 21l12-7v20l-12-7z" /></svg>
)
export const IconoCorazon = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 40S7 30 7 18a9 9 0 0117-4 9 9 0 0117 4c0 12-17 22-17 22z" /></svg>
)
export const IconoBocadillo = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8 10h32v22H22l-9 8v-8H8z" /><path d="M16 19h16M16 25h10" /></svg>
)
export const IconoCasa = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 22L24 7l18 15" /><path d="M11 18v23h26V18" /><path d="M20 41V29h8v12" /></svg>
)
export const IconoEdificio = ({ className }: P) => (
  <svg {...base} className={className}><path d="M10 42V7h28v35" /><path d="M5 42h38" /><path d="M18 15h3M27 15h3M18 23h3M27 23h3" /><path d="M20 42V32h8v10" /></svg>
)
export const IconoMano = ({ className }: P) => (
  <svg {...base} className={className}><path d="M15 27V12a3 3 0 016 0v10M21 20V8a3 3 0 016 0v12M27 20V11a3 3 0 016 0v13M33 20a3 3 0 016 0v9c0 8-5 13-12 13-6 0-9-2-12-7l-6-9c-1-3 2-5 4-3l2 4" /></svg>
)
export const IconoVoto = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 24H6v18h36V24h-6" /><path d="M14 6h20v26H14z" /><path d="M19 18l4 4 7-8" /><path d="M10 32h28" /></svg>
)
export const IconoChincheta = ({ className }: P) => (
  <svg {...base} className={className}><path d="M16 6h16l-3 14 7 8H12l7-8z" /><path d="M24 28v14" /></svg>
)
export const IconoEnlace = ({ className }: P) => (
  <svg {...base} className={className}><path d="M20 28a8 8 0 010-11l6-6a8 8 0 0111 11l-3 3" /><path d="M28 20a8 8 0 010 11l-6 6a8 8 0 01-11-11l3-3" /></svg>
)
export const IconoLupa = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="21" cy="21" r="13" /><path d="M31 31l11 11" /></svg>
)
export const IconoCampana = ({ className }: P) => (
  <svg {...base} className={className}><path d="M10 34c3-3 4-6 4-14a10 10 0 0120 0c0 8 1 11 4 14z" /><path d="M20 40a4 4 0 008 0M24 6v4" /></svg>
)
export const IconoCruz = ({ className }: P) => (
  <svg {...base} className={className}><path d="M12 12l24 24M36 12L12 36" /></svg>
)
export const IconoDuda = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="18" /><path d="M18 19a6 6 0 1110 5c-3 2-4 3-4 6" /><path d="M24 35h.01" strokeWidth="4" /></svg>
)
export const IconoQuizas = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8 20c5-6 10-6 16 0s11 6 16 0M8 32c5-6 10-6 16 0s11 6 16 0" /></svg>
)
export const IconoCopiar = ({ className }: P) => (
  <svg {...base} className={className}><rect x="16" y="16" width="26" height="26" rx="4" /><path d="M32 16V10a4 4 0 00-4-4H10a4 4 0 00-4 4v18a4 4 0 004 4h6" /></svg>
)
export const IconoCompartir = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 30V6M15 14l9-8 9 8" /><path d="M14 22H8v20h32V22h-6" /></svg>
)
export const IconoReloj = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="18" /><path d="M24 13v11l8 5" /></svg>
)
export const IconoDiana = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="18" /><circle cx="24" cy="24" r="10" /><path d="M24 24h.01" strokeWidth="5" /></svg>
)
export const IconoCohete = ({ className }: P) => (
  <svg {...base} className={className}><path d="M17 31c0-12 5-20 22-24-1 17-10 23-22 24z" /><path d="M18 25l-9 1 6-9 8-1M23 30l-1 9 9-6 1-8" /><circle cx="29" cy="18" r="3" /><path d="M13 33l-6 8 9-4" /></svg>
)
export const IconoOjo = ({ className }: P) => (
  <svg {...base} className={className}><path d="M4 24c5-9 12-13 20-13s15 4 20 13c-5 9-12 13-20 13S9 33 4 24z" /><circle cx="24" cy="24" r="6" /></svg>
)
export const IconoSinVer = ({ className }: P) => (
  <svg {...base} className={className}><path d="M4 24c5-9 12-13 20-13s15 4 20 13c-5 9-12 13-20 13S9 33 4 24z" /><path d="M8 42L40 6" /></svg>
)
export const IconoSenal = ({ className }: P) => (
  <svg {...base} className={className}><path d="M5 18c11-10 27-10 38 0M12 26c7-6 17-6 24 0M18 33c4-3 8-3 12 0" /><path d="M24 40h.01" strokeWidth="5" /></svg>
)
export const IconoDinero = ({ className }: P) => (
  <svg {...base} className={className}><circle cx="24" cy="24" r="18" /><path d="M31 16c-8-5-14 0-14 8s6 13 14 8M13 21h13M13 27h11" /></svg>
)
export const IconoMovil = ({ className }: P) => (
  <svg {...base} className={className}><rect x="13" y="5" width="22" height="38" rx="4" /><path d="M21 37h6" /></svg>
)
export const IconoFoto = ({ className }: P) => (
  <svg {...base} className={className}><rect x="6" y="9" width="36" height="30" rx="4" /><circle cx="16" cy="19" r="3" /><path d="M7 35l11-10 8 7 6-5 9 8" /></svg>
)
export const IconoCascos = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8 30v-6a16 16 0 0132 0v6" /><rect x="6" y="28" width="8" height="13" rx="3" /><rect x="34" y="28" width="8" height="13" rx="3" /></svg>
)
export const IconoFiesta = ({ className }: P) => (
  <svg {...base} className={className}><path d="M6 42l9-24 15 15z" /><path d="M24 16c0-4 3-4 3-9M32 24c4 0 4-3 9-3M29 19l8-9" /><path d="M36 32h.01M17 8h.01M42 12h.01" strokeWidth="4" /></svg>
)
export const IconoAlerta = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 6l19 35H5z" /><path d="M24 19v10" /><path d="M24 35h.01" strokeWidth="4" /></svg>
)
export const IconoMas = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 9v30M9 24h30" /></svg>
)
export const IconoMenu = ({ className }: P) => (
  <svg {...base} className={className}><rect x="7" y="7" width="14" height="14" rx="3" /><rect x="27" y="7" width="14" height="14" rx="3" /><rect x="7" y="27" width="14" height="14" rx="3" /><rect x="27" y="27" width="14" height="14" rx="3" /></svg>
)
export const IconoBrillo = ({ className }: P) => (
  <svg {...base} className={className}><path d="M22 8c1 10 5 14 15 16-10 2-14 6-15 16-1-10-5-14-15-16 10-2 14-6 15-16z" /><path d="M38 6v8M34 10h8" /></svg>
)
export const IconoDescargar = ({ className }: P) => (
  <svg {...base} className={className}><path d="M24 6v24M15 22l9 8 9-8" /><path d="M8 32v10h32V32" /></svg>
)
export const IconoTareas = ({ className }: P) => (
  <svg {...base} className={className}><path d="M7 13l4 4 7-8M7 32l4 4 7-8" /><path d="M25 13h16M25 32h16" /></svg>
)
