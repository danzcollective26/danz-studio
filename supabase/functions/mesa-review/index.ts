// Edge Function: el agente de mesa revisa las notas nuevas y actualiza la pizarra.
// Solo la puede lanzar un administrador. La clave de Claude vive en los secretos
// del proyecto (ANTHROPIC_API_KEY), nunca en el navegador ni en Git.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { MESA_SYSTEM, buildMesaPrompt, parseMesaResponse, privateOnlyAuthors, type NoteRow, type BoardRow } from './logic.ts'

const MODEL = Deno.env.get('MESA_MODEL') ?? 'claude-haiku-5-5'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: role } = await asUser.rpc('studio_current_role')
  if (role !== 'admin') return json({ error: 'forbidden' }, 403)

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'sin_clave' }, 503)

  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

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
  if (notes.length === 0) return json({ ok: true, nuevas: 0, actualizadas: 0, resumen: 'No hay notas nuevas desde la última revisión.' })

  const { data: boardRows } = await db.from('studio_board_items')
    .select('id, title, summary, area, board_column').neq('board_column', 'aparcadas').limit(100)
  const board = (boardRows ?? []) as BoardRow[]

  const { data: run } = await db.from('studio_agent_runs')
    .insert({ kind: 'mesa', model: MODEL, notes_read: notes.length }).select('id').single()

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2500,
        system: [{ type: 'text', text: MESA_SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: buildMesaPrompt(notes, board) }],
      }),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(`api ${response.status}`)
    const text = (body.content ?? []).filter((part: { type: string }) => part.type === 'text').map((part: { text: string }) => part.text).join('')
    const result = parseMesaResponse(text, new Set(board.map((item) => item.id)), privateOnlyAuthors(notes))

    if (result.nuevas.length) await db.from('studio_board_items').insert(result.nuevas)
    for (const update of result.actualizar) {
      const current = board.find((item) => item.id === update.id)
      await db.from('studio_board_items').update({
        summary: update.summary,
        updated_at: new Date().toISOString(),
        board_column: current?.board_column === 'nuevas' ? 'debate' : current?.board_column,
      }).eq('id', update.id)
    }
    await db.from('studio_agent_runs').update({
      status: 'ok',
      finished_at: new Date().toISOString(),
      input_tokens: body.usage?.input_tokens ?? 0,
      output_tokens: body.usage?.output_tokens ?? 0,
    }).eq('id', run?.id)
    return json({ ok: true, nuevas: result.nuevas.length, actualizadas: result.actualizar.length, resumen: result.resumen })
  } catch (error) {
    await db.from('studio_agent_runs').update({
      status: 'error', finished_at: new Date().toISOString(), error: String(error).slice(0, 500),
    }).eq('id', run?.id)
    return json({ error: 'agente' }, 502)
  }
})
