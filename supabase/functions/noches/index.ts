// Edge Function: envía a DANZ Collective App la lista completa de bolos publicados (D090).
// La llaman la app (al publicar, cambiar o borrar un bolo) y una tarea cada 10 minutos con su secreto.
// Repetirla no hace daño: la otra app deja las noches igual que esta lista.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { mismoSecreto } from '../avisos/logic.ts'
import { envioNoches, MAX_BOLOS, type BoloPublicado } from './logic.ts'

const URL_NOCHES = 'https://ttgehdknhnrxtddxpknc.supabase.co/functions/v1/studio-nights'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const secreto = req.headers.get('x-cron-secret')
  if (secreto) {
    const { data } = await db.rpc('studio_avisos_config')
    if (!mismoSecreto(secreto, (data as { cron?: string } | null)?.cron ?? '')) return json({ error: 'forbidden' }, 403)
  } else {
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false },
    })
    const { data: delEquipo } = await asUser.rpc('studio_is_crew')
    if (delEquipo !== true) return json({ error: 'forbidden' }, 403)
  }

  const { data: token } = await db.rpc('studio_noches_token')
  if (typeof token !== 'string' || !token) return json({ error: 'sin_clave' }, 503)
  const { data, error } = await db.from('studio_events').select('id, title, starts_at, ends_at, place, all_day')
    .eq('kind', 'bolo').not('public_at', 'is', null).order('starts_at', { ascending: false }).limit(MAX_BOLOS)
  // Sin lista fiable no se envía nada: una lista vacía por error ocultaría todas las noches.
  if (error || !data) return json({ error: 'leer' }, 500)
  try {
    const r = await fetch(URL_NOCHES, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-studio-token': token },
      body: JSON.stringify(envioNoches(data as BoloPublicado[])), signal: AbortSignal.timeout(15_000),
    })
    if (!r.ok) { console.error('noches', r.status); return json({ error: 'noches' }, 502) }
    return json({ ok: true, publicados: data.length })
  } catch (e) { console.error('noches', String(e).slice(0, 200)); return json({ error: 'noches' }, 502) }
})
