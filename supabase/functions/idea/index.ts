// Edge Function: «Darle una vuelta» a una idea de la Mesa (D066). Cualquier miembro puede pedirlo;
// el análisis queda en el hilo de la idea como mensaje del agente.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { IDEA_SYSTEM, ideaPrompt, puedeAnalizar } from './logic.ts'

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
  const [{ data: memberId }, { data: role }] = await Promise.all([asUser.rpc('studio_current_member'), asUser.rpc('studio_current_role')])
  if (!memberId || (role !== 'admin' && role !== 'member')) return json({ error: 'forbidden' }, 403)

  const body = await req.json().catch(() => ({}))
  if (typeof body?.id !== 'string') return json({ error: 'id' }, 400)
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'sin_clave' }, 503)

  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: item } = await db.from('studio_board_items').select('id, title, summary, area, verdict, studio_members!studio_board_items_author_id_fkey(display_name)').eq('id', body.id).maybeSingle()
  if (!item) return json({ error: 'not_found' }, 404)
  const { data: ultimo } = await db.from('studio_board_comments').select('created_at').eq('item_id', item.id).eq('kind', 'analisis')
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!puedeAnalizar(ultimo?.created_at ?? null)) return json({ error: 'reciente' }, 429)

  const { data: hilo } = await db.from('studio_board_comments').select('body, kind, studio_members(display_name)').eq('item_id', item.id).order('created_at').limit(60)
  const comentarios = ((hilo ?? []) as { body: string; kind: string; studio_members: { display_name?: string } | null }[])
    .map((c) => ({ who: c.kind === 'analisis' ? 'Agente' : c.studio_members?.display_name ?? 'Alguien', body: c.body }))
  const autor = (item.studio_members as { display_name?: string } | null)?.display_name ?? null

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 900,
        system: [{ type: 'text', text: IDEA_SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: ideaPrompt({ title: item.title, summary: item.summary, area: item.area, verdict: item.verdict, author: autor }, comentarios) }],
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`api ${response.status}`)
    const texto = (data.content ?? []).filter((p: { type: string }) => p.type === 'text').map((p: { text: string }) => p.text).join('').trim()
    if (!texto) throw new Error('vacia')
    const { data: fila } = await db.from('studio_board_comments')
      .insert({ item_id: item.id, member_id: null, kind: 'analisis', body: texto.slice(0, 4000) }).select('id').single()
    await db.from('studio_board_items').update({ analyzed_at: new Date().toISOString() }).eq('id', item.id)
    return json({ ok: true, id: fila?.id })
  } catch (error) {
    console.error('idea', String(error).slice(0, 300))
    return json({ error: 'agente' }, 502)
  }
})
