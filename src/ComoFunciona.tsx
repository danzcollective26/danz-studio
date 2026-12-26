import type { ReactNode } from 'react'

/** La explicación larga, plegada: arriba queda una sola línea y quien quiera más, lo abre (D091). */
export function ComoFunciona({ children }: { children: ReactNode }) {
  return <details className="como"><summary>Cómo funciona</summary><div className="muted small">{children}</div></details>
}
