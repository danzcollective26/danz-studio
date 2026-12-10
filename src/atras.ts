// Flecha atrás del móvil (D068): cada pestaña y cada capa abierta (detalle de una idea,
// una reunión, un formulario…) deja una entrada en el historial. Atrás cierra la capa o
// vuelve a la pestaña anterior; en Inicio pregunta antes de salir de la app.
import { useEffect, useRef } from 'react'

type Capa = { id: number; cerrar: () => void }
const capas: Capa[] = []
let siguiente = 1
let ignorar = 0

/** El App llama a esto en cada «popstate». Devuelve true si lo ha gestionado una capa. */
export function atrasCapa(): boolean {
  if (ignorar > 0) { ignorar -= 1; return true }
  const capa = capas.pop()
  if (!capa) return false
  capa.cerrar()
  return true
}

/** Al cambiar de pestaña, las capas abiertas se olvidan (sus entradas se saltan al volver atrás). */
export function soltarCapas() {
  capas.length = 0
}

/** Mientras `abierta` sea true, atrás llama a `cerrar` en vez de cambiar de pestaña o salir. */
export function useCapa(abierta: boolean, cerrar: () => void) {
  const cerrarRef = useRef(cerrar)
  cerrarRef.current = cerrar
  useEffect(() => {
    if (!abierta || typeof window === 'undefined') return
    const id = siguiente++
    capas.push({ id, cerrar: () => cerrarRef.current() })
    window.history.pushState({ danz: 'capa', id }, '')
    return () => {
      // Si se cerró con un botón de la pantalla (no con atrás), se quita su entrada del historial.
      const i = capas.findIndex((c) => c.id === id)
      if (i >= 0) {
        capas.splice(i, 1)
        ignorar += 1
        window.history.back()
      }
    }
  }, [abierta])
}
