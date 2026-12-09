const env = import.meta.env as Record<string, string | boolean | undefined>

export type SupabaseConfig = { url: string; key: string }

/** Acepta solo una URL de Supabase y una clave publishable/anon; nunca una clave secreta. */
export function readSupabaseConfig(url: unknown, key: unknown, allowLocalhost = false): SupabaseConfig | null {
  if (typeof url !== 'string' || typeof key !== 'string' || !url.trim() || !key.trim()) return null
  try {
    const parsed = new URL(url.trim())
    const local = allowLocalhost && ['localhost', '127.0.0.1'].includes(parsed.hostname)
    const supabaseHost = parsed.protocol === 'https:' && /^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname)
    if (!local && !supabaseHost) return null
    const candidate = key.trim()
    if (!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(candidate)) return null
    return { url: parsed.origin, key: candidate }
  } catch {
    return null
  }
}

export const supabaseConfig = readSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, Boolean(env.DEV))

const appUrl = typeof env.VITE_DANZ_APP_URL === 'string' && env.VITE_DANZ_APP_URL.startsWith('https://')
  ? env.VITE_DANZ_APP_URL
  : 'https://danzcollectiveapp.vercel.app'
export const DANZ_APP_URL = appUrl

/** Enlace de iCloud del Atajo «Compartir con DANZ» (se configura en Vercel cuando exista). */
export const ATAJO_URL = typeof env.VITE_ATAJO_URL === 'string' && env.VITE_ATAJO_URL.startsWith('https://www.icloud.com/shortcuts/')
  ? env.VITE_ATAJO_URL
  : null

/** Clave pública de avisos (VAPID). Es pública por diseño; la privada vive solo en los secretos de Supabase. */
export const VAPID_PUBLIC_KEY = 'BKKIjgEHAAiFPxuGoPUDWp8dXpBz71AVXJk6JMjH4E6NnRzIXWGEYdsiGA98bMO6D8-h4C02v5X8hh_BktZEwDA'
