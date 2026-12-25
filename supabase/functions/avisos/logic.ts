// Qué avisos toca enviar cada día (lógica pura, se prueba sin red).
export type Aviso = { member_id: string; title: string; body: string; url: string; tag: string }
export type PrestamoAbierto = { member_id: string; due_on: string; item: string }
export type ReunionHoy = { title: string; scheduled_at: string; place: string | null }
export type MisionNueva = { member_id: string; title: string }

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000)
}

export function hoyMadrid(ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora)
}

export function horaMadrid(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

/** Préstamos: el día antes, el mismo día y, si se pasa, a los 1, 3 y 7 días. Con cariño, sin agobiar. */
export function avisoPrestamo(p: PrestamoAbierto, hoy: string): Aviso | null {
  const dias = diasEntre(hoy, p.due_on)
  const base = { member_id: p.member_id, url: '/?pestana=material', tag: `prestamo-${p.item}` }
  if (dias === 1) return { ...base, title: `Mañana vence «${p.item}»`, body: 'Devuélvelo a tiempo (+2) o pide más días hoy, sin perder puntos.' }
  if (dias === 0) return { ...base, title: `Hoy vence «${p.item}»`, body: 'Si lo necesitas más, aún puedes pedir más días hoy.' }
  if ([-1, -3, -7].includes(dias)) {
    const tarde = -dias
    return { ...base, title: `«${p.item}» lleva ${tarde} ${tarde === 1 ? 'día' : 'días'} de retraso`, body: 'Cuando puedas, devuélvelo en Material. Alguien puede necesitarlo.' }
  }
  return null
}

export function avisosReunion(r: ReunionHoy, miembros: string[]): Aviso[] {
  return miembros.map((member_id) => ({
    member_id,
    title: `Hoy hay reunión: ${r.title}`,
    body: `A las ${horaMadrid(r.scheduled_at)}${r.place ? ` en ${r.place}` : ''}. Mira el orden del día en la Mesa.`,
    url: '/?pestana=reuniones',
    tag: `reunion-${r.scheduled_at}`,
  }))
}

/** Misiones nuevas: un solo aviso por persona aunque tenga varias. */
export function avisosMisiones(misiones: MisionNueva[]): Aviso[] {
  const porMiembro = new Map<string, string[]>()
  for (const m of misiones) porMiembro.set(m.member_id, [...(porMiembro.get(m.member_id) ?? []), m.title])
  return [...porMiembro.entries()].map(([member_id, titulos]) => ({
    member_id,
    title: titulos.length === 1 ? 'Te toca algo nuevo' : `Te tocan ${titulos.length} cosas nuevas`,
    body: titulos.length === 1 ? titulos[0] : titulos.slice(0, 3).join(' · '),
    url: '/?pestana=inicio',
    tag: 'misiones',
  }))
}

/** Comparación en tiempo constante para el secreto de la tarea diaria. */
export function mismoSecreto(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Comunicado nuevo: a todo el colectivo menos a quien lo envía. */
export function avisosComunicado(c: { id: string; title: string; body: string; important: boolean; autor: string; normal?: boolean }, miembros: string[], autorId: string): Aviso[] {
  const cuerpo = c.body.replace(/\s+/g, ' ').trim()
  return miembros.filter((m) => m !== autorId).map((member_id) => ({
    member_id,
    title: `${c.important ? '❗ ' : ''}${c.autor}: ${c.title}`.slice(0, 120),
    body: cuerpo.length > 140 ? `${cuerpo.slice(0, 137)}…` : cuerpo,
    url: `/?pestana=comunicados&id=${c.id}`,
    tag: c.normal ? `comunicado-normal-${c.id}` : `comunicado-${c.id}`,
  }))
}

/** Evento del día: a quien va, a quien dijo «quizás» y a quien aún no ha respondido. Nunca a quien dijo que no. */
export function avisosEvento(e: { id: string; title: string; starts_at: string; all_day: boolean; place: string | null }, miembros: string[], noVan: string[]): Aviso[] {
  return miembros.filter((m) => !noVan.includes(m)).map((member_id) => ({
    member_id,
    title: `Hoy: ${e.title}`,
    body: `${e.all_day ? 'Todo el día' : `A las ${horaMadrid(e.starts_at)}`}${e.place ? ` · ${e.place}` : ''}. ¿Vas? Dilo en la Agenda.`,
    url: '/?pestana=agenda',
    tag: `evento-${e.id}`,
  }))
}

/** Bolo nuevo: a los administradores, que deciden si sale en la app pública (D090). */
export function avisosBolo(e: { id: string; title: string; starts_at: string; place: string | null }, admins: string[], autorId: string | null): Aviso[] {
  const dia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(e.starts_at))
  return admins.filter((m) => m !== autorId).map((member_id) => ({
    member_id, title: `Bolo nuevo: ${e.title}`.slice(0, 120), body: `${dia}${e.place ? ` · ${e.place}` : ''}. ¿Lo publicamos en la app?`,
    url: '/?pestana=agenda', tag: `bolo-${e.id}`,
  }))
}

/** Recordatorio diario a los administradores: bolos por venir que nadie ha publicado ni descartado. */
export function avisosBolosPendientes(titulos: string[], admins: string[]): Aviso[] {
  if (!titulos.length) return []
  return admins.map((member_id) => ({
    member_id, title: titulos.length === 1 ? 'Un bolo espera tu visto bueno' : `${titulos.length} bolos esperan tu visto bueno`,
    body: titulos.slice(0, 3).join(' · '), url: '/?pestana=agenda', tag: 'bolos-pendientes',
  }))
}

/** Llamada abierta: a todo el colectivo menos a quien la abre. */
export function avisosLlamada(c: { id: string; kind: 'voz' | 'video'; topic: string | null; autor: string }, miembros: string[], autorId: string): Aviso[] {
  const tipo = c.kind === 'voz' ? 'una llamada' : 'una videollamada'
  return miembros.filter((m) => m !== autorId).map((member_id) => ({
    member_id,
    title: `📞 ${c.autor} ha abierto ${tipo}`.slice(0, 120),
    body: c.topic ? `«${c.topic.slice(0, 80)}». Toca para unirte.` : 'Toca para unirte.',
    url: '/?pestana=llamada',
    tag: `llamada-${c.id}`,
  }))
}

/** Resumen diario del estreno para los administradores. Nada si no hay novedades. */
export function avisosEstreno(admins: string[], s: { dentro: number; total: number; opiniones: number; fallos: number; activos: number }): Aviso[] {
  if (!s.opiniones && !s.fallos && !s.activos) return []
  const partes = [`${s.dentro}/${s.total} dentro`, `${s.activos} activos ayer`]
  if (s.opiniones) partes.push(`${s.opiniones} ${s.opiniones === 1 ? 'opinión nueva' : 'opiniones nuevas'}`)
  if (s.fallos) partes.push(`${s.fallos} ${s.fallos === 1 ? 'fallo' : 'fallos'}`)
  return admins.map((member_id) => ({
    member_id,
    title: 'Cómo va el estreno',
    body: partes.join(' · '),
    url: '/?pestana=yo',
    tag: 'estreno',
  }))
}

/** Recordatorio: comunicados con plazo en las próximas horas que aún no has respondido. */
export function avisosPendientes(c: { id: string; title: string; deadline: string; penalty: boolean; options: string[] | null }, faltan: string[]): Aviso[] {
  const hora = horaMadrid(c.deadline)
  return faltan.map((member_id) => ({
    member_id,
    title: `⏰ Te falta ${c.options ? 'responder' : 'confirmar'}: ${c.title}`.slice(0, 120),
    body: `Antes de las ${hora}${c.penalty ? '. Si no, pierdes 1 punto' : ''}. Es un toque.`,
    url: `/?pestana=comunicados&id=${c.id}`,
    tag: `pendiente-${c.id}`,
  }))
}

/** Respuesta en el hilo de una idea: al autor de la idea y a quien ya comentó, nunca a quien escribe. */
export function avisosComentario(c: { item_id: string; titulo: string; autor: string; texto: string }, destinatarios: string[], quienEscribe: string): Aviso[] {
  const texto = c.texto.replace(/\s+/g, ' ').trim()
  return [...new Set(destinatarios)].filter((m) => m && m !== quienEscribe).map((member_id) => ({
    member_id,
    title: `💬 ${c.autor} en «${c.titulo.slice(0, 60)}»`,
    body: texto.length > 120 ? `${texto.slice(0, 117)}…` : texto,
    url: `/?pestana=mesa&id=${c.item_id}`,
    tag: `hilo-${c.item_id}`,
  }))
}

/** Reuniones con cita (D067): propuesta para votar, fecha fijada y «empieza: conéctate». */
export function avisosReunionCita(tipo: 'propuesta' | 'fijada' | 'empieza', r: { id: string; title: string; scheduled_at: string; autor: string }, destinatarios: string[], quien: string): Aviso[] {
  const cuando = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(r.scheduled_at))
  const textos = {
    propuesta: { title: `📅 ${r.autor} propone reunión: ${r.title}`, body: '¿Qué día te viene bien? Vota en un toque.' },
    fijada: { title: `📌 Reunión fijada: ${r.title}`, body: `El ${cuando} a las ${horaMadrid(r.scheduled_at)}. Toca para confirmar si vienes al estudio, te conectas desde casa o no puedes.` },
    empieza: { title: `🔴 Empieza la reunión: ${r.title}`, body: 'Si no estás en el estudio, toca para entrar desde casa y opinar en directo.' },
  }[tipo]
  return [...new Set(destinatarios)].filter((m) => m && m !== quien).map((member_id) => ({
    member_id, title: textos.title.slice(0, 120), body: textos.body, url: `/?pestana=reuniones&id=${r.id}`, tag: `reunion-${tipo}-${r.id}`,
  }))
}

/** Recordatorio diario: reuniones que se están votando y en las que aún no has votado. */
export function avisosVotar(r: { id: string; title: string }, faltan: string[]): Aviso[] {
  return faltan.map((member_id) => ({
    member_id, title: `📅 Falta tu voto: ${r.title}`.slice(0, 120), body: 'Dinos qué día te viene bien para la reunión.', url: `/?pestana=reuniones&id=${r.id}`, tag: `votar-${r.id}`,
  }))
}

// ——— Qué avisa a quién (D070) ———
// La votación de fecha y la fecha fijada de una reunión llegan siempre a todos. El resto, cada uno decide
// en Yo; de serie solo lo importante (empieza la reunión, recordatorios, eventos y comunicados importantes).
export type Categoria = 'siempre' | 'empieza' | 'recordatorios' | 'semana' | 'eventos' | 'lanzamientos' | 'comunicados' | 'comunicados_todos' | 'material' | 'misiones' | 'hilos' | 'llamadas'
export type Preferencias = Partial<Record<Exclude<Categoria, 'siempre'>, boolean>>
export const PREFERENCIAS_DE_SERIE: Required<Preferencias> = {
  empieza: true, recordatorios: true, semana: true, eventos: true, lanzamientos: true, comunicados: true,
  comunicados_todos: false, material: false, misiones: false, hilos: false, llamadas: false,
}

/** Un comunicado es importante si se marca así, pide respuesta o tiene plazo. */
export const comunicadoAvisa = (c: { important: boolean; options: unknown[] | null; deadline: string | null }) => c.important || Boolean(c.options?.length) || Boolean(c.deadline)

/** La categoría de un aviso, por su etiqueta. */
export function categoria(tag: string): Categoria {
  if (tag.startsWith('reunion-propuesta-') || tag.startsWith('reunion-fijada-') || tag === 'prueba' || tag === 'estreno') return 'siempre'
  if (tag.startsWith('reunion-empieza-')) return 'empieza'
  if (tag.startsWith('votar-') || tag.startsWith('confirmar-') || tag.startsWith('reunion-')) return 'recordatorios'
  if (tag.startsWith('semana-')) return 'semana'
  if (tag.startsWith('evento-')) return 'eventos'
  if (tag.startsWith('lanzamiento-')) return 'lanzamientos'
  if (tag.startsWith('comunicado-normal-')) return 'comunicados_todos'
  if (tag.startsWith('comunicado-') || tag.startsWith('pendiente-')) return 'comunicados'
  if (tag.startsWith('prestamo-')) return 'material'
  if (tag === 'misiones') return 'misiones'
  if (tag.startsWith('hilo-')) return 'hilos'
  if (tag.startsWith('llamada-')) return 'llamadas'
  return 'siempre'
}

/** ¿Quiere esta persona este aviso? */
export function quiere(prefs: Preferencias | null | undefined, tag: string): boolean {
  const c = categoria(tag)
  if (c === 'siempre') return true
  return prefs?.[c] ?? PREFERENCIAS_DE_SERIE[c]
}

// ——— Horas sin avisos (D083) ———
export const SILENCIO_DE_SERIE = { quietFrom: '23:00', quietTo: '09:00' }
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

/** ¿Está esta persona en sus horas sin avisos? Horas de Madrid; puede cruzar la medianoche. Iguales = nunca. */
export function enSilencio(ajustes: { quietFrom?: unknown; quietTo?: unknown } | null | undefined, ahora = new Date()): boolean {
  const desde = typeof ajustes?.quietFrom === 'string' && HORA.test(ajustes.quietFrom) ? ajustes.quietFrom : SILENCIO_DE_SERIE.quietFrom
  const hasta = typeof ajustes?.quietTo === 'string' && HORA.test(ajustes.quietTo) ? ajustes.quietTo : SILENCIO_DE_SERIE.quietTo
  if (desde === hasta) return false
  const hora = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ahora)
  return desde < hasta ? hora >= desde && hora < hasta : hora >= desde || hora < hasta
}

/** Recordatorio diario: reuniones con fecha en los próximos días en las que aún no has confirmado asistencia. */
export function avisosConfirmar(r: { id: string; title: string; scheduled_at: string }, faltan: string[]): Aviso[] {
  const cuando = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric' }).format(new Date(r.scheduled_at))
  return faltan.map((member_id) => ({
    member_id, title: `✋ Confirma tu asistencia: ${r.title}`.slice(0, 120), body: `Es el ${cuando} a las ${horaMadrid(r.scheduled_at)}. ¿Vienes, te conectas desde casa o no puedes?`,
    url: `/?pestana=reuniones&id=${r.id}`, tag: `confirmar-${r.id}`,
  }))
}

// ——— Lanzamientos del sello (D082) ———
export type LanzamientoAviso = {
  id: string; title: string; artist: string; release_date: string
  audience: 'todos' | 'areas' | 'personas'; audience_areas: string[]; audience_members: string[]
  reminders: string[]; checklist: { texto: string; dias: number; hecho: boolean }[]
}
export type MiembroAreas = { id: string; areas: string[] | null }

/** A quién le salta un lanzamiento: todo el colectivo, las secciones elegidas o las personas elegidas. */
export function destinatariosLanzamiento(l: Pick<LanzamientoAviso, 'audience' | 'audience_areas' | 'audience_members'>, miembros: MiembroAreas[]): string[] {
  if (l.audience === 'personas') return miembros.filter((m) => l.audience_members.includes(m.id)).map((m) => m.id)
  if (l.audience === 'areas') {
    const areas = new Set(l.audience_areas.map((a) => a.toLowerCase()))
    return miembros.filter((m) => (m.areas ?? []).some((a) => areas.has(a.toLowerCase()))).map((m) => m.id)
  }
  return miembros.map((m) => m.id)
}

/** Recordatorios de hoy para un lanzamiento: semana antes, día antes, el mismo día y fechas de tareas. */
export function avisosLanzamiento(l: LanzamientoAviso, hoy: string, destinatarios: string[]): Aviso[] {
  const falta = diasEntre(hoy, l.release_date)
  const nombre = `${l.artist} — ${l.title}`
  const mensajes: { tipo: string; title: string; body: string }[] = []
  if (l.reminders.includes('semana') && falta === 7) mensajes.push({ tipo: 'semana', title: `🎵 Falta una semana: ${nombre}`, body: 'Sale dentro de 7 días. Mira qué tareas quedan en el Sello.' })
  if (l.reminders.includes('dia') && falta === 1) mensajes.push({ tipo: 'dia', title: `🎵 Mañana sale ${nombre}`, body: 'Último repaso: enlaces, redes y presave listos.' })
  if (l.reminders.includes('mismo') && falta === 0) mensajes.push({ tipo: 'mismo', title: `🎉 Hoy sale ${nombre}`, body: 'Publica, comparte y escúchalo. ¡Enhorabuena!' })
  if (l.reminders.includes('tareas')) {
    const hoyTareas = (l.checklist ?? []).filter((t) => !t.hecho && diasEntre(hoy, l.release_date) + t.dias === 0)
    for (const t of hoyTareas.slice(0, 3)) mensajes.push({ tipo: `tarea-${t.dias}`, title: `📝 ${nombre}: ${t.texto}`.slice(0, 120), body: 'Esta tarea del lanzamiento es para hoy.' })
  }
  return mensajes.flatMap((m) => destinatarios.map((member_id) => ({
    member_id, title: m.title.slice(0, 120), body: m.body, url: `/?pestana=sello&id=${l.id}`, tag: `lanzamiento-${l.id}-${m.tipo}`,
  })))
}

// ——— Tu semana (D086): los lunes, tus tareas y lo que viene ———
export type TareaSemana = { title: string; owner_member_id: string | null; due_on: string | null }
export type CosaSemana = { title: string; dia: string }

export const esLunes = (hoy: string) => new Date(`${hoy}T12:00:00Z`).getUTCDay() === 1

/** Un aviso por persona con sus tareas (lo atrasado y lo que vence antes, primero) y lo de la semana. Nada si no hay nada. */
export function avisosSemana(hoy: string, miembros: string[], tareas: TareaSemana[], cosas: CosaSemana[]): Aviso[] {
  const nombreDia = (f: string) => new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${f}T12:00:00Z`))
  const semana = [...cosas].sort((a, b) => a.dia.localeCompare(b.dia)).slice(0, 3).map((c) => `${c.title} (${nombreDia(c.dia)})`).join(' · ')
  return miembros.flatMap((member_id) => {
    const mias = tareas.filter((t) => t.owner_member_id === member_id).sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'))
    if (!mias.length && !semana) return []
    const cuando = (t: TareaSemana) => (!t.due_on ? '' : t.due_on < hoy ? ' (atrasada)' : diasEntre(hoy, t.due_on) < 7 ? ` (${nombreDia(t.due_on)})` : '')
    const lista = mias.slice(0, 3).map((t) => `${t.title.length > 50 ? `${t.title.slice(0, 49)}…` : t.title}${cuando(t)}`).join(' · ')
    return [{
      member_id,
      title: mias.length ? `Tu semana: ${mias.length} ${mias.length === 1 ? 'tarea' : 'tareas'}` : 'Esta semana en DANZ',
      body: [lista, semana && (mias.length ? `Esta semana: ${semana}` : semana)].filter(Boolean).join('. '),
      url: mias.length ? '/?pestana=tareas' : '/?pestana=agenda',
      tag: `semana-${hoy}`,
    }]
  })
}
