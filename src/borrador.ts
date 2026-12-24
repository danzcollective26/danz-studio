// Borradores (D083): lo que estás escribiendo se guarda solo en este móvil hasta que lo envías.
import { useCallback, useState } from 'react'

const PREFIJO = 'danz-borrador-'

export function leerBorrador(clave: string): string {
  try { return localStorage.getItem(PREFIJO + clave) ?? '' } catch { return '' }
}
export function guardarBorrador(clave: string, texto: string) {
  try {
    if (texto.trim()) localStorage.setItem(PREFIJO + clave, texto)
    else localStorage.removeItem(PREFIJO + clave)
  } catch { /* modo privado o sin espacio: se queda solo en pantalla */ }
}
/** Al cerrar sesión no queda nada escrito en el móvil. */
export function borrarBorradores() {
  try {
    for (const clave of Object.keys(localStorage)) if (clave.startsWith(PREFIJO)) localStorage.removeItem(clave)
  } catch { /* nada que borrar */ }
}

/** Como useState, pero el texto sobrevive a cambiar de pestaña o cerrar la app. */
export function useBorrador(clave: string) {
  const [texto, setTexto] = useState(() => leerBorrador(clave))
  const cambiar = useCallback((valor: string | ((previo: string) => string)) => {
    setTexto((previo) => {
      const nuevo = typeof valor === 'function' ? valor(previo) : valor
      guardarBorrador(clave, nuevo)
      return nuevo
    })
  }, [clave])
  return [texto, cambiar] as const
}
