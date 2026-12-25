import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type Call = { id: string; started_by: string; kind: 'voz' | 'video'; topic: string | null; room: string; started_at: string; ended_at: string | null; studio_members: { display_name: string } | null }

const VIGENCIA = 3 * 3_600_000

/** Enlace a la sala de Jitsi: sin cuentas para entrar; voz o vídeo según el tipo. */
export function enlaceSala(call: Pick<Call, 'room' | 'kind'>, nombre: string) {
  const opciones = [
    `userInfo.displayName=${encodeURIComponent(JSON.stringify(nombre))}`,
    'config.prejoinConfig.enabled=false',
    ...(call.kind === 'voz' ? ['config.startWithVideoMuted=true', 'config.startAudioOnly=true'] : []),
  ]
  return `https://meet.jit.si/${encodeURIComponent(call.room)}#${opciones.join('&')}`
}

/** Llamadas abiertas en las últimas horas y sin colgar. */
export function useLlamadas() {
  const [abiertas, setAbiertas] = useState<Call[]>([])
  const cargar = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase
      .from('studio_calls')
      .select('id, started_by, kind, topic, room, started_at, ended_at, studio_members(display_name)')
      .is('ended_at', null)
      .gte('started_at', new Date(Date.now() - VIGENCIA).toISOString())
      .order('started_at', { ascending: false })
    setAbiertas((data ?? []) as unknown as Call[])
  }, [])
  useEffect(() => {
    void cargar()
    const t = window.setInterval(() => void cargar(), 30_000)
    return () => window.clearInterval(t)
  }, [cargar])
  return { abiertas, cargar }
}
