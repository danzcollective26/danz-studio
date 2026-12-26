import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

type ConFoto = { id: string; has_photo: boolean; updated_at: string }
const vistas = new Map<string, string>()

/** Fotos aparte de la lista y por tandas: así la pantalla sale antes y cada foto se baja una vez. */
export function useFotos<T extends ConFoto>(tabla: 'studio_items' | 'studio_board_items', items: T[]) {
  const [, setVersion] = useState(0)
  const pedidas = useRef(new Set<string>())
  const clave = useCallback((i: ConFoto) => `${tabla} ${i.id} ${i.updated_at}`, [tabla])
  useEffect(() => {
    const db = supabase
    const faltan = items.filter((i) => i.has_photo && !vistas.has(clave(i)) && !pedidas.current.has(clave(i)))
    if (!db || !faltan.length) return
    faltan.forEach((i) => pedidas.current.add(clave(i)))
    void (async () => {
      for (let n = 0; n < faltan.length; n += 12) {
        const tanda = faltan.slice(n, n + 12)
        const { data, error } = await db.from(tabla).select('id, photo_data').in('id', tanda.map((i) => i.id))
        // Si falla, se ve el icono y se vuelve a pedir al recargar.
        if (error) { faltan.slice(n).forEach((i) => pedidas.current.delete(clave(i))); return }
        for (const f of (data ?? []) as { id: string; photo_data: string | null }[]) {
          const item = tanda.find((i) => i.id === f.id)
          if (item && f.photo_data) vistas.set(clave(item), f.photo_data)
        }
        setVersion((v) => v + 1)
      }
    })()
  }, [items, tabla, clave])
  return useCallback((i: ConFoto) => (i.has_photo ? vistas.get(clave(i)) : undefined), [clave])
}
