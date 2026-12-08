// Lógica pura del agente de mesa (sin red), probada con node:test.

export type NoteRow = {
  id: string
  body: string
  visibility: 'publica' | 'privada' | 'solo_yo'
  area: string | null
  author: string | null
}
export type BoardRow = { id: string; title: string; summary: string; area: string | null; board_column: string }
export type NewItem = { title: string; summary: string; area: string | null; note_count: number }
export type Update = { id: string; summary: string; note_count: number }
export type MesaResult = { nuevas: NewItem[]; actualizar: Update[]; resumen: string }

export const MESA_SYSTEM = `Eres el agente de mesa del colectivo DANZ (música, moda, fiestas, sello, foto y vídeo, impresión 3D).
Lees notas nuevas de los miembros y mantienes una pizarra de ideas.

Reglas de privacidad (obligatorias):
- Las notas marcadas PRIVADA no tienen autor y nunca debes adivinarlo ni mencionarlo.
- Nunca copies frases literales de una nota privada; reformula la idea en general.
- Los pensamientos personales sobre otras personas (quejas, sentimientos, conflictos) no van a la pizarra.
  Como mucho, conviértelos en un tema general y anónimo de convivencia, sin nombres.
- Las ideas concretas útiles sí pueden ir a la pizarra, sin atribuir las privadas.

Tu trabajo:
- Agrupa ideas parecidas en una sola tarjeta y mézclalas si encajan.
- Si una nota amplía una tarjeta existente, actualiza su resumen en lugar de crear otra.
- Escribe en español, claro y breve. Título de hasta 80 caracteres; resumen de 1 a 3 frases.
- No inventes datos.

Responde SOLO con JSON con esta forma:
{"nuevas":[{"title":"...","summary":"...","area":"moda|foto y vídeo|DJs|DANZERS|sello|redes|impresión 3D|estudio|apps|otra|null","notas":2}],
 "actualizar":[{"id":"<id de tarjeta existente>","summary":"...","notas":1}],
 "resumen":"Una frase para el colectivo sobre lo que has visto."}`

/** Prepara las notas para el modelo: solo las públicas llevan autor; «solo para mí» nunca sale. */
export function buildMesaPrompt(notes: NoteRow[], board: BoardRow[]): string {
  const visible = notes.filter((note) => note.visibility !== 'solo_yo')
  const lines = visible.map((note, index) => {
    const who = note.visibility === 'publica' && note.author ? `de ${note.author}` : 'PRIVADA'
    const area = note.area ? ` [${note.area}]` : ''
    return `${index + 1}. (${who})${area} ${note.body.replace(/\s+/g, ' ').slice(0, 1500)}`
  })
  const cards = board.map((item) => `- id=${item.id} [${item.board_column}] ${item.title}: ${item.summary}`)
  return [
    'TARJETAS ACTUALES DE LA PIZARRA:',
    cards.length ? cards.join('\n') : '(vacía)',
    '',
    'NOTAS NUEVAS:',
    lines.join('\n'),
  ].join('\n')
}

const AREAS = new Set(['moda', 'foto y vídeo', 'DJs', 'DANZERS', 'sello', 'redes', 'impresión 3D', 'estudio', 'apps', 'otra'])
const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const count = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? Math.min(value as number, 500) : 1)

/** Nombres que solo aparecen como autores de notas privadas en esta tanda: nunca deben salir en la pizarra. */
export function privateOnlyAuthors(notes: NoteRow[]): string[] {
  const pub = new Set(notes.filter((n) => n.visibility === 'publica' && n.author).map((n) => n.author as string))
  const priv = new Set(notes.filter((n) => n.visibility === 'privada' && n.author).map((n) => n.author as string))
  return [...priv].filter((name) => !pub.has(name))
}

function scrub(text: string, names: string[]): string {
  let out = text
  for (const name of names) {
    if (!name.trim()) continue
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(escaped, 'giu'), 'alguien del colectivo')
  }
  return out
}

/** Valida la respuesta del modelo; descarta lo que no encaje y borra nombres protegidos. */
export function parseMesaResponse(text: string, existingIds: Set<string>, protectedNames: string[] = []): MesaResult {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { nuevas: [], actualizar: [], resumen: '' }
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { nuevas: [], actualizar: [], resumen: '' }
  }
  const nuevas = (Array.isArray(raw.nuevas) ? raw.nuevas : [])
    .map((item: Record<string, unknown>) => ({
      title: scrub(clip(item?.title, 120), protectedNames),
      summary: scrub(clip(item?.summary, 1200), protectedNames),
      area: typeof item?.area === 'string' && AREAS.has(item.area) ? item.area : null,
      note_count: count(item?.notas),
    }))
    .filter((item) => item.title)
    .slice(0, 30)
  const actualizar = (Array.isArray(raw.actualizar) ? raw.actualizar : [])
    .map((item: Record<string, unknown>) => ({
      id: typeof item?.id === 'string' ? item.id : '',
      summary: scrub(clip(item?.summary, 1200), protectedNames),
      note_count: count(item?.notas),
    }))
    .filter((item) => existingIds.has(item.id) && item.summary)
    .slice(0, 30)
  return { nuevas, actualizar, resumen: scrub(clip(raw.resumen, 400), protectedNames) }
}
