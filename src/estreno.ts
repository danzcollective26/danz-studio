// Modo pruebas del estreno (D063): cuenta qué secciones se usan y guarda los fallos.
// Nunca envía el contenido de notas ni las conversaciones con el agente.
import { supabase } from './supabase'

const vistas = new Set<string>()

/** Cuenta una visita a una pantalla (una vez por pantalla y sesión de la app). */
export function contarPantalla(screen: string) {
  if (!supabase || vistas.has(screen) || !/^[a-z_]{1,24}$/.test(screen)) return
  vistas.add(screen)
  void supabase.rpc('studio_track', { p_screen: screen }).then(() => null, () => null)
}

let fallos = 0
let memberId: string | null = null
let pantalla = 'inicio'

export function estrenoMiembro(id: string | null) { memberId = id }
export function estrenoPantalla(screen: string) { pantalla = screen }

/** Guarda un fallo de la app (máximo 3 por sesión), sin datos personales. */
export function anotarFallo(mensaje: string) {
  if (!supabase || !memberId || fallos >= 3) return
  const texto = mensaje.replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!texto || /ResizeObserver|Script error/i.test(texto)) return
  fallos += 1
  void supabase.from('studio_feedback').insert({ member_id: memberId, kind: 'error', body: texto, screen: pantalla.slice(0, 40) }).then(() => null, () => null)
}

export function escucharFallos() {
  window.addEventListener('error', (e) => anotarFallo(e.message || String(e.error ?? '')))
  window.addEventListener('unhandledrejection', (e) => anotarFallo(`Promesa: ${String((e.reason as Error)?.message ?? e.reason ?? '')}`))
}
