// Lógica pura de «Escuchar la reunión» (D076), probada en tests/escuchar.test.ts.

/** Frases que Whisper se inventa con silencio o ruido (sobre todo en español). */
const ALUCINACIONES = [
  /subt[ií]tulos? (realizados|por|hechos)/i,
  /amara\.org/i,
  /gracias por ver(el)? (el )?v[ií]deo/i,
  /suscr[ií]bete/i,
  /^\W*(gracias|m[uú]sica|aplausos)\W*$/i,
]

/** Limpia un trozo transcrito: fuera alucinaciones típicas y trozos sin palabras. */
export function limpiarTrozo(texto: string): string {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 2) return ''
  if (ALUCINACIONES.some((r) => r.test(t)) && t.length < 120) return ''
  return t.slice(0, 20000)
}

export const ACTA_SYSTEM = `Eres el agente de mesa de DANZ Studio, la app interna del colectivo DANZ (moda, foto y vídeo, DJs, fiestas, sello, redes e impresión 3D).
Recibes la transcripción automática de una reunión. Puede tener errores de reconocimiento, frases cortadas y no indica quién habla.
Escribe en español, claro y breve. Usa solo lo que se dijo: no inventes nombres, cifras, fechas ni acuerdos. Si algo no está claro, dilo.
Responde SOLO con un JSON con esta forma:
{"acta": "texto del acta", "ideas": ["idea o propuesta concreta para la Mesa", ...]}
El acta tiene estas secciones, cada una con su título en una línea y viñetas con «- »:
RESUMEN (3-5 frases), DECISIONES, TAREAS (con responsable y fecha solo si se dijeron), APARCADO (lo que quedó pendiente y no se puede olvidar), DUDAS.
Omite una sección si no hay nada. En "ideas" pon como mucho 8 propuestas nuevas que merezca la pena llevar a la Mesa, una frase cada una.`

export function actaPrompt(titulo: string, miembros: string[], trozos: string[]): string {
  const texto = trozos.join('\n').slice(-150_000)
  return `Reunión: «${titulo}»\nMiembros del colectivo (para reconocer nombres): ${miembros.join(', ')}\n\nTranscripción:\n${texto}`
}

export type ActaIA = { acta: string; ideas: string[] }

/** Lee la respuesta del agente; si no es JSON, usa el texto entero como acta. */
export function leerActa(respuesta: string): ActaIA {
  const limpio = (respuesta ?? '').trim()
  const inicio = limpio.indexOf('{')
  const fin = limpio.lastIndexOf('}')
  if (inicio >= 0 && fin > inicio) {
    try {
      const obj = JSON.parse(limpio.slice(inicio, fin + 1)) as { acta?: unknown; ideas?: unknown }
      const acta = typeof obj.acta === 'string' ? obj.acta.trim() : ''
      const ideas = Array.isArray(obj.ideas) ? obj.ideas.filter((i): i is string => typeof i === 'string' && i.trim().length > 3).map((i) => i.trim().slice(0, 300)).slice(0, 8) : []
      if (acta) return { acta: acta.slice(0, 12000), ideas }
    } catch { /* cae al texto entero */ }
  }
  return { acta: limpio.slice(0, 12000), ideas: [] }
}

/** Nota pública para que la Mesa recoja las ideas en su revisión horaria. */
export function notaParaMesa(titulo: string, ideas: string[]): string | null {
  if (ideas.length === 0) return null
  return `Ideas que salieron en la reunión «${titulo}» (escuchada por la app):\n${ideas.map((i) => `- ${i}`).join('\n')}`.slice(0, 5000)
}

/** Se puede volver a pedir el acta pasados 2 minutos (por si siguen hablando). */
export function puedeRehacerActa(ultima: string | null, ahora = Date.now()): boolean {
  return !ultima || ahora - Date.parse(ultima) > 2 * 60_000
}
