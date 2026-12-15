// Contenido compartido desde otras apps (WhatsApp, Instagram, galería…).

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
const ACCEPTED = /^(audio|image|video)\//

/** Une título, texto y enlace compartidos en un solo texto, sin repetir. */
export function sharedText(title?: string | null, text?: string | null, url?: string | null): string {
  const parts: string[] = []
  for (const piece of [title, text, url]) {
    const clean = (piece ?? '').trim()
    if (clean && !parts.some((part) => part.includes(clean))) parts.push(clean)
  }
  return parts.join('\n').slice(0, 30000)
}

export type FileLike = { name: string; type: string; size: number }

/** WhatsApp envía las notas de voz como .opus a veces sin tipo; se deduce por la extensión. */
export function guessType(file: FileLike): string {
  if (file.type) return file.type
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  const map: Record<string, string> = {
    opus: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
    mp4: 'video/mp4', mov: 'video/quicktime',
  }
  return map[ext] ?? ''
}

export function acceptFile(file: FileLike): boolean {
  return ACCEPTED.test(guessType(file)) && file.size > 0 && file.size <= MAX_ATTACHMENT_BYTES
}

/** Nombre seguro para guardar: sin rutas ni caracteres raros. */
export function safeFileName(name: string, index: number): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-80)
  return `${index}-${clean || 'adjunto'}`
}

export function attachmentPath(memberId: string, noteId: string, fileName: string): string {
  return `${memberId}/${noteId}/${fileName}`
}

export function kindOf(path: string): 'audio' | 'imagen' | 'video' | 'archivo' {
  const ext = path.toLowerCase().split('.').pop() ?? ''
  if (['opus', 'ogg', 'm4a', 'mp3', 'aac', 'wav', 'webm'].includes(ext)) return 'audio'
  if (['jpg', 'jpeg', 'png', 'webp', 'heic', 'gif'].includes(ext)) return 'imagen'
  if (['mp4', 'mov'].includes(ext)) return 'video'
  return 'archivo'
}
