// Edge Function: sincroniza los lanzamientos del sello con el Google Calendar del colectivo (D081).
// La llama un Apps Script de la cuenta del sello (danzinrecords@gmail.com) cada 10 minutos, con la clave
// CALENDARIO_TOKEN (secreto del proyecto; la crea el propio script y nunca pasa por Git ni por el chat).
// Acciones: «estado» (lanzamientos para Google), «vincular» (apunta el evento creado o actualizado),
// «desde_google» (cambios hechos en Google: fecha, título, evento nuevo o borrado).
// Los bolos de la Agenda (D090) van al calendario «DANZ Bolos» con «bolos», «vincular_bolo» y «bolo_desde_google».
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { descripcionEvento, fechaValida, invitados, leerBolo, leerTitulo, mismoSecreto, sinFinInventado, tituloEvento, type Cuenta, type Lanzamiento } from './logic.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const CAMPOS = 'id, title, artist, kind, stage, catalog_no, release_date, notes, updated_at, gcal_event_id, gcal_synced_at, gcal_off, audience, audience_areas, audience_members'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const clave = Deno.env.get('CALENDARIO_TOKEN') ?? ''
  if (!clave) return json({ error: 'sin_clave' }, 503)
  if (!mismoSecreto(req.headers.get('x-calendario-token') ?? '', clave)) return json({ error: 'forbidden' }, 403)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const body = await req.json().catch(() => ({}))

  if (body?.accion === 'estado') {
    const desde = new Date(Date.now() - 180 * 86_400_000).toISOString().slice(0, 10)
    const { data, error } = await db.from('studio_releases').select(CAMPOS)
      .or(`release_date.gte.${desde},gcal_event_id.not.is.null`).order('release_date').limit(500)
    if (error) return json({ error: 'leer' }, 500)
    // Cuentas de Google del colectivo (D082): se les comparte el calendario y se invitan si el lanzamiento es para ellas.
    const [{ data: correos }, { data: miembros }] = await Promise.all([
      db.from('studio_google_accounts').select('member_id, email'),
      db.from('studio_members').select('id, areas').eq('active', true).in('role', ['admin', 'member']),
    ])
    const areasDe = new Map(((miembros ?? []) as { id: string; areas: string[] | null }[]).map((m) => [m.id, m.areas]))
    const cuentas: Cuenta[] = ((correos ?? []) as { member_id: string; email: string }[])
      .filter((c) => areasDe.has(c.member_id)).map((c) => ({ ...c, areas: areasDe.get(c.member_id) ?? [] }))
    const lanzamientos = ((data ?? []) as Lanzamiento[]).map((l) => ({
      ...l, titulo_evento: tituloEvento(l.artist, l.title), descripcion_evento: descripcionEvento(l), invitados: invitados(l, cuentas),
    }))
    return json({ ok: true, ahora: new Date().toISOString(), lanzamientos, cuentas: cuentas.map((c) => c.email) })
  }

  if (body?.accion === 'vincular') {
    if (typeof body.id !== 'string') return json({ error: 'datos' }, 400)
    const cambios: Record<string, unknown> = { gcal_synced_at: new Date().toISOString() }
    if (typeof body.gcal_event_id === 'string') cambios.gcal_event_id = body.gcal_event_id.slice(0, 300)
    const { error } = await db.from('studio_releases').update(cambios).eq('id', body.id)
    return error ? json({ error: 'guardar' }, 500) : json({ ok: true })
  }

  if (body?.accion === 'desde_google') {
    const eventId = typeof body.gcal_event_id === 'string' ? body.gcal_event_id.slice(0, 300) : null
    if (!eventId) return json({ error: 'datos' }, 400)
    const ahora = new Date().toISOString()
    const { data: actual } = typeof body.id === 'string'
      ? await db.from('studio_releases').select('id, artist').eq('id', body.id).maybeSingle()
      : await db.from('studio_releases').select('id, artist').eq('gcal_event_id', eventId).maybeSingle()
    if (body.borrado === true) {
      // Borrado en Google: el lanzamiento sigue en la app, solo deja de salir en el calendario.
      if (actual) await db.from('studio_releases').update({ gcal_event_id: null, gcal_off: true, gcal_synced_at: ahora }).eq('id', actual.id)
      return json({ ok: true })
    }
    const fecha = fechaValida(body.fecha)
    const { artist, title } = leerTitulo(String(body.titulo ?? ''), actual?.artist ?? 'DANZ')
    if (actual) {
      const cambios: Record<string, unknown> = { title, artist, gcal_event_id: eventId, gcal_synced_at: ahora, updated_at: ahora }
      if (fecha) cambios.release_date = fecha
      const { error } = await db.from('studio_releases').update(cambios).eq('id', actual.id)
      return error ? json({ error: 'guardar' }, 500) : json({ ok: true, id: actual.id })
    }
    const { data: nuevo, error } = await db.from('studio_releases').insert({
      title, artist, release_date: fecha, stage: 'idea', gcal_event_id: eventId, gcal_synced_at: ahora, updated_at: ahora,
      notes: 'Creado desde el Google Calendar del colectivo.',
    }).select('id').single()
    return error ? json({ error: 'guardar' }, 500) : json({ ok: true, id: nuevo?.id, nuevo: true })
  }

  // ——— Bolos de la Agenda ↔ calendario «DANZ Bolos» (D090) ———
  if (body?.accion === 'bolos') {
    const desde = new Date(Date.now() - 90 * 86_400_000).toISOString()
    const { data, error } = await db.from('studio_events').select('id, title, starts_at, ends_at, all_day, place, updated_at, gcal_event_id, gcal_synced_at, gcal_off')
      .eq('kind', 'bolo').or(`starts_at.gte.${desde},gcal_event_id.not.is.null`).order('starts_at', { ascending: false }).limit(1000)
    return error ? json({ error: 'leer' }, 500) : json({ ok: true, bolos: data ?? [] })
  }

  if (body?.accion === 'vincular_bolo') {
    if (typeof body.id !== 'string' || typeof body.gcal_event_id !== 'string') return json({ error: 'datos' }, 400)
    const { error } = await db.from('studio_events').update({ gcal_event_id: body.gcal_event_id.slice(0, 300), gcal_synced_at: new Date().toISOString() }).eq('id', body.id)
    return error ? json({ error: 'guardar' }, 500) : json({ ok: true })
  }

  if (body?.accion === 'bolo_desde_google') {
    const eventId = typeof body.gcal_event_id === 'string' ? body.gcal_event_id.slice(0, 300) : null
    if (!eventId) return json({ error: 'datos' }, 400)
    const ahora = new Date().toISOString()
    const buscar = db.from('studio_events').select('id, public_at, ends_at')
    const { data: actual, error: fallo } = await (typeof body.id === 'string' ? buscar.eq('id', body.id) : buscar.eq('gcal_event_id', eventId)).maybeSingle()
    if (fallo) return json({ error: 'leer' }, 500)

    // Un aviso que falla no puede romper la sincronización: queda el recordatorio diario.
    const avisar = async (id: string) => {
      try {
        const { data } = await db.rpc('studio_avisos_config')
        await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/avisos`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cron-secret': (data as { cron?: string } | null)?.cron ?? '' },
          body: JSON.stringify({ accion: 'bolo', id }), signal: AbortSignal.timeout(10_000),
        })
      } catch (e) { console.error('avisar bolo', String(e).slice(0, 200)) }
    }

    if (body.borrado === true) {
      if (!actual) return json({ ok: true })
      // Borrado en Google: sigue en la Agenda, pero si era público se oculta y vuelve a pedir visto bueno.
      const { error } = await db.from('studio_events').update({
        gcal_event_id: null, gcal_off: true, gcal_synced_at: ahora, ...(actual.public_at ? { public_at: null, public_reviewed_at: null } : {}),
      }).eq('id', actual.id)
      if (error) return json({ error: 'guardar' }, 500)
      if (actual.public_at) await avisar(actual.id)
      return json({ ok: true })
    }

    const bolo = leerBolo(body)
    if (!bolo) return json({ error: 'datos' }, 400)
    const fila = { ...bolo, gcal_event_id: eventId, gcal_synced_at: ahora, updated_at: ahora }
    if (actual) {
      const { error } = await db.from('studio_events').update({ ...fila, ...sinFinInventado(bolo, actual.ends_at) }).eq('id', actual.id)
      return error ? json({ error: 'guardar' }, 500) : json({ ok: true, id: actual.id })
    }
    // Quien lo crea en Google figura como autor si puso ese correo en «Yo».
    const correo = typeof body.creador === 'string' ? body.creador.trim().toLowerCase() : ''
    const { data: cuenta } = correo ? await db.from('studio_google_accounts').select('member_id').eq('email', correo).limit(1).maybeSingle() : { data: null }
    const { data: nuevo, error } = await db.from('studio_events').insert({ ...fila, kind: 'bolo', created_by: cuenta?.member_id ?? null }).select('id').single()
    if (error || !nuevo) return json({ error: 'guardar' }, 500)
    await avisar(nuevo.id)
    return json({ ok: true, id: nuevo.id, nuevo: true })
  }

  return json({ error: 'accion' }, 400)
})
