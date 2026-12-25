// Edge Function: «Escuchar la reunión» (D076).
// - accion «trozo» (multipart): un trozo de audio → Whisper en Groq → texto guardado en la reunión.
// - accion «acta» (JSON): el agente lee todo lo escuchado y escribe el acta; las ideas van a la Mesa.
// Claves en los secretos del proyecto (GROQ_API_KEY, ANTHROPIC_API_KEY), nunca en el navegador ni en Git.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { ACTA_SYSTEM, actaPrompt, leerActa, limpiarTrozo, marcaReunion, notaParaMesa, notasActaMesa, puedeRehacerActa, tareasParaGuardar } from './logic.ts'

const MODEL = Deno.env.get('MESA_MODEL') ?? 'claude-haiku-5-5'
const WHISPER = Deno.env.get('WHISPER_MODEL') ?? 'whisper-large-v3-turbo'
const MAX_AUDIO = 24 * 1024 * 1024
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
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const tipo = req.headers.get('content-type') ?? ''
  if (tipo.includes('multipart/form-data')) {
    const form = await req.formData().catch(() => null)
    const meetingId = form?.get('meeting')
    const seq = Number(form?.get('seq'))
    const audio = form?.get('audio')
    if (typeof meetingId !== 'string' || !Number.isFinite(seq) || !(audio instanceof File)) return json({ error: 'datos' }, 400)
    if (audio.size < 1000) return json({ ok: true, texto: '' })
    if (audio.size > MAX_AUDIO) return json({ error: 'grande' }, 413)
    const { data: reunion } = await db.from('studio_meetings').select('id, status, ended_at').eq('id', meetingId).maybeSingle()
    if (!reunion) return json({ error: 'not_found' }, 404)
    if (reunion.status === 'cerrada' && reunion.ended_at && Date.now() - Date.parse(reunion.ended_at) > 3 * 3_600_000) return json({ error: 'cerrada' }, 409)
    const { count } = await db.from('studio_meeting_transcripts').select('id', { count: 'exact', head: true }).eq('meeting_id', meetingId)
    if ((count ?? 0) >= 600) return json({ error: 'limite' }, 429)

    const groq = Deno.env.get('GROQ_API_KEY')
    if (!groq) return json({ error: 'sin_clave_groq' }, 503)
    const envio = new FormData()
    const nombre = audio.type.includes('mp4') ? 'trozo.m4a' : audio.type.includes('ogg') ? 'trozo.ogg' : 'trozo.webm'
    envio.append('file', audio, nombre)
    envio.append('model', WHISPER)
    envio.append('language', 'es')
    envio.append('response_format', 'json')
    envio.append('temperature', '0')
    try {
      const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${groq}` }, body: envio })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) { console.error('groq', r.status, JSON.stringify(data).slice(0, 300)); return json({ error: 'whisper' }, 502) }
      const texto = limpiarTrozo(String((data as { text?: string }).text ?? ''))
      if (texto) {
        await db.from('studio_meeting_transcripts').upsert({ meeting_id: meetingId, member_id: memberId, seq: Math.trunc(seq), body: texto }, { onConflict: 'meeting_id,member_id,seq' })
      }
      return json({ ok: true, texto })
    } catch (error) {
      console.error('escuchar', String(error).slice(0, 300))
      return json({ error: 'whisper' }, 502)
    }
  }

  const body = await req.json().catch(() => ({}))
  if (body?.accion === 'mesa' && typeof body?.meeting === 'string') return await llevarAMesa(db, url, memberId as string, body.meeting)
  if (body?.accion !== 'acta' || typeof body?.meeting !== 'string') return json({ error: 'datos' }, 400)
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return json({ error: 'sin_clave' }, 503)
  const { data: reunion } = await db.from('studio_meetings').select('id, title, scheduled_at, ai_minutes_at').eq('id', body.meeting).maybeSingle()
  if (!reunion) return json({ error: 'not_found' }, 404)
  if (!puedeRehacerActa(reunion.ai_minutes_at)) return json({ error: 'reciente' }, 429)
  const { data: trozos } = await db.from('studio_meeting_transcripts').select('body').eq('meeting_id', reunion.id).order('seq').limit(2000)
  const textos = ((trozos ?? []) as { body: string }[]).map((t) => t.body)
  if (textos.join(' ').length < 60) return json({ error: 'poco' }, 400)
  const { data: miembros } = await db.from('studio_members').select('id, display_name').eq('active', true).neq('role', 'vip')
  const equipo = (miembros ?? []) as { id: string; display_name: string }[]
  // Al rehacer el acta se cambian sus tareas, menos las que alguien ya ha tocado o terminado (D086).
  const { data: previas } = await db.from('studio_shared_tasks').select('title, source, touched, done_at').eq('meeting_id', reunion.id)
  const seQuedan = ((previas ?? []) as { title: string; source: string; touched: boolean; done_at: string | null }[]).filter((t) => t.source !== 'acta' || t.touched || t.done_at).map((t) => t.title)
  const dia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(reunion.scheduled_at))
  const nombres = equipo.map((m) => m.display_name)

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        // Una reunión larga necesita sitio; solo se paga lo que de verdad escribe.
        max_tokens: 8000,
        system: [{ type: 'text', text: ACTA_SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: actaPrompt(reunion.title, nombres, textos, { dia, apuntadas: seQuedan }) }],
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`api ${response.status}`)
    const texto = (data.content ?? []).filter((p: { type: string }) => p.type === 'text').map((p: { text: string }) => p.text).join('').trim()
    const { acta: leida, ideas, tareas } = leerActa(texto)
    if (!leida) throw new Error(`vacia ${data.stop_reason ?? ''}`)
    const acta = data.stop_reason === 'max_tokens' ? `${leida}\n\n(El acta se ha quedado cortada por ser muy larga. El texto completo de la reunión sigue guardado.)` : leida
    const primera = !reunion.ai_minutes_at
    await db.from('studio_meetings').update({ ai_minutes: acta, ai_minutes_at: new Date().toISOString() }).eq('id', reunion.id)
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
    const nuevas = tareasParaGuardar(tareas, equipo, seQuedan, hoy)
    await db.from('studio_shared_tasks').delete().eq('meeting_id', reunion.id).eq('source', 'acta').eq('touched', false).is('done_at', null)
    if (nuevas.length) {
      const { error: sinTareas } = await db.from('studio_shared_tasks').insert(nuevas.map((t) => ({ ...t, meeting_id: reunion.id, source: 'acta', created_by: memberId })))
      if (sinTareas) console.error('tareas', sinTareas.message.slice(0, 200))
    }
    const nota = primera ? notaParaMesa(reunion.title, ideas) : null
    if (nota) await db.from('studio_notes').insert({ member_id: memberId, body: nota, visibility: 'publica' })
    return json({ ok: true, acta, ideas: ideas.length, tareas: nuevas.length })
  } catch (error) {
    console.error('acta', String(error).slice(0, 300))
    return json({ error: 'agente' }, 502)
  }
})

// Lleva el acta a la Mesa como nota pública y pide al agente de mesa que la revise ya.
// deno-lint-ignore no-explicit-any
async function llevarAMesa(db: any, url: string, memberId: string, meetingId: string): Promise<Response> {
  const { data: reunion } = await db.from('studio_meetings').select('id, title, scheduled_at, ai_minutes').eq('id', meetingId).maybeSingle()
  if (!reunion) return json({ error: 'not_found' }, 404)
  if (!reunion.ai_minutes) return json({ error: 'sin_acta' }, 400)
  const { count } = await db.from('studio_notes').select('id', { count: 'exact', head: true }).like('body', `%${marcaReunion(reunion.id)}%`).gt('created_at', new Date(Date.now() - 10 * 60_000).toISOString())
  if ((count ?? 0) > 0) return json({ ok: true, ya: true })
  const cuando = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(reunion.scheduled_at))
  const notas = notasActaMesa(reunion.title, cuando, reunion.ai_minutes, reunion.id)
  const { error } = await db.from('studio_notes').insert(notas.map((n) => ({ member_id: memberId, body: n, visibility: 'publica' })))
  if (error) return json({ error: 'guardar' }, 500)
  // Revisión de la Mesa ahora mismo, sin esperar a la de cada hora (con el secreto de la tarea horaria).
  const revisar = (async () => {
    try {
      const { data } = await db.rpc('studio_avisos_config')
      const cron = (data as { cron?: string } | null)?.cron
      if (cron) await fetch(`${url}/functions/v1/mesa-review`, { method: 'POST', headers: { 'x-cron-secret': cron, 'content-type': 'application/json' }, body: '{}' })
    } catch (e) { console.error('mesa', String(e).slice(0, 200)) }
  })()
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(revisar)
  return json({ ok: true, notas: notas.length })
}
