import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_AGENT_SETTINGS, sanitizeAgentSettings, type AgentSettings } from './domain/rules'
import { supabase } from './supabase'

/** Lee y guarda la personalización del agente personal del miembro. */
export function useAgentSettings(memberId: string) {
  const [settings, setSettings] = useState<AgentSettings>(DEFAULT_AGENT_SETTINGS)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase
      .from('studio_agent_settings')
      .select('settings')
      .eq('member_id', memberId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return
        setSettings(sanitizeAgentSettings((data as { settings?: unknown } | null)?.settings))
        setReady(true)
      })
    return () => {
      alive = false
    }
  }, [memberId])

  const save = useCallback(async (next: AgentSettings): Promise<boolean> => {
    if (!supabase) return false
    const clean = sanitizeAgentSettings(next)
    const { error } = await supabase
      .from('studio_agent_settings')
      .upsert({ member_id: memberId, settings: clean, updated_at: new Date().toISOString() })
    if (!error) setSettings(clean)
    return !error
  }, [memberId])

  return { settings, ready, save }
}
