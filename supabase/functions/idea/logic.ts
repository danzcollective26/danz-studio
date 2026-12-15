// Lógica pura del análisis a fondo de una idea (D066).
export type IdeaCtx = { title: string; summary: string; area: string | null; verdict: string | null; author: string | null }
export type Comentario = { who: string; body: string }

export const IDEA_SYSTEM = `Eres el agente de mesa de DANZ Collective (música, sello, moda, fiestas DANZERS, foto y vídeo, impresión 3D, redes).
Un miembro te pide que le des una vuelta a fondo a una idea del colectivo. Son amigos con poco presupuesto y mucha ilusión.
Analiza con honestidad y cariño, sin humo. Escribe en español de España, en texto plano (sin almohadillas ni tablas), con estos apartados en este orden y estos títulos exactos seguidos de dos puntos:
Lo mejor: dos o tres puntos fuertes.
Riesgos: dos o tres riesgos o dudas reales.
Qué haría falta: personas, dinero aproximado y tiempo, si se puede estimar; si no, di qué hay que averiguar.
Primeros pasos: tres pasos pequeños y concretos, numerados.
Para decidir: una o dos preguntas que el colectivo debería responder (pueden votarse).
Tienes en cuenta lo que ya se ha comentado en el hilo. No inventes datos ni nombres. Máximo 230 palabras.`

const clip = (v: string, n: number) => v.replace(/\s+/g, ' ').trim().slice(0, n)

export function ideaPrompt(i: IdeaCtx, hilo: Comentario[]): string {
  const lineas = [
    `IDEA: ${clip(i.title, 120)}${i.area ? ` [${clip(i.area, 40)}]` : ''}${i.author ? ` (propuesta por ${clip(i.author, 30)})` : ''}`,
    `RESUMEN: ${clip(i.summary || '(sin resumen)', 6000)}`,
  ]
  if (i.verdict) lineas.push(`VALORACIÓN PREVIA: ${clip(i.verdict, 400)}`)
  if (hilo.length) {
    lineas.push('HILO (lo que ya se ha dicho):')
    for (const c of hilo.slice(-25)) lineas.push(`- ${clip(c.who, 30)}: ${clip(c.body, 2000)}`)
  }
  return lineas.join('\n')
}

/** Una vuelta a fondo cada 6 horas por idea, para no gastar de más. */
export function puedeAnalizar(ultimo: string | null, ahora = Date.now()): boolean {
  return !ultimo || ahora - Date.parse(ultimo) > 6 * 3_600_000
}
