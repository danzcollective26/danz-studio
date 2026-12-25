// Áreas del colectivo: cada una con su color y su icono, los mismos en la Mesa, el Sello y las portadas.
import type { NombreIcono } from '../brand/Ic'

export type Tono = 'fiesta' | 'redes' | 'ropa' | 'musica' | '3d' | 'dinero' | 'idea'
export type Area = { tono: Tono; icono: NombreIcono }

const AREAS: [RegExp, Area][] = [
  [/fiest|danzers|evento|bolo/i, { tono: 'fiesta', icono: 'fiesta' }],
  [/red|insta|tiktok|conten|reel|foto|v[ií]deo/i, { tono: 'redes', icono: 'movil' }],
  [/ropa|merch|camis|moda/i, { tono: 'ropa', icono: 'camiseta' }],
  [/dj|music|músic|sello|disco|track|estudio/i, { tono: 'musica', icono: 'cascos' }],
  [/3d|impres/i, { tono: '3d', icono: 'impresora' }],
  [/dinero|econom|cuota|pago/i, { tono: 'dinero', icono: 'dinero' }],
]

export function areaDe(area: string | null | undefined): Area {
  for (const [re, valor] of AREAS) if (area && re.test(area)) return valor
  return { tono: 'idea', icono: 'bombilla' }
}
