// Edge Function: recibe lo que se comparte desde el Atajo de iPhone «Compartir con DANZ».
// Se autentica con el código personal del miembro (no con sesión), por eso verify_jwt = false.
// La nota se guarda como PRIVADA: el autor decide después en la app si la hace pública.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import { acceptFile, attachmentPath, guessType, safeFileName, sharedText } from './share.ts'

const MAX_POR_HORA = 60
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  let token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  let texto = ''
  const archivos: File[] = []
  try {
    const type = req.headers.get('content-type') ?? ''
    if (type.includes('multipart/form-data')) {
      const form = await req.formData()
      token ||= String(form.get('token') ?? '').trim()
      texto = sharedText(String(form.get('titulo') ?? ''), String(form.get('texto') ?? ''), String(form.get('url') ?? ''))
      for (const value of form.getAll('archivo')) if (value instanceof File) archivos.push(value)
    } else {
      const body = await req.json()
      token ||= String(body?.token ?? '').trim()
      texto = sharedText(body?.titulo, body?.texto, body?.url)
    }
  } catch {
    return json({ error: 'formato' }, 400)
  }
  if (!/^danz_[a-f0-9]{64}$/.test(token)) return json({ error: 'codigo' }, 401)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: owner } = await db.from('studio_capture_tokens').select('member_id, studio_members(active, role)')
    .eq('token_hash', await sha256(token)).maybeSingle()
  const member = owner?.studio_members as { active?: boolean; role?: string } | null
  if (!owner || !member?.active || !['admin', 'member'].includes(member.role ?? '')) return json({ error: 'codigo' }, 401)

  const haceUnaHora = new Date(Date.now() - 3_600_000).toISOString()
  const { count } = await db.from('studio_notes').select('id', { count: 'exact', head: true })
    .eq('member_id', owner.member_id).gt('created_at', haceUnaHora)
  if ((count ?? 0) >= MAX_POR_HORA) return json({ error: 'demasiado' }, 429)

  const validos = archivos.filter(acceptFile).slice(0, 5)
  if (!texto && validos.length === 0) return json({ error: 'vacio' }, 400)

  const noteId = crypto.randomUUID()
  const paths = validos.map((file, i) => attachmentPath(owner.member_id, noteId, safeFileName(file.name, i)))
  const { error } = await db.from('studio_notes').insert({
    id: noteId,
    member_id: owner.member_id,
    body: texto || (validos.some((f) => guessType(f).startsWith('audio/')) ? 'Audio compartido' : 'Adjunto compartido'),
    visibility: 'privada',
    attachments: paths,
  })
  if (error) return json({ error: 'guardar' }, 500)

  let fallidos = 0
  for (const [i, file] of validos.entries()) {
    const { error: upError } = await db.storage.from('studio-adjuntos').upload(paths[i], file, { contentType: guessType(file), upsert: false })
    if (upError) fallidos += 1
  }
  await db.from('studio_capture_tokens').update({ last_used_at: new Date().toISOString() }).eq('member_id', owner.member_id)
  return json({ ok: true, mensaje: fallidos ? 'Guardado en DANZ, pero algún archivo no se subió.' : 'Guardado en DANZ ✓' })
})
