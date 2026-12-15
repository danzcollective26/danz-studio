// Lógica pura del agente de mesa (sin red), probada con node:test.

export type NoteRow = {
  id: string
  body: string
  visibility: 'publica' | 'privada' | 'solo_yo'
  area: string | null
  author: string | null
}
export type BoardRow = { id: string; title: string; summary: string; area: string | null; board_column: string; score?: number | null }
export type Valoracion = { score: number | null; verdict: string | null; next_step: string | null }
export type NewItem = { title: string; summary: string; area: string | null; note_count: number; author: string | null } & Valoracion
export type Update = { id: string; summary: string; note_count: number } & Valoracion
export type Relacion = { a: string; b: string; kind: 'parecida' | 'complementa' | 'depende'; reason: string | null }
export type Union = { queda: string; sale: string; reason: string | null }
export type MesaResult = { nuevas: NewItem[]; actualizar: Update[]; relaciones: Relacion[]; unir: Union[]; resumen: string }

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
- Si una idea viene de una sola nota PÚBLICA, pon su autor en "autor" (exactamente como aparece). Si mezcla varias personas o alguna privada, "autor": null.
- Valora cada idea nueva y cada tarjeta marcada SIN VALORAR, con honestidad y cariño: "valoracion" de 1 (floja o poco viable) a 5 (muy buena y realista para un colectivo de amigos con poco presupuesto), "veredicto" en una o dos frases (por qué, lo mejor y el riesgo principal) y "siguiente_paso": una acción pequeña y concreta.
- Relaciona ideas entre sí (las de la pizarra y las nuevas): "parecida" si tratan lo mismo, "complementa" si juntas suman, "depende" si una necesita a la otra. Solo relaciones claras y útiles, como mucho 10, con un motivo corto. Para una idea nueva usa "nueva:0", "nueva:1"… según su orden en "nuevas".
- Si dos tarjetas de la pizarra son casi la misma idea, únelas en "unir": "queda" la más completa o con más apoyo y "sale" la repetida (como mucho 3; nunca saques una de [aceptadas]).
- No inventes datos.

Responde SOLO con JSON con esta forma:
{"nuevas":[{"title":"...","summary":"...","area":"moda|foto y vídeo|DJs|DANZERS|sello|redes|impresión 3D|estudio|apps|otra|null","notas":2,"autor":"León|null","valoracion":4,"veredicto":"...","siguiente_paso":"..."}],
 "actualizar":[{"id":"<id de tarjeta existente>","summary":"...","notas":1,"valoracion":4,"veredicto":"...","siguiente_paso":"..."}],
 "relaciones":[{"a":"<id o nueva:0>","b":"<id o nueva:1>","tipo":"parecida|complementa|depende","motivo":"..."}],
 "unir":[{"queda":"<id>","sale":"<id>","motivo":"..."}],
 "resumen":"Una frase para el colectivo sobre lo que has visto."}`

/** Prepara las notas para el modelo: solo las públicas llevan autor; «solo para mí» nunca sale. */
export function buildMesaPrompt(notes: NoteRow[], board: BoardRow[]): string {
  const visible = notes.filter((note) => note.visibility !== 'solo_yo')
  const lines = visible.map((note, index) => {
    const who = note.visibility === 'publica' && note.author ? `de ${note.author}` : 'PRIVADA'
    const area = note.area ? ` [${note.area}]` : ''
    return `${index + 1}. (${who})${area} ${note.body.replace(/\s+/g, ' ').slice(0, 12000)}`
  })
  const cards = board.map((item) => `- id=${item.id} [${item.board_column}]${item.score ? '' : ' SIN VALORAR'} ${item.title}: ${(item.summary ?? '').replace(/\s+/g, ' ').slice(0, 800)}`)
  return [
    'TARJETAS ACTUALES DE LA PIZARRA:',
    cards.length ? cards.join('\n') : '(vacía)',
    '',
    'NOTAS NUEVAS:',
    lines.length ? lines.join('\n') : '(ninguna; valora solo las tarjetas SIN VALORAR)',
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

function valoracion(item: Record<string, unknown>, names: string[]): Valoracion {
  const n = Number(item?.valoracion)
  const verdict = scrub(clip(item?.veredicto, 400), names)
  const next = scrub(clip(item?.siguiente_paso, 240), names)
  return { score: Number.isInteger(n) && n >= 1 && n <= 5 ? n : null, verdict: verdict || null, next_step: next || null }
}

/** Valida la respuesta del modelo; descarta lo que no encaje y borra nombres protegidos.
 *  El autor solo se acepta si es alguien que firmó una nota pública en esta tanda. */
export function parseMesaResponse(text: string, existingIds: Set<string>, protectedNames: string[] = [], publicAuthors: string[] = []): MesaResult {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  const vacio: MesaResult = { nuevas: [], actualizar: [], relaciones: [], unir: [], resumen: '' }
  if (start < 0 || end <= start) return vacio
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text.slice(start, end + 1))
  } catch {
    return vacio
  }
  const nuevas = (Array.isArray(raw.nuevas) ? raw.nuevas : [])
    .map((item: Record<string, unknown>) => ({
      title: scrub(clip(item?.title, 120), protectedNames),
      summary: scrub(clip(item?.summary, 1200), protectedNames),
      area: typeof item?.area === 'string' && AREAS.has(item.area) ? item.area : null,
      note_count: count(item?.notas),
      author: typeof item?.autor === 'string' && publicAuthors.includes(item.autor) ? item.autor : null,
      ...valoracion(item, protectedNames),
    }))
    .filter((item) => item.title)
    .slice(0, 30)
  const actualizar = (Array.isArray(raw.actualizar) ? raw.actualizar : [])
    .map((item: Record<string, unknown>) => ({
      id: typeof item?.id === 'string' ? item.id : '',
      summary: scrub(clip(item?.summary, 1200), protectedNames),
      note_count: count(item?.notas),
      ...valoracion(item, protectedNames),
    }))
    .filter((item) => existingIds.has(item.id) && item.summary)
    .slice(0, 30)
  // Referencias válidas: tarjetas existentes o «nueva:N» dentro de las nuevas aceptadas.
  const valida = (ref: unknown) => typeof ref === 'string' && (existingIds.has(ref) || (/^nueva:\d+$/.test(ref) && Number(ref.slice(6)) < nuevas.length))
  const vistos = new Set<string>()
  const relaciones = (Array.isArray(raw.relaciones) ? raw.relaciones : [])
    .map((r: Record<string, unknown>) => ({
      a: r?.a as string, b: r?.b as string,
      kind: (['parecida', 'complementa', 'depende'].includes(r?.tipo as string) ? r.tipo : 'complementa') as Relacion['kind'],
      reason: scrub(clip(r?.motivo, 200), protectedNames) || null,
    }))
    .filter((r) => {
      if (!valida(r.a) || !valida(r.b) || r.a === r.b) return false
      const clave = [r.a, r.b].sort().join('|')
      if (vistos.has(clave)) return false
      vistos.add(clave)
      return true
    })
    .slice(0, 15)
  const salen = new Set<string>()
  const unir = (Array.isArray(raw.unir) ? raw.unir : [])
    .map((u: Record<string, unknown>) => ({ queda: u?.queda as string, sale: u?.sale as string, reason: scrub(clip(u?.motivo, 200), protectedNames) || null }))
    .filter((u) => {
      if (!existingIds.has(u.queda) || !existingIds.has(u.sale) || u.queda === u.sale || salen.has(u.sale) || salen.has(u.queda)) return false
      salen.add(u.sale)
      return true
    })
    .slice(0, 3)
  return { nuevas, actualizar, relaciones, unir, resumen: scrub(clip(raw.resumen, 400), protectedNames) }
}

/** Par ordenado para guardar una relación una sola vez (a < b). */
export const par = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x])

/** Autores que firmaron alguna nota pública en esta tanda. */
export function publicAuthors(notes: NoteRow[]): string[] {
  return [...new Set(notes.filter((n) => n.visibility === 'publica' && n.author).map((n) => n.author as string))]
}
