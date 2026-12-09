// Reglas de Material y préstamos que se muestran en la app (D056).
// Las reglas que cuentan de verdad viven en el servidor; estas las reflejan para explicarlas.

export const CATEGORIAS = [
  { id: 'ropa', label: 'Ropa' },
  { id: '3d', label: 'Piezas 3D' },
  { id: 'filamento', label: 'Filamento' },
  { id: 'sonido', label: 'Sonido' },
  { id: 'video', label: 'Foto y vídeo' },
  { id: 'dj', label: 'DJ' },
  { id: 'estudio', label: 'Estudio' },
  { id: 'otro', label: 'Otros' },
] as const
export type Categoria = (typeof CATEGORIAS)[number]['id']

export const categoriaLabel = (id: string) => CATEGORIAS.find((c) => c.id === id)?.label ?? 'Otros'

/** Puntos de una devolución según los días de retraso (igual que studio_return_points). */
export function puntosDevolucion(diasTarde: number): number {
  if (diasTarde <= 0) return 2
  if (diasTarde <= 2) return -1
  if (diasTarde <= 7) return -2
  return -3
}

export const PUNTOS_INICIALES = 10

export const NIVELES = [
  { desde: 50, nombre: 'Jardín', texto: 'Confianza total. Eres de los que cuidan las cosas de todos.' },
  { desde: 25, nombre: 'Flor', texto: 'Muy fiable. Las cosas vuelven contigo.' },
  { desde: 10, nombre: 'Brote', texto: 'Vas bien. Cada devolución a tiempo te hace crecer.' },
  { desde: Number.NEGATIVE_INFINITY, nombre: 'Semilla', texto: 'Toca recuperar confianza: devuelve a tiempo y vuelves a brotar.' },
] as const

export function nivel(puntos: number) {
  const actual = NIVELES.find((n) => puntos >= n.desde) ?? NIVELES[NIVELES.length - 1]
  const indice = NIVELES.indexOf(actual)
  const siguiente = indice > 0 ? NIVELES[indice - 1] : null
  return { ...actual, siguiente: siguiente ? { nombre: siguiente.nombre, faltan: siguiente.desde - puntos } : null }
}

/** Fecha de hoy en Madrid como «AAAA-MM-DD». */
export function hoyMadrid(ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000)
}

/** Cómo se ve el plazo de un préstamo: «Vence hoy», «Quedan 3 días», «2 días tarde». */
export function plazo(dueOn: string, hoy = hoyMadrid()): { texto: string; estado: 'ok' | 'pronto' | 'tarde' } {
  const dias = diasEntre(hoy, dueOn)
  if (dias < 0) return { texto: `${-dias} ${dias === -1 ? 'día' : 'días'} tarde`, estado: 'tarde' }
  if (dias === 0) return { texto: 'Vence hoy', estado: 'pronto' }
  if (dias === 1) return { texto: 'Vence mañana', estado: 'pronto' }
  return { texto: `Quedan ${dias} días`, estado: 'ok' }
}

export const PLAZOS_RAPIDOS = [
  { dias: 1, label: 'Mañana' },
  { dias: 3, label: '3 días' },
  { dias: 7, label: '1 semana' },
  { dias: 14, label: '2 semanas' },
] as const

export function fechaCorta(fecha: string): string {
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`))
}

export function cantidad(valor: number | string | null, unidad: string | null): string {
  if (valor === null) return ''
  const n = Number(valor)
  const texto = Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')
  return unidad ? `${texto} ${unidad}` : texto
}

const ERRORES: Record<string, string> = {
  reason_required: 'Cuenta para qué lo necesitas (al menos unas palabras).',
  bad_due: 'Elige una fecha entre hoy y dentro de 60 días.',
  not_available: 'Alguien se lo acaba de llevar. Mira quién lo tiene.',
  consumable: 'Esto se gasta, no se presta: usa «Gastar».',
  not_open: 'Ese préstamo ya estaba devuelto.',
  already_late: 'Ya ha vencido: devuélvelo o habla con quien lo necesite.',
  too_many: 'Ya has pedido más días dos veces. Toca devolverlo.',
  not_enough: 'No queda tanto. Revisa la cantidad.',
  bad_amount: 'Pon una cantidad válida.',
  forbidden: 'No tienes permiso para hacer esto.',
  self: 'No puedes darte puntos a ti mismo.',
}

export function errorMaterial(mensaje: string | undefined): string {
  const clave = Object.keys(ERRORES).find((k) => mensaje?.includes(k))
  return clave ? ERRORES[clave] : 'No se ha podido guardar. Inténtalo de nuevo.'
}
