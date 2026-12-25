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
{"acta": "texto del acta", "ideas": ["idea o propuesta concreta para la Mesa", ...], "tareas": [{"texto": "qué hay que hacer", "responsable": "nombre o null", "fecha": "AAAA-MM-DD o null"}, ...]}
El acta tiene estas secciones, cada una con su título en una línea y viñetas con «- »:
RESUMEN (3-5 frases), DECISIONES, TAREAS (con responsable y fecha solo si se dijeron), APARCADO (lo que quedó pendiente y no se puede olvidar), DUDAS.
Omite una sección si no hay nada. En "ideas" pon como mucho 8 propuestas nuevas que merezca la pena llevar a la Mesa, una frase cada una.
En "tareas" pon solo lo que alguien se comprometió a hacer o se le encargó (como mucho 15), en una frase que se entienda sola. "responsable" es un nombre de la lista de miembros, y solo si quedó claro quién lo hace; si no, null. "fecha" solo si se dijo un plazo: calcúlala desde el día de la reunión; si no, null. No repitas las tareas que ya están apuntadas.`

export function actaPrompt(titulo: string, miembros: string[], trozos: string[], extra: { dia?: string; apuntadas?: string[] } = {}): string {
  const texto = trozos.join('\n').slice(-150_000)
  return `Reunión: «${titulo}»\nMiembros del colectivo (para reconocer nombres): ${miembros.join(', ')}${extra.dia ? `\nDía de la reunión: ${extra.dia}` : ''}${extra.apuntadas?.length ? `\nTareas ya apuntadas: ${extra.apuntadas.join(' | ')}` : ''}\n\nTranscripción:\n${texto}`
}

export type TareaIA = { texto: string; responsable: string | null; fecha: string | null }
export type ActaIA = { acta: string; ideas: string[]; tareas: TareaIA[] }

function leerTareas(valor: unknown): TareaIA[] {
  if (!Array.isArray(valor)) return []
  return valor.flatMap((t): TareaIA[] => {
    const texto = typeof t?.texto === 'string' ? t.texto.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
    if (texto.length < 3) return []
    return [{
      texto,
      responsable: typeof t.responsable === 'string' && t.responsable.trim() ? t.responsable.trim() : null,
      fecha: typeof t.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha) && !Number.isNaN(Date.parse(t.fecha)) ? t.fecha : null,
    }]
  }).slice(0, 15)
}

/** Lee la respuesta del agente; si no es JSON, usa el texto entero como acta. */
export function leerActa(respuesta: string): ActaIA {
  const limpio = (respuesta ?? '').trim()
  const inicio = limpio.indexOf('{')
  const fin = limpio.lastIndexOf('}')
  if (inicio >= 0 && fin > inicio) {
    try {
      const obj = JSON.parse(limpio.slice(inicio, fin + 1)) as { acta?: unknown; ideas?: unknown; tareas?: unknown }
      const acta = typeof obj.acta === 'string' ? obj.acta.trim() : ''
      const ideas = Array.isArray(obj.ideas) ? obj.ideas.filter((i): i is string => typeof i === 'string' && i.trim().length > 3).map((i) => i.trim().slice(0, 300)).slice(0, 8) : []
      if (acta) return { acta: acta.slice(0, 30000), ideas, tareas: leerTareas(obj.tareas) }
    } catch { /* cae a rescatar el acta */ }
  }
  // JSON cortado o mal cerrado: se rescata el texto del acta para no guardar código roto (D083).
  const trozo = limpio.match(/"acta"\s*:\s*"((?:[^"\\]|\\.)*)/s)
  if (trozo) {
    try {
      const acta = String(JSON.parse(`"${trozo[1].replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '')}"`)).trim()
      return { acta: acta.slice(0, 30000), ideas: [], tareas: [] }
    } catch { return { acta: '', ideas: [], tareas: [] } }
  }
  return { acta: limpio.slice(0, 30000), ideas: [], tareas: [] }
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

/** Marca para saber si un acta ya se llevó a la Mesa (va dentro de la nota). */
export const marcaReunion = (id: string) => `[reunión ${id.slice(0, 8)}]`

/** El acta como notas públicas para la Mesa (cada nota cabe en 29 000 caracteres; como mucho 3). */
export function notasActaMesa(titulo: string, cuando: string, acta: string, id: string): string[] {
  const cabecera = `Acta de la reunión «${titulo}» (${cuando}) ${marcaReunion(id)}. Agente de mesa: saca de aquí las ideas y propuestas, relaciónalas con las que ya hay y no pierdas lo aparcado.\n\n`
  const hueco = 29000 - cabecera.length
  const partes: string[] = []
  let resto = (acta ?? '').trim()
  while (resto && partes.length < 3) {
    let corte = resto.length <= hueco ? resto.length : resto.lastIndexOf('\n', hueco)
    if (corte < hueco / 2) corte = hueco
    partes.push(resto.slice(0, corte).trim())
    resto = resto.slice(corte).trim()
  }
  return partes.map((p, i) => `${cabecera}${partes.length > 1 ? `(parte ${i + 1} de ${partes.length})\n` : ''}${p}`)
}

const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()

/** El miembro que dice el acta: por su nombre entero o, si no hay dudas, por el nombre de pila. */
export function quienEs(nombre: string | null, miembros: { id: string; display_name: string }[]): string | null {
  if (!nombre) return null
  const n = llano(nombre)
  if (!n) return null
  const exacto = miembros.filter((m) => llano(m.display_name) === n)
  if (exacto.length === 1) return exacto[0].id
  const pila = miembros.filter((m) => llano(m.display_name).split(' ')[0] === n.split(' ')[0])
  return pila.length === 1 ? pila[0].id : null
}

export type TareaNueva = { title: string; owner_member_id: string | null; due_on: string | null }

/** Tareas del acta listas para guardar: con dueño reconocido, fecha que no haya pasado y sin repetir las que ya hay (D086). */
export function tareasParaGuardar(tareas: TareaIA[], miembros: { id: string; display_name: string }[], yaHay: string[], hoy: string): TareaNueva[] {
  const vistas = new Set(yaHay.map(llano))
  const tope = new Date(Date.parse(`${hoy}T12:00:00Z`) + 365 * 86_400_000).toISOString().slice(0, 10)
  return tareas.flatMap((t) => {
    const clave = llano(t.texto)
    if (vistas.has(clave)) return []
    vistas.add(clave)
    return [{ title: t.texto, owner_member_id: quienEs(t.responsable, miembros), due_on: t.fecha && t.fecha >= hoy && t.fecha <= tope ? t.fecha : null }]
  })
}
