// Copia semanal fuera de Supabase (D093): cifrado y comprobaciones, sin red. Se prueba en tests/copia.test.ts.
// Lo usan la función (cierra), la app (crea la llave) y scripts/abrir-copia.mjs (abre).
export type Archivo = { nombre: string; tipo: string }
export type LlavePublica = { kty: string; n: string; e: string }

export const AUDIENCIA = 'danz-studio-copia'
export const EMISOR = 'https://token.actions.githubusercontent.com'
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' } as const
const MARCA = new TextEncoder().encode('DANZCOPIA1')

function unir(...partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const todo = new Uint8Array(partes.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of partes) { todo.set(p, i); i += p.length }
  return todo
}

/** Crea la pareja de llaves en el móvil. La privada solo la tiene quien guarda el archivo. */
export async function crearLlaves(): Promise<{ publica: LlavePublica; privada: JsonWebKey }> {
  const par = await crypto.subtle.generateKey({ ...RSA, modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt'])
  const [publica, privada] = await Promise.all([crypto.subtle.exportKey('jwk', par.publicKey), crypto.subtle.exportKey('jwk', par.privateKey)])
  return { publica: { kty: 'RSA', n: publica.n!, e: publica.e! }, privada }
}

/**
 * Cierra un archivo con la llave pública: marca, clave de un solo uso cerrada con RSA, iv y contenido (AES-GCM).
 * El nombre va dentro, cifrado: por fuera no se ve ni qué es.
 */
export async function cerrar(contenido: Uint8Array, archivo: Archivo, publica: LlavePublica): Promise<Uint8Array<ArrayBuffer>> {
  const rsa = await crypto.subtle.importKey('jwk', { ...publica, alg: 'RSA-OAEP-256', ext: true }, RSA, false, ['encrypt'])
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const cruda = await crypto.subtle.exportKey('raw', aes)
  const sobre = new Uint8Array(await crypto.subtle.encrypt(RSA, rsa, cruda))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const dentro = unir(new TextEncoder().encode(`${JSON.stringify(archivo)}\n`), contenido)
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: MARCA }, aes, dentro))
  return unir(MARCA, new Uint8Array([sobre.length >> 8, sobre.length & 255]), sobre, iv, cifrado)
}

/** Abre un archivo con la llave privada. Si se ha tocado o la llave es otra, falla. */
export async function abrir(datos: Uint8Array, privada: JsonWebKey): Promise<{ archivo: Archivo; contenido: Uint8Array }> {
  if (MARCA.some((b, i) => datos[i] !== b)) throw new Error('no es una copia de DANZ Studio')
  let i = MARCA.length
  const largo = datos[i] * 256 + datos[i + 1]
  i += 2
  const rsa = await crypto.subtle.importKey('jwk', privada, RSA, false, ['decrypt'])
  const cruda = await crypto.subtle.decrypt(RSA, rsa, datos.slice(i, i + largo))
  i += largo
  const aes = await crypto.subtle.importKey('raw', cruda, 'AES-GCM', false, ['decrypt'])
  const dentro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: datos.slice(i, i + 12), additionalData: MARCA }, aes, datos.slice(i + 12)))
  const corte = dentro.indexOf(10)
  return { archivo: JSON.parse(new TextDecoder().decode(dentro.slice(0, corte))) as Archivo, contenido: dentro.slice(corte + 1) }
}

/**
 * Quién llama: GitHub firma cada ejecución. Solo vale el repositorio privado apuntado en la base, desde su
 * rama principal y por el programador o a mano (nunca por una propuesta de cambios).
 */
export function llamadaValida(datos: Record<string, unknown>, repositorio: string | null): boolean {
  return Boolean(repositorio)
    && String(datos.repository_id ?? '') === repositorio
    && datos.repository_visibility === 'private'
    && datos.ref === 'refs/heads/main'
    && (datos.event_name === 'schedule' || datos.event_name === 'workflow_dispatch')
}

/** Los adjuntos de las notas «Para todos», sin repetir. */
export function adjuntosDe(notas: { attachments: unknown }[]): string[] {
  return [...new Set(notas.flatMap((n) => (Array.isArray(n.attachments) ? n.attachments.filter((a): a is string => typeof a === 'string') : [])))]
}
