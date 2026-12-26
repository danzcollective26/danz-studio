// Edge Function: entrega la copia semanal, ya cifrada, a un repositorio privado de GitHub (D093).
// No hay claves que guardar en GitHub: cada ejecución trae un pase firmado por GitHub y aquí se comprueba.
// Todo sale cerrado con la llave pública del administrador; ni GitHub ni esta función pueden abrirlo después.
// Acciones: «inventario» (qué adjuntos hay), «datos» (la base), «adjunto» (uno) y «fin» (apunta que ha terminado).
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.1.3'
import { AUDIENCIA, EMISOR, adjuntosDe, cerrar, llamadaValida } from './logic.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const binario = (body: Uint8Array<ArrayBuffer>) => new Response(body, { headers: { 'Content-Type': 'application/octet-stream' } })
const firmas = createRemoteJWKSet(new URL(`${EMISOR}/.well-known/jwks`))

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const pase = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '')
  let datos: Record<string, unknown>
  try {
    datos = (await jwtVerify(pase, firmas, { issuer: EMISOR, audience: AUDIENCIA, algorithms: ['RS256'] })).payload
  } catch { return json({ error: 'forbidden' }, 403) }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: ajustes, error } = await db.from('studio_offsite_backup').select('public_key, repository_id').single()
  if (error) return json({ error: 'leer' }, 500)
  if (!llamadaValida(datos, ajustes.repository_id)) return json({ error: 'forbidden' }, 403)
  if (!ajustes.public_key) return json({ error: 'sin_llave' }, 409)
  const body = await req.json().catch(() => ({}))

  if (body?.accion === 'datos') {
    const { data, error: fallo } = await db.rpc('studio_offsite_data')
    if (fallo || !data) return json({ error: 'leer' }, 500)
    return binario(await cerrar(new TextEncoder().encode(JSON.stringify(data)), { nombre: 'datos.json', tipo: 'application/json' }, ajustes.public_key))
  }
  if (body?.accion === 'inventario' || body?.accion === 'adjunto') {
    const { data: notas, error: fallo } = await db.from('studio_notes').select('attachments').eq('visibility', 'publica').neq('attachments', '[]').limit(5000)
    if (fallo) return json({ error: 'leer' }, 500)
    const rutas = adjuntosDe(notas)
    if (body.accion === 'inventario') return json({ adjuntos: rutas })
    // Solo se entrega lo que está en el inventario: nunca el adjunto de una nota privada.
    if (!rutas.includes(body.ruta)) return json({ error: 'no_esta' }, 404)
    const { data: archivo, error: bajar } = await db.storage.from('studio-adjuntos').download(body.ruta)
    if (bajar || !archivo) {
      const estado = Number((bajar as { status?: number; originalError?: { status?: number } } | null)?.originalError?.status ?? (bajar as { status?: number } | null)?.status)
      return estado === 404 || estado === 400 ? json({ error: 'no_esta' }, 404) : json({ error: 'leer' }, 500)
    }
    return binario(await cerrar(new Uint8Array(await archivo.arrayBuffer()), { nombre: `adjuntos/${body.ruta}`, tipo: archivo.type }, ajustes.public_key))
  }
  if (body?.accion === 'fin') {
    const archivos = Number(body.archivos), bytes = Number(body.bytes)
    if (!Number.isSafeInteger(archivos) || archivos < 1 || !Number.isSafeInteger(bytes) || bytes < 1) return json({ error: 'datos' }, 400)
    const { error: fallo } = await db.from('studio_offsite_backup').update({ last_at: new Date().toISOString(), last_files: archivos, last_bytes: bytes }).eq('id', true)
    return fallo ? json({ error: 'guardar' }, 500) : json({ ok: true })
  }
  return json({ error: 'accion' }, 400)
})
