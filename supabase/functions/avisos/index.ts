// Edge Function: avisos en el móvil (Web Push). Cada uno elige qué le avisa (D070); la votación
// de fecha y la fecha fijada de una reunión llegan siempre a todos.
// - Un miembro puede pedir un aviso de prueba para su propio móvil.
// - La tarea diaria de Supabase (con su secreto) envía los recordatorios del día.
// Las claves VAPID y el secreto de la tarea diaria viven en Supabase Vault (nunca en Git);
// solo la clave de servicio puede leerlos, con la función studio_avisos_config().
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import * as webpush from 'jsr:@negrel/webpush@0.5.0'
import { avisoPrestamo, avisosBolo, avisosBolosPendientes, avisosComentario, avisosComunicado, avisosEstreno, avisosEvento, avisosLlamada, avisosMisiones, avisosPendientes, avisosReunion, avisosSemana, esLunes, avisosConfirmar, avisosReunionCita, avisosVotar, avisosLanzamiento, destinatariosLanzamiento, comunicadoAvisa, enSilencio, hoyMadrid, mismoSecreto, quiere, type Aviso, type Preferencias, type LanzamientoAviso, type MiembroAreas } from './logic.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

type Config = { vapid: string | null; cron: string | null }
let config: Promise<Config> | null = null
let servidor: Promise<webpush.ApplicationServer> | null = null

function leerConfig(db: ReturnType<typeof createClient>) {
  config ??= db.rpc('studio_avisos_config').then(({ data }) => (data ?? { vapid: null, cron: null }) as Config)
  return config
}

function appServer(vapid: string) {
  servidor ??= (async () => {
    const vapidKeys = await webpush.importVapidKeys(JSON.parse(vapid), { extractable: false })
    return await webpush.ApplicationServer.new({ contactInformation: 'https://danz-studio.vercel.app', vapidKeys })
  })()
  return servidor
}

type Fila = { id: string; member_id: string; endpoint: string; p256dh: string; auth: string }

type Ajustes = { quietFrom?: unknown; quietTo?: unknown }
async function leerAjustes(db: ReturnType<typeof createClient>, miembros: string[]) {
  const { data } = await db.from('studio_agent_settings').select('member_id, settings').in('member_id', miembros)
  return new Map(((data ?? []) as { member_id: string; settings: Ajustes }[]).map((f) => [f.member_id, f.settings]))
}

async function enviar(db: ReturnType<typeof createClient>, vapid: string, avisos: Aviso[]) {
  if (!avisos.length) return { enviados: 0, fallidos: 0 }
  const miembros = [...new Set(avisos.map((a) => a.member_id))]
  const [{ data }, { data: prefsFilas }, ajustes] = await Promise.all([
    db.from('studio_push_subscriptions').select('id, member_id, endpoint, p256dh, auth').in('member_id', miembros),
    db.from('studio_notify_prefs').select('member_id, prefs').in('member_id', miembros),
    leerAjustes(db, miembros),
  ])
  const subs = (data ?? []) as Fila[]
  const prefs = new Map(((prefsFilas ?? []) as { member_id: string; prefs: Preferencias }[]).map((p) => [p.member_id, p.prefs]))
  // Cada uno recibe solo lo que ha elegido (lo importante viene de serie).
  // En sus horas sin avisos no le llega nada (D083), salvo la prueba que pide él mismo.
  avisos = avisos.filter((a) => quiere(prefs.get(a.member_id), a.tag) && (a.tag === 'prueba' || !enSilencio(ajustes.get(a.member_id))))
  const server = await appServer(vapid)
  let enviados = 0
  let fallidos = 0
  for (const aviso of avisos) {
    for (const s of subs.filter((x) => x.member_id === aviso.member_id)) {
      try {
        const subscriber = server.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
        await subscriber.pushTextMessage(JSON.stringify({ title: aviso.title, body: aviso.body, url: aviso.url, tag: aviso.tag }), { ttl: 60 * 60 * 12 })
        enviados += 1
        await db.from('studio_push_subscriptions').update({ last_sent_at: new Date().toISOString() }).eq('id', s.id)
      } catch (error) {
        fallidos += 1
        // El navegador ya no existe o se desactivó: se borra la suscripción.
        if (error instanceof webpush.PushMessageError && error.isGone()) await db.from('studio_push_subscriptions').delete().eq('id', s.id)
        else console.error('aviso', String(error).slice(0, 200))
      }
    }
  }
  return { enviados, fallidos }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { vapid, cron } = await leerConfig(db)
  if (!vapid) { config = null; return json({ error: 'sin_claves' }, 503) }
  const body = await req.json().catch(() => ({}))

  // Tarea diaria: solo con el secreto guardado en Supabase.
  if (body?.accion === 'diario') {
    if (!mismoSecreto(req.headers.get('x-cron-secret') ?? '', cron ?? '')) return json({ error: 'forbidden' }, 403)
    const hoy = hoyMadrid()
    const [prestamos, reuniones, equipo, misiones, eventos, respuestas] = await Promise.all([
      db.from('studio_loans').select('member_id, due_on, studio_items(name)').is('returned_at', null),
      db.from('studio_meetings').select('title, scheduled_at, place, status, invitees').eq('status', 'preparada')
        .gte('scheduled_at', new Date(Date.now() - 2 * 3_600_000).toISOString()).lte('scheduled_at', new Date(Date.now() + 20 * 3_600_000).toISOString()),
      db.from('studio_members').select('id').eq('active', true).in('role', ['admin', 'member']),
      db.from('studio_tasks').select('member_id, title').is('completed_at', null).gte('created_at', new Date(Date.now() - 24 * 3_600_000).toISOString()),
      db.from('studio_events').select('id, title, starts_at, all_day, place')
        .gte('starts_at', new Date(Date.now() - 12 * 3_600_000).toISOString()).lte('starts_at', new Date(Date.now() + 24 * 3_600_000).toISOString()),
      db.from('studio_event_rsvps').select('event_id, member_id').eq('answer', 'no'),
    ])
    const avisos: Aviso[] = []
    for (const p of (prestamos.data ?? []) as { member_id: string; due_on: string; studio_items: { name?: string } | null }[]) {
      const aviso = avisoPrestamo({ member_id: p.member_id, due_on: p.due_on, item: p.studio_items?.name ?? 'material' }, hoy)
      if (aviso) avisos.push(aviso)
    }
    const ids = ((equipo.data ?? []) as { id: string }[]).map((m) => m.id)
    // Solo a los citados (D071); sin lista, a todo el colectivo.
    const deCitados = (invitees: string[] | null) => (invitees?.length ? ids.filter((m) => invitees.includes(m)) : ids)
    for (const r of (reuniones.data ?? []) as { title: string; scheduled_at: string; place: string | null; invitees: string[] | null }[]) {
      if (hoyMadrid(new Date(r.scheduled_at)) === hoy) avisos.push(...avisosReunion(r, deCitados(r.invitees)))
    }
    for (const e of (eventos.data ?? []) as { id: string; title: string; starts_at: string; all_day: boolean; place: string | null }[]) {
      if (hoyMadrid(new Date(e.starts_at)) !== hoy) continue
      const noVan = ((respuestas.data ?? []) as { event_id: string; member_id: string }[]).filter((r) => r.event_id === e.id).map((r) => r.member_id)
      avisos.push(...avisosEvento(e, ids, noVan))
    }
    // Misiones y tareas que te han encargado otros en las últimas 24 h, en un solo aviso.
    const { data: abiertas } = await db.from('studio_shared_tasks').select('title, owner_member_id, due_on, created_by, created_at').is('done_at', null)
    const tareas = (abiertas ?? []) as { title: string; owner_member_id: string | null; due_on: string | null; created_by: string | null; created_at: string }[]
    const encargadas = tareas.filter((t) => t.owner_member_id && t.owner_member_id !== t.created_by && Date.now() - Date.parse(t.created_at) < 24 * 3_600_000)
    avisos.push(...avisosMisiones([...(misiones.data ?? []) as { member_id: string; title: string }[], ...encargadas.map((t) => ({ member_id: t.owner_member_id as string, title: t.title }))]))
    // Los lunes, tu semana (D086).
    if (esLunes(hoy)) {
      const fin = new Date(Date.now() + 7 * 86_400_000).toISOString()
      const [{ data: re }, { data: ev }] = await Promise.all([
        db.from('studio_meetings').select('title, scheduled_at').eq('status', 'preparada').is('invitees', null).gte('scheduled_at', new Date().toISOString()).lte('scheduled_at', fin),
        db.from('studio_events').select('title, starts_at').gte('starts_at', new Date().toISOString()).lte('starts_at', fin),
      ])
      avisos.push(...avisosSemana(hoy, ids, tareas, [
        ...((re ?? []) as { title: string; scheduled_at: string }[]).map((r) => ({ title: r.title, dia: hoyMadrid(new Date(r.scheduled_at)) })),
        ...((ev ?? []) as { title: string; starts_at: string }[]).map((e) => ({ title: e.title, dia: hoyMadrid(new Date(e.starts_at)) })),
      ]))
    }
    // Lanzamientos del sello (D082): recordatorios elegidos en cada uno, a quien le salta.
    const [{ data: lanzamientos }, { data: conAreas }] = await Promise.all([
      db.from('studio_releases').select('id, title, artist, release_date, audience, audience_areas, audience_members, reminders, checklist')
        .not('release_date', 'is', null).gte('release_date', hoy).lte('release_date', new Date(Date.now() + 400 * 86_400_000).toISOString().slice(0, 10)),
      db.from('studio_members').select('id, areas').eq('active', true).in('role', ['admin', 'member']),
    ])
    for (const l of (lanzamientos ?? []) as LanzamientoAviso[]) {
      if (!l.reminders?.length) continue
      avisos.push(...avisosLanzamiento(l, hoy, destinatariosLanzamiento(l, (conAreas ?? []) as MiembroAreas[])))
    }
    // Comunicados con plazo en las próximas 30 h: recordatorio a quien no ha respondido (D064).
    const { data: conPlazo } = await db.from('studio_announcements').select('id, author_id, title, deadline, penalty, options')
      .is('penalized_at', null).gte('deadline', new Date().toISOString()).lte('deadline', new Date(Date.now() + 30 * 3_600_000).toISOString())
    for (const c of (conPlazo ?? []) as { id: string; author_id: string; title: string; deadline: string; penalty: boolean; options: string[] | null }[]) {
      const { data: lecturas } = await db.from('studio_announcement_reads').select('member_id, read_at, answer').eq('announcement_id', c.id)
      const hechos = new Set(((lecturas ?? []) as { member_id: string; read_at: string | null; answer: number | null }[])
        .filter((l) => (c.options ? l.answer != null : l.read_at != null)).map((l) => l.member_id))
      avisos.push(...avisosPendientes(c, ids.filter((m) => m !== c.author_id && !hechos.has(m))))
    }
    // Lo importante que llegó de noche, a quien estaba en sus horas sin avisos y aún no lo ha leído (D083).
    const ajustes = await leerAjustes(db, ids)
    const { data: deNoche } = await db.from('studio_announcements').select('id, author_id, title, body, important, options, deadline, created_at, studio_members!studio_announcements_author_id_fkey(display_name)')
      .gte('created_at', new Date(Date.now() - 24 * 3_600_000).toISOString())
    for (const c of (deNoche ?? []) as unknown as { id: string; author_id: string; title: string; body: string; important: boolean; options: string[] | null; deadline: string | null; created_at: string; studio_members: { display_name?: string } | null }[]) {
      if (!comunicadoAvisa(c)) continue
      const { data: leidos } = await db.from('studio_announcement_reads').select('member_id').eq('announcement_id', c.id)
      const ya = new Set(((leidos ?? []) as { member_id: string }[]).map((x) => x.member_id))
      const callados = ids.filter((m) => !ya.has(m) && enSilencio(ajustes.get(m), new Date(c.created_at)))
      avisos.push(...avisosComunicado({ id: c.id, title: c.title, body: c.body, important: c.important, autor: c.studio_members?.display_name ?? 'DANZ' }, callados, c.author_id))
    }
    // Reuniones votándose con fechas aún por llegar: recordatorio a quien no ha votado (D067).
    const { data: votando } = await db.from('studio_meetings').select('id, title, created_at, invitees').eq('status', 'propuesta')
    for (const r of (votando ?? []) as { id: string; title: string; created_at: string; invitees: string[] | null }[]) {
      // Recién propuesta: solo a quien no le llegó por estar en sus horas sin avisos.
      const reciente = Date.now() - Date.parse(r.created_at) < 12 * 3_600_000
      const [{ data: futuras }, { data: votos }] = await Promise.all([
        db.from('studio_meeting_options').select('id').eq('meeting_id', r.id).gte('starts_at', new Date().toISOString()).limit(1),
        db.from('studio_meeting_votes').select('member_id').eq('meeting_id', r.id),
      ])
      if (!futuras?.length) continue
      const votaron = new Set(((votos ?? []) as { member_id: string }[]).map((v) => v.member_id))
      avisos.push(...avisosVotar(r, deCitados(r.invitees).filter((m) => !votaron.has(m) && (!reciente || enSilencio(ajustes.get(m), new Date(r.created_at))))))
    }
    // Reuniones con fecha en los próximos 7 días: recordatorio a quien no ha confirmado asistencia (D070).
    const { data: conFecha } = await db.from('studio_meetings').select('id, title, scheduled_at, invitees').eq('status', 'preparada')
      .gte('scheduled_at', new Date().toISOString()).lte('scheduled_at', new Date(Date.now() + 7 * 86_400_000).toISOString())
    for (const r of (conFecha ?? []) as { id: string; title: string; scheduled_at: string; invitees: string[] | null }[]) {
      const { data: rs } = await db.from('studio_meeting_rsvps').select('member_id').eq('meeting_id', r.id)
      const ya = new Set(((rs ?? []) as { member_id: string }[]).map((x) => x.member_id))
      avisos.push(...avisosConfirmar(r, deCitados(r.invitees).filter((m) => !ya.has(m))))
    }
    // Estreno (D063): resumen de las últimas 24 h solo para administradores.
    const desde = new Date(Date.now() - 24 * 3_600_000).toISOString()
    const [admins, opiniones, logins, activos] = await Promise.all([
      db.from('studio_members').select('id').eq('active', true).eq('role', 'admin'),
      db.from('studio_feedback').select('kind').gte('created_at', desde),
      db.from('studio_member_logins').select('member_id'),
      db.from('studio_activity').select('member_id').gte('last_at', desde),
    ])
    const fb = (opiniones.data ?? []) as { kind: string }[]
    avisos.push(...avisosEstreno(((admins.data ?? []) as { id: string }[]).map((m) => m.id), {
      dentro: new Set(((logins.data ?? []) as { member_id: string }[]).map((l) => l.member_id)).size,
      total: ids.length,
      opiniones: fb.filter((f) => f.kind === 'opinion').length,
      fallos: fb.filter((f) => f.kind === 'error').length,
      activos: new Set(((activos.data ?? []) as { member_id: string }[]).map((a) => a.member_id)).size,
    }))
    // Bolos por venir sin decidir si salen en la app pública (D090).
    const { data: bolos } = await db.from('studio_events').select('title').eq('kind', 'bolo').is('public_reviewed_at', null)
      .gte('starts_at', new Date().toISOString()).order('starts_at').limit(50)
    avisos.push(...avisosBolosPendientes(((bolos ?? []) as { title: string }[]).map((b) => b.title), ((admins.data ?? []) as { id: string }[]).map((m) => m.id)))
    return json({ ok: true, avisos: avisos.length, ...(await enviar(db, vapid, avisos)) })
  }

  // Bolo nuevo llegado de Google: lo pide la función «calendario» con el secreto de la tarea.
  const avisarBolo = async (e: { id: string; title: string; starts_at: string; place: string | null; created_by: string | null }) => {
    const { data: admins } = await db.from('studio_members').select('id').eq('active', true).eq('role', 'admin')
    return await enviar(db, vapid, avisosBolo(e, ((admins ?? []) as { id: string }[]).map((m) => m.id), e.created_by))
  }
  const leerBolo = async (id: string) =>
    (await db.from('studio_events').select('id, title, starts_at, place, created_by, created_at, public_reviewed_at').eq('id', id).eq('kind', 'bolo').maybeSingle()).data
  if (body?.accion === 'bolo' && typeof body.id === 'string' && req.headers.get('x-cron-secret')) {
    if (!mismoSecreto(req.headers.get('x-cron-secret') ?? '', cron ?? '')) return json({ error: 'forbidden' }, 403)
    const e = await leerBolo(body.id)
    return e && !e.public_reviewed_at ? json({ ok: true, ...(await avisarBolo(e)) }) : json({ error: 'forbidden' }, 403)
  }

  // Aviso de prueba para el propio móvil.
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: memberId } = await asUser.rpc('studio_current_member')
  if (!memberId) return json({ error: 'forbidden' }, 403)

  // Comunicado recién enviado: solo su autor puede pedir que se avise, y solo en los 10 primeros minutos.
  if (body?.accion === 'comunicado' && typeof body.id === 'string') {
    const { data: c } = await db.from('studio_announcements').select('id, author_id, title, body, important, options, deadline, created_at, studio_members!studio_announcements_author_id_fkey(display_name)').eq('id', body.id).maybeSingle()
    if (!c || c.author_id !== memberId || Date.now() - Date.parse(c.created_at) > 10 * 60_000) return json({ error: 'forbidden' }, 403)
    const { data: equipo } = await db.from('studio_members').select('id').eq('active', true).in('role', ['admin', 'member'])
    const autor = (c.studio_members as { display_name?: string } | null)?.display_name ?? 'DANZ'
    // Los importantes (o con respuesta o plazo) llegan de serie; los normales, solo a quien los pide.
    const avisos = avisosComunicado({ id: c.id, title: c.title, body: c.body, important: c.important, autor, normal: !comunicadoAvisa(c) }, ((equipo ?? []) as { id: string }[]).map((m) => m.id), memberId)
    return json({ ok: true, ...(await enviar(db, vapid, avisos)) })
  }

  // Bolo recién apuntado en la app: solo quien lo apunta y en los 3 primeros minutos.
  if (body?.accion === 'bolo' && typeof body.id === 'string') {
    const e = await leerBolo(body.id)
    if (!e || e.created_by !== memberId || e.public_reviewed_at || Date.now() - Date.parse(e.created_at) > 3 * 60_000) return json({ error: 'forbidden' }, 403)
    return json({ ok: true, ...(await avisarBolo(e)) })
  }

  // Llamada recién abierta: solo quien la abre y en los 3 primeros minutos.
  if (body?.accion === 'llamada' && typeof body.id === 'string') {
    const { data: c } = await db.from('studio_calls').select('id, started_by, kind, topic, started_at, studio_members(display_name)').eq('id', body.id).maybeSingle()
    if (!c || c.started_by !== memberId || Date.now() - Date.parse(c.started_at) > 3 * 60_000) return json({ error: 'forbidden' }, 403)
    const { data: equipo } = await db.from('studio_members').select('id').eq('active', true).in('role', ['admin', 'member'])
    const autor = (c.studio_members as { display_name?: string } | null)?.display_name ?? 'Alguien'
    const avisos = avisosLlamada({ id: c.id, kind: c.kind as 'voz' | 'video', topic: c.topic, autor }, ((equipo ?? []) as { id: string }[]).map((m) => m.id), memberId)
    return json({ ok: true, ...(await enviar(db, vapid, avisos)) })
  }

  // Respuesta en el hilo de una idea: solo quien la escribe y en los 3 primeros minutos.
  if (body?.accion === 'comentario' && typeof body.id === 'string') {
    const { data: c } = await db.from('studio_board_comments').select('id, item_id, member_id, body, created_at, studio_members(display_name)').eq('id', body.id).maybeSingle()
    if (!c || c.member_id !== memberId || Date.now() - Date.parse(c.created_at) > 3 * 60_000) return json({ error: 'forbidden' }, 403)
    const [{ data: idea }, { data: otros }] = await Promise.all([
      db.from('studio_board_items').select('title, author_id').eq('id', c.item_id).maybeSingle(),
      db.from('studio_board_comments').select('member_id').eq('item_id', c.item_id).not('member_id', 'is', null),
    ])
    const destinatarios = [idea?.author_id, ...((otros ?? []) as { member_id: string }[]).map((o) => o.member_id)].filter(Boolean) as string[]
    const autor = (c.studio_members as { display_name?: string } | null)?.display_name ?? 'Alguien'
    const avisos = avisosComentario({ item_id: c.item_id, titulo: idea?.title ?? 'una idea', autor, texto: c.body }, destinatarios, memberId)
    return json({ ok: true, ...(await enviar(db, vapid, avisos)) })
  }

  // Reunión propuesta, fijada o empezada: solo quien lo ha hecho y en los 10 primeros minutos.
  if (body?.accion === 'reunion' && typeof body.id === 'string' && ['propuesta', 'fijada', 'empieza'].includes(body.tipo)) {
    const tipo = body.tipo as 'propuesta' | 'fijada' | 'empieza'
    const [{ data: r }, { data: rol }] = await Promise.all([
      db.from('studio_meetings').select('id, title, status, scheduled_at, created_at, created_by, fixed_at, started_at, started_by, invitees, studio_members!studio_meetings_created_by_fkey(display_name)').eq('id', body.id).maybeSingle(),
      asUser.rpc('studio_current_role'),
    ])
    const reciente = (iso: string | null) => Boolean(iso) && Date.now() - Date.parse(iso as string) < 10 * 60_000
    const permitido = r && (
      (tipo === 'propuesta' && r.status === 'propuesta' && r.created_by === memberId && reciente(r.created_at)) ||
      // Fijada o cambiada de fecha: solo quien la propuso o un admin (también al mover la fecha luego).
      (tipo === 'fijada' && r.status === 'preparada' && (r.created_by === memberId || rol === 'admin')) ||
      (tipo === 'empieza' && r.status === 'en_curso' && r.started_by === memberId && reciente(r.started_at))
    )
    if (!permitido) return json({ error: 'forbidden' }, 403)
    const { data: equipo } = await db.from('studio_members').select('id').eq('active', true).in('role', ['admin', 'member'])
    let destinatarios = ((equipo ?? []) as { id: string }[]).map((m) => m.id)
    // Solo los citados (D071); sin lista, todo el colectivo.
    const invitees = r.invitees as string[] | null
    if (invitees?.length) destinatarios = destinatarios.filter((m) => invitees.includes(m))
    if (tipo === 'empieza') {
      const { data: dentro } = await db.from('studio_meeting_presence').select('member_id').eq('meeting_id', r.id)
      const ya = new Set(((dentro ?? []) as { member_id: string }[]).map((p) => p.member_id))
      destinatarios = destinatarios.filter((m) => !ya.has(m))
    }
    const autor = (r.studio_members as { display_name?: string } | null)?.display_name ?? 'Alguien'
    const avisos = avisosReunionCita(tipo, { id: r.id, title: r.title, scheduled_at: r.scheduled_at, autor }, destinatarios, memberId)
    return json({ ok: true, ...(await enviar(db, vapid, avisos)) })
  }

  if (body?.accion !== 'probar') return json({ error: 'accion' }, 400)
  const resultado = await enviar(db, vapid, [{
    member_id: memberId, title: '¡Funciona! 🌼', body: 'Así te llegarán los avisos de DANZ Studio. En Yo eliges cuáles quieres.', url: '/', tag: 'prueba',
  }])
  return json({ ok: true, ...resultado })
})
