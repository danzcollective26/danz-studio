// Edge Function: el agente de mesa revisa las notas nuevas, ordena la pizarra y valora las ideas.
// La lanza un administrador desde la app o la tarea horaria de Supabase (con su secreto, D066).
// La clave de Claude vive en los secretos del proyecto (ANTHROPIC_API_KEY), nunca en el navegador ni en Git.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { MESA_SYSTEM, buildMesaPrompt, par, parseMesaResponse, privateOnlyAuthors, publicAuthors, type NoteRow, type BoardRow } from './logic.ts'

const MODEL = Deno.env.get('MESA_MODEL') ?? 'claude-haiku-5-5'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function mismoSecreto(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  // Quién la lanza: la tarea horaria (secreto en Vault) o un administrador.
  const secreto = req.headers.get('x-cron-secret') ?? ''
  if (secreto) {
    const { data } = await db.rpc('studio_avisos_config')
    if (!mismoSecreto(secreto, (data as { cron?: string } | null)?.cron ?? '')) return json({ error: 'forbidden' }, 403)
  } else {
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    })
    const { data: role } = await asUser.rpc('studio_current_role')
    if (role !== 'admin') return json({ error: 'forbidden' }, 403)
  }

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'sin_clave' }, 503)

  const { data: last } = await db.from('studio_agent_runs').select('started_at')
    .eq('kind', 'mesa').eq('status', 'ok').order('started_at', { ascending: false }).limit(1).maybeSingle()
  const since = last?.started_at ?? new Date(Date.now() - 30 * 86_400_000).toISOString()

  const { data: rows, error: notesError } = await db.from('studio_notes')
    .select('id, body, visibility, area, studio_members(display_name)')
    .neq('visibility', 'solo_yo').gt('created_at', since).order('created_at').limit(200)
  if (notesError) return json({ error: 'notas' }, 500)
  const notes: NoteRow[] = (rows ?? []).map((row: Record<string, unknown>) => ({
    id: row.id as string,
    body: row.body as string,
    visibility: row.visibility as NoteRow['visibility'],
    area: (row.area as string | null) ?? null,
    author: (row.studio_members as { display_name?: string } | null)?.display_name ?? null,
  }))

  const { data: boardRows } = await db.from('studio_board_items')
    .select('id, title, summary, area, board_column, score, linked_at').neq('board_column', 'aparcadas').limit(100)
  const board = (boardRows ?? []) as (BoardRow & { linked_at: string | null })[]
  const sinValorar = board.filter((item) => !item.score).length
  // Ideas propuestas a mano que aún no se han comparado con las demás (D069).
  const sinRelacionar = board.length > 1 ? board.filter((item) => !item.linked_at).length : 0
  // Sin notas nuevas ni ideas por valorar o relacionar no se gasta nada.
  if (notes.length === 0 && sinValorar === 0 && sinRelacionar === 0) return json({ ok: true, nuevas: 0, actualizadas: 0, resumen: 'No hay notas nuevas desde la última revisión.' })

  const { data: miembros } = await db.from('studio_members').select('id, display_name').eq('active', true)
  const idDe = new Map(((miembros ?? []) as { id: string; display_name: string }[]).map((m) => [m.display_name, m.id]))

  const { data: run } = await db.from('studio_agent_runs')
    .insert({ kind: 'mesa', model: MODEL, notes_read: notes.length }).select('id').single()

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 3500,
        system: [{ type: 'text', text: MESA_SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: buildMesaPrompt(notes, board) }],
      }),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(`api ${response.status}`)
    const text = (body.content ?? []).filter((part: { type: string }) => part.type === 'text').map((part: { text: string }) => part.text).join('')
    const result = parseMesaResponse(text, new Set(board.map((item) => item.id)), privateOnlyAuthors(notes), publicAuthors(notes))

    const ahora = new Date().toISOString()
    let nuevasIds: string[] = []
    if (result.nuevas.length) {
      const { data: insertadas } = await db.from('studio_board_items').insert(result.nuevas.map(({ author, ...item }) => ({
        ...item, origin: 'agente', author_id: author ? idDe.get(author) ?? null : null, analyzed_at: ahora, linked_at: ahora,
      }))).select('id')
      nuevasIds = ((insertadas ?? []) as { id: string }[]).map((r) => r.id)
    }
    for (const update of result.actualizar) {
      const current = board.find((item) => item.id === update.id)
      const cambios: Record<string, unknown> = { summary: update.summary, updated_at: new Date().toISOString() }
      if (update.score) Object.assign(cambios, { score: update.score, verdict: update.verdict, next_step: update.next_step, analyzed_at: new Date().toISOString() })
      // Si llegan notas nuevas sobre una idea, pasa a debate; una simple valoración no la mueve.
      if (notes.length && current?.board_column === 'nuevas' && current.score) cambios.board_column = 'debate'
      await db.from('studio_board_items').update(cambios).eq('id', update.id)
    }
    // Relaciones entre ideas y uniones de repetidas (D069).
    const real = (ref: string) => (ref.startsWith('nueva:') ? nuevasIds[Number(ref.slice(6))] ?? null : ref)
    const enlaces = new Map<string, { a_id: string; b_id: string; kind: string; reason: string | null }>()
    for (const r of result.relaciones) {
      const x = real(r.a); const y = real(r.b)
      if (!x || !y || x === y) continue
      const [a_id, b_id] = par(x, y)
      enlaces.set(`${a_id}|${b_id}`, { a_id, b_id, kind: r.kind, reason: r.reason })
    }
    let unidas = 0
    for (const u of result.unir) {
      const queda = board.find((i) => i.id === u.queda)
      const sale = board.find((i) => i.id === u.sale)
      if (!queda || !sale || sale.board_column === 'aceptadas') continue
      await db.from('studio_board_comments').update({ item_id: queda.id }).eq('item_id', sale.id)
      await db.from('studio_board_items').update({
        board_column: 'aparcadas', updated_at: ahora,
        verdict: `Unida con «${queda.title}»${u.reason ? `: ${u.reason}` : '.'}`.slice(0, 400),
      }).eq('id', sale.id)
      const [a_id, b_id] = par(queda.id, sale.id)
      enlaces.set(`${a_id}|${b_id}`, { a_id, b_id, kind: 'parecida', reason: `Unidas: eran casi la misma idea${u.reason ? ` (${u.reason})` : ''}`.slice(0, 200) })
      unidas += 1
    }
    if (enlaces.size) await db.from('studio_board_links').upsert([...enlaces.values()], { onConflict: 'a_id,b_id' })
    if (board.length) await db.from('studio_board_items').update({ linked_at: ahora }).in('id', board.map((i) => i.id))

    await db.from('studio_agent_runs').update({
      status: 'ok',
      finished_at: new Date().toISOString(),
      input_tokens: body.usage?.input_tokens ?? 0,
      output_tokens: body.usage?.output_tokens ?? 0,
    }).eq('id', run?.id)
    return json({ ok: true, nuevas: result.nuevas.length, actualizadas: result.actualizar.length, relacionadas: enlaces.size, unidas, resumen: result.resumen })
  } catch (error) {
    await db.from('studio_agent_runs').update({
      status: 'error', finished_at: new Date().toISOString(), error: String(error).slice(0, 500),
    }).eq('id', run?.id)
    return json({ error: 'agente' }, 502)
  }
})
