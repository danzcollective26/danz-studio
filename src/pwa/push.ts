// Avisos en el móvil (Web Push). En iPhone solo funcionan con la app instalada en la pantalla de inicio.
import { supabase } from '../supabase'
import { VAPID_PUBLIC_KEY } from '../config'
import { isIos, isStandalone } from './install'

export type EstadoAvisos = 'no_disponible' | 'instalar_primero' | 'bloqueados' | 'apagados' | 'activos'

export function pushDisponible(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function claveBytes(base64url: string): Uint8Array {
  const relleno = '='.repeat((4 - (base64url.length % 4)) % 4)
  const binario = atob((base64url + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binario, (c) => c.charCodeAt(0))
}

async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.ready)
}

export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (isIos() && !isStandalone()) return 'instalar_primero'
  if (!pushDisponible()) return 'no_disponible'
  if (Notification.permission === 'denied') return 'bloqueados'
  const reg = await registro()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'activos' : 'apagados'
}

/** Pide permiso (tiene que ser tras un toque) y registra este móvil. */
export async function activarAvisos(): Promise<EstadoAvisos> {
  if (!supabase || !pushDisponible()) return 'no_disponible'
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') return permiso === 'denied' ? 'bloqueados' : 'apagados'
  const reg = await registro()
  if (!reg) return 'no_disponible'
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(VAPID_PUBLIC_KEY) as BufferSource }))
  const datos = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  if (!datos.endpoint || !datos.keys?.p256dh || !datos.keys.auth) return 'apagados'
  const { error } = await supabase.rpc('studio_push_subscribe', {
    p_endpoint: datos.endpoint, p_p256dh: datos.keys.p256dh, p_auth: datos.keys.auth, p_user_agent: navigator.userAgent.slice(0, 300),
  })
  if (error) throw error
  return 'activos'
}

export async function desactivarAvisos(): Promise<EstadoAvisos> {
  const reg = await registro()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    if (supabase) await supabase.from('studio_push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  }
  return 'apagados'
}

export async function probarAvisos(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.functions.invoke('avisos', { method: 'POST', body: { accion: 'probar' } })
  return !error && Number(data?.enviados) > 0
}
