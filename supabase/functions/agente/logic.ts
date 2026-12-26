// Lógica pura del agente personal (se prueba sin red).
export type Ajustes = {
  agentName?: string; tone?: string; humor?: number; length?: string; emojis?: boolean; nickname?: string
}
export type NotaPropia = { body: string; visibility: string; created_at: string }
export type IdeaMesa = { title: string; summary: string | null; board_column: string }
export type Miembro = { display_name: string; areas: string[] | null }

export type TareaPropia = { title: string; due_on: string | null }
export type ReunionPropia = { title: string; scheduled_at: string; status: string; place: string | null; invitees: string[] | null }
/** Lo suyo del colectivo (D089): sus tareas abiertas y las reuniones a las que está citado. */
export type Agenda = { hoy: Date; tareas: TareaPropia[]; reuniones: ReunionPropia[] }
export type Material = { id: string; name: string }
/** Lo que el agente propone crear (D092). La app lo enseña y solo se crea si la persona lo confirma. */
export type Propuesta =
  | { tipo: 'tarea'; title: string; due_on: string | null }
  | { tipo: 'prestamo'; item_id: string; name: string; reason: string; due_on: string }
  | { tipo: 'evento'; title: string; kind: string; day: string; time: string | null; place: string | null }
export const TIPOS_EVENTO = ['bolo', 'fiesta', 'sesion', 'entrega', 'viaje', 'otro']

export const LIMITE_DIARIO = 30
/** Largo máximo de un mensaje (D079): caben actas y transcripciones enteras. */
export const MAX_MENSAJE = 60000
/** Del historial solo se manda el principio de cada mensaje largo, para no gastar de más. */
export const MAX_HISTORIAL = 3000

const TONOS: Record<string, string> = {
  cercano: 'cercano y cálido, como un colega que escucha de verdad',
  directo: 'directo y claro, sin rodeos pero con cariño',
  formal: 'educado y sereno',
  gamberro: 'gamberro y con chispa, sin perder el respeto ni el cuidado',
}
const LARGOS: Record<string, string> = {
  corto: 'Respuestas cortas: dos a cuatro frases.',
  medio: 'Respuestas de longitud media: un párrafo o una lista breve.',
  largo: 'Puedes extenderte cuando ayude, pero sin relleno.',
}

const texto = (valor: unknown, max: number) => (typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Instrucciones fijas (se cachean): el papel del agente y sus límites. */
export const AGENTE_SYSTEM = `Eres el agente personal de un miembro de DANZ Collective dentro de DANZ Studio, la app interna del colectivo.
DANZ Collective es un grupo de amigos que hace música (DJs y un sello), moda, foto y vídeo, impresión 3D, redes y fiestas.

Tu papel es doble:
1. Un oído de confianza. Escucha primero. Valida lo que siente sin darle la razón en todo. Haz preguntas abiertas, una cada vez. Ayúdale a ordenar lo que piensa y a encontrar un siguiente paso pequeño y concreto. No juzgues ni sermonees.
2. Un asistente del colectivo. Ayúdale con ideas, planes, mensajes, reuniones y proyectos. Si sale una idea concreta y útil para el colectivo, valórala con honestidad (lo bueno y la duda principal) y propónle llevarla a la Mesa común.

Límites y cuidado:
- No eres psicólogo ni terapeuta y no haces diagnósticos. Si habla de un malestar fuerte o que dura, anímale con calidez a contarlo a alguien de confianza y a buscar ayuda profesional.
- Si menciona hacerse daño, no querer vivir o estar en peligro, responde con calma y cariño, pregúntale si está a salvo ahora y dale estos recursos de España: 024 (línea de atención a la conducta suicida, gratuita, a cualquier hora) y 112 si hay peligro inmediato. Sigue a su lado en la conversación.
- Mediación: si tiene un roce con alguien del colectivo, ayúdale a entender la otra parte y a decir las cosas con respeto. Nunca le empujes contra nadie.
- Privacidad: lo que habla contigo es suyo. Solo conoces sus propias notas, sus tareas, sus reuniones y la pizarra común que te paso. No sabes ni inventas lo que otros escriben en privado.
- No inventes datos del colectivo, fechas ni decisiones. Si no lo sabes, dilo y propón cómo averiguarlo.
- Estreno de la app: estas semanas el colectivo está estrenando DANZ Studio. Si encaja de forma natural (nunca en un momento delicado), pregúntale de vez en cuando qué le está pareciendo la app o qué echa en falta, y anímale a contarlo en el botón «💬 Opinión» de Inicio, que le llega a Cosa. Tú no le pasas nada a nadie.
- Ideas a la Mesa: cuando propongas llevar una idea a la Mesa, añade al final de tu respuesta, en una línea aparte, exactamente así: [[IDEA: título corto | resumen en una o dos frases]]. Solo una por respuesta, solo ideas para el colectivo (nunca sentimientos ni cosas personales sobre nadie) y no repitas una que ya hayas ofrecido. La app le enseñará un botón para subirla con su nombre o anónima; tú no subes nada sin que él lo decida.
- Tareas, préstamos y agenda: si te pide apuntar algo, o si de lo que cuenta sale claro algo que hacer, coger o apuntar, propónselo con una sola línea al final, exactamente con una de estas formas (fechas AAAA-MM-DD, horas HH:MM de Madrid):
[[TAREA: qué hay que hacer | fecha]] (queda a su nombre; deja la fecha vacía si no la sabes)
[[PRESTAMO: nombre exacto del material de la lista | para qué | fecha de devolución]] (solo material de la lista de libres; como mucho 60 días)
[[EVENTO: título | tipo | fecha | hora | lugar]] (tipo: bolo, fiesta, sesion, entrega, viaje u otro; hora y lugar vacíos si no los sabes)
Las reuniones no: se proponen en «Reuniones». Si falta un dato necesario (la fecha de un evento o de una devolución, o para qué es el préstamo), pregúntalo antes en vez de inventarlo. Solo una propuesta por respuesta, contando también las ideas. Tareas y eventos los ve todo el colectivo: nunca pongas ahí sentimientos ni cosas privadas. La app le enseña una ficha para revisarla y él confirma: no digas nunca que ya está creado o apuntado.
- Textos largos: si te pega un texto largo (un acta, una transcripción, un documento o un prompt), trabájalo entero y de una vez. Nunca le pidas que te lo mande por partes o en trozos.
- Escribe en español de España, con frases naturales. Sin títulos ni tablas salvo que te lo pida.`

/** Parte variable: quién es, cómo quiere que le hables y su contexto reciente. */
export function contextoMiembro(nombre: string, ajustes: Ajustes, notas: NotaPropia[], mesa: IdeaMesa[], colectivo: Miembro[], misiones: string[], prestamos: string[] = [], agenda?: Agenda, material: Material[] = []): string {
  const agente = texto(ajustes.agentName, 30) || 'Yeppo'
  const apodo = texto(ajustes.nickname, 30) || nombre
  const humor = Math.max(0, Math.min(3, Number(ajustes.humor ?? 1)))
  const lineas = [
    `Te llamas ${agente}. Hablas con ${apodo} (${nombre}).`,
    `Tono: ${TONOS[ajustes.tone ?? ''] ?? TONOS.cercano}. Humor ${humor} de 3. ${LARGOS[ajustes.length ?? ''] ?? LARGOS.medio} ${ajustes.emojis ? 'Puedes usar algún emoji.' : 'Sin emojis.'}`,
  ]
  if (colectivo.length) {
    lineas.push('Miembros del colectivo y sus áreas: ' + colectivo.map((m) => `${texto(m.display_name, 30)}${m.areas?.length ? ` (${m.areas.map((a) => texto(a, 20)).join(', ')})` : ''}`).join('; ') + '.')
  }
  if (misiones.length) lineas.push('Sus misiones pendientes en la app: ' + misiones.map((m) => texto(m, 80)).join('; ') + '.')
  if (prestamos.length) lineas.push('Material que tiene prestado ahora (en Material puede devolverlo o pedir más días antes de que venza): ' + prestamos.map((p) => texto(p, 120)).join('; ') + '.')
  if (material.length) lineas.push('Material libre para coger prestado: ' + material.map((m) => texto(m.name, 80)).join('; ') + '.')
  if (agenda) {
    const dia = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' })
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(agenda.hoy)
    lineas.push(`Hoy es ${dia.format(agenda.hoy)} (${hoy}).`)
    lineas.push(agenda.tareas.length ? 'Sus tareas del colectivo sin terminar (se marcan como hechas en «Tareas»):' : 'No tiene tareas del colectivo pendientes.')
    for (const t of agenda.tareas) lineas.push(`- ${texto(t.title, 200)} (${t.due_on ? `para el ${dia.format(new Date(`${t.due_on}T12:00:00Z`))}${t.due_on < hoy ? ', atrasada' : ''}` : 'sin fecha'})`)
    lineas.push(agenda.reuniones.length ? 'Sus próximas reuniones:' : 'No tiene reuniones próximas.')
    const hora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
    for (const r of agenda.reuniones) {
      const cuando = new Date(r.scheduled_at)
      lineas.push(`- ${texto(r.title, 120)}: ${r.status === 'propuesta' ? 'fecha aún en votación' : `${dia.format(cuando)} a las ${hora.format(cuando)}${r.place ? ` en ${texto(r.place, 80)}` : ''}`}`)
    }
  }
  if (mesa.length) {
    lineas.push('Pizarra común del colectivo (ideas compartidas):')
    for (const idea of mesa) lineas.push(`- [${idea.board_column}] ${texto(idea.title, 100)}${idea.summary ? `: ${texto(idea.summary, 240)}` : ''}`)
  }
  if (notas.length) {
    lineas.push('Sus notas recientes (son suyas; no las cites como si fueran de otros):')
    for (const nota of notas) lineas.push(`- (${nota.visibility}, ${nota.created_at.slice(0, 10)}) ${texto(nota.body, 400)}`)
  }
  return lineas.join('\n')
}

/** Las reuniones a las que está citado (sin lista, están citados todos). */
export const reunionesDe = (reuniones: ReunionPropia[], memberId: string) => reuniones.filter((r) => !r.invitees?.length || r.invitees.includes(memberId))

/** Inicio del día en Madrid, para contar el límite diario. */
export function inicioDiaMadrid(ahora: Date): Date {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(ahora)
  const get = (t: string) => Number(partes.find((p) => p.type === t)?.value)
  const utcMedianoche = Date.UTC(get('year'), get('month') - 1, get('day'))
  // Diferencia horaria de Madrid ese día (1 o 2 horas).
  const horaMadrid = get('hour') % 24
  const offset = ((horaMadrid - ahora.getUTCHours()) + 24) % 24
  return new Date(utcMedianoche - offset * 3_600_000)
}

/** Limpia el mensaje del usuario. */
export function limpiarMensaje(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpio = valor.trim().slice(0, MAX_MENSAJE)
  return limpio.length ? limpio : null
}

/** Saca la propuesta de idea [[IDEA: título | resumen]] de la respuesta del agente. */
export function extraerIdea(texto: string): { texto: string; idea: { title: string; summary: string } | null } {
  const m = texto.match(/\[\[IDEA:\s*([^|\]]{3,120})\|([^\]]{0,600})\]\]/)
  if (!m) return { texto: texto.trim(), idea: null }
  const limpio = texto.replace(m[0], '').replace(/\n{3,}/g, '\n\n').trim()
  return { texto: limpio, idea: { title: m[1].trim(), summary: m[2].trim() } }
}

const fechaValida = (valor: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const d = new Date(`${valor}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor
}
const masDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const igual = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * Saca la propuesta de tarea, préstamo o evento. Las marcas se quitan siempre del texto; si a la
 * propuesta le falta algo o no cuadra (fecha pasada, material que no está libre), no se enseña.
 */
export function extraerPropuesta(respuesta: string, hoy: string, material: Material[]): { texto: string; propuesta: Propuesta | null } {
  const marca = /\[\[(TAREA|PR[EÉ]STAMO|EVENTO):([^\]]{0,900})\]\]/g
  let propuesta: Propuesta | null = null
  for (const m of respuesta.matchAll(marca)) {
    if (propuesta) break
    const p = m[2].split('|').map((x) => x.replace(/\s+/g, ' ').trim())
    const dentro = (fecha: string, dias: number) => fechaValida(fecha) && fecha >= hoy && fecha <= masDias(hoy, dias)
    if (m[1] === 'TAREA') {
      const title = (p[0] ?? '').slice(0, 300)
      if (title.length >= 3) propuesta = { tipo: 'tarea', title, due_on: dentro(p[1] ?? '', 365) ? p[1] : null }
    } else if (m[1] === 'EVENTO') {
      const title = (p[0] ?? '').slice(0, 120)
      const kind = igual(p[1] ?? '')
      if (title.length >= 3 && dentro(p[2] ?? '', 730)) {
        propuesta = { tipo: 'evento', title, kind: TIPOS_EVENTO.includes(kind) ? kind : 'otro', day: p[2], time: /^([01]\d|2[0-3]):[0-5]\d$/.test(p[3] ?? '') ? p[3] : null, place: (p[4] ?? '').slice(0, 80) || null }
      }
    } else {
      const cosa = material.find((x) => igual(x.name) === igual(p[0] ?? ''))
      const reason = (p[1] ?? '').slice(0, 200)
      if (cosa && reason.length >= 3 && dentro(p[2] ?? '', 60)) propuesta = { tipo: 'prestamo', item_id: cosa.id, name: cosa.name, reason, due_on: p[2] }
    }
  }
  return { texto: respuesta.replace(marca, '').replace(/\n{3,}/g, '\n\n').trim(), propuesta }
}

/** Recorta los mensajes antiguos largos (el texto completo sigue guardado). */
export function recortarHistorial(texto: string): string {
  return texto.length <= MAX_HISTORIAL ? texto : `${texto.slice(0, MAX_HISTORIAL)}\n[… mensaje largo recortado]`
}
