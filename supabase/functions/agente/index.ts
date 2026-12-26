// Edge Function: el agente personal de cada miembro. Conversación privada, límite diario
// y contexto propio (sus notas, la pizarra común y sus misiones). La clave de Claude vive
// en los secretos del proyecto (ANTHROPIC_API_KEY), nunca en el navegador ni en Git.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { AGENTE_SYSTEM, LIMITE_DIARIO, contextoMiembro, extraerIdea, extraerPropuesta, inicioDiaMadrid, limpiarMensaje, recortarHistorial, reunionesDe } from './logic.ts'

const MODEL = Deno.env.get('AGENTE_MODEL') ?? 'claude-haiku-5-5'
const LIMITE = Number(Deno.env.get('AGENTE_LIMITE') ?? LIMITE_DIARIO)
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
  const mensaje = limpiarMensaje(body?.mensaje)
  if (!mensaje) return json({ error: 'vacio' }, 400)

  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const desde = inicioDiaMadrid(new Date()).toISOString()
  const { count } = await db.from('studio_agent_messages').select('id', { count: 'exact', head: true })
    .eq('member_id', memberId).eq('role', 'user').gte('created_at', desde)
  const usados = count ?? 0
  if (usados >= LIMITE) return json({ error: 'limite', restantes: 0 }, 429)

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'sin_clave', restantes: LIMITE - usados }, 503)

  const [miembro, ajustes, historial, notas, mesa, colectivo, misiones, prestamos, tareas, reuniones, material] = await Promise.all([
    db.from('studio_members').select('display_name').eq('id', memberId).single(),
    db.from('studio_agent_settings').select('settings').eq('member_id', memberId).maybeSingle(),
    db.from('studio_agent_messages').select('role, content').eq('member_id', memberId).order('created_at', { ascending: false }).limit(20),
    db.from('studio_notes').select('body, visibility, created_at').eq('member_id', memberId).order('created_at', { ascending: false }).limit(15),
    db.from('studio_board_items').select('title, summary, board_column').neq('board_column', 'aparcadas').order('updated_at', { ascending: false }).limit(15),
    db.from('studio_members').select('display_name, areas').eq('active', true).neq('role', 'vip'),
    db.from('studio_tasks').select('title').eq('member_id', memberId).is('completed_at', null),
    db.from('studio_loans').select('due_on, studio_items(name)').eq('member_id', memberId).is('returned_at', null),
    db.from('studio_shared_tasks').select('title, due_on').eq('owner_member_id', memberId).is('done_at', null).order('due_on', { nullsFirst: false }).limit(30),
    db.from('studio_meetings').select('title, scheduled_at, status, place, invitees').in('status', ['propuesta', 'preparada', 'en_curso']).gte('scheduled_at', new Date(Date.now() - 3 * 3_600_000).toISOString()).order('scheduled_at').limit(20),
    db.from('studio_items').select('id, name').eq('status', 'disponible').eq('consumable', false).order('name').limit(150),
  ])
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())

  const nombre = miembro.data?.display_name ?? 'colega'
  const contexto = contextoMiembro(nombre, ajustes.data?.settings ?? {}, notas.data ?? [], mesa.data ?? [], colectivo.data ?? [], (misiones.data ?? []).map((m: { title: string }) => m.title),
    (prestamos.data ?? []).map((p: { due_on: string; studio_items: { name?: string } | null }) => `${p.studio_items?.name ?? 'Material'} (hasta el ${p.due_on})`),
    // Si algo no se ha podido leer, no se le cuenta «no tienes nada».
    tareas.error || reuniones.error ? undefined : { hoy: new Date(), tareas: tareas.data ?? [], reuniones: reunionesDe(reuniones.data ?? [], memberId).slice(0, 10) },
    material.data ?? [])
  const previos = (historial.data ?? []).reverse().map((m: { role: 'user' | 'assistant'; content: string }) => ({ role: m.role, content: recortarHistorial(m.content) }))
  while (previos.length && previos[0].role !== 'user') previos.shift()

  const { data: propio, error: guardarError } = await db.from('studio_agent_messages')
    .insert({ member_id: memberId, role: 'user', content: mensaje }).select('id').single()
  if (guardarError) return json({ error: 'guardar' }, 500)

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: mensaje.length > 20000 ? 3000 : mensaje.length > 2000 ? 1800 : 800,
        system: [
          { type: 'text', text: AGENTE_SYSTEM, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: contexto },
        ],
        messages: [...previos, { role: 'user', content: mensaje }],
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`api ${response.status}`)
    const bruta = (data.content ?? []).filter((p: { type: string }) => p.type === 'text').map((p: { text: string }) => p.text).join('').trim()
    const extraida = extraerIdea(bruta)
    const idea = extraida.idea
    // Si solo propone una idea (sin texto), se responde igual; si no hay nada, se apunta el motivo.
    const conPropuesta = extraerPropuesta(extraida.texto, hoy, material.data ?? [])
    // Una sola ficha por respuesta: si hay idea, manda la idea.
    const propuesta = idea ? null : conPropuesta.propuesta
    const respuesta = conPropuesta.texto || (propuesta ? 'Te lo dejo preparado: revísalo y confírmalo.' : '') || (idea ? `Te propongo llevar esto a la Mesa: «${idea.title}».` : '')
    if (!respuesta) throw new Error(`vacia ${data.stop_reason ?? ''} ${(data.content ?? []).map((p: { type: string }) => p.type).join(',')} in=${data.usage?.input_tokens ?? 0} out=${data.usage?.output_tokens ?? 0}`)
    const { data: fila } = await db.from('studio_agent_messages').insert({
      member_id: memberId, role: 'assistant', content: respuesta.slice(0, 20000),
      input_tokens: data.usage?.input_tokens ?? 0, output_tokens: data.usage?.output_tokens ?? 0,
    }).select('id, created_at').single()
    return json({ ok: true, respuesta, idea, propuesta, id: fila?.id, restantes: LIMITE - usados - 1 })
  } catch (error) {
    console.error('agente', String(error).slice(0, 300))
    // Si Claude no responde, el mensaje no cuenta: se borra para que pueda reintentarlo.
    await db.from('studio_agent_messages').delete().eq('id', propio?.id)
    return json({ error: 'agente', restantes: LIMITE - usados }, 502)
  }
})
