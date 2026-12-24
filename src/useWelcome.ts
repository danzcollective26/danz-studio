import { useCallback, useEffect, useState } from 'react'
import { sanitizeDone, sanitizeSteps, isComplete, type TaskStep } from './domain/tasks'
import { supabase } from './supabase'

export type Letter = { title: string; body: string; signature: string; seen_at: string | null; photo_data: string | null }
export type Task = { id: string; title: string; intro: string; steps: TaskStep[]; done: number[]; completed: boolean }

/** Carta de bienvenida y tareas guiadas del miembro. */
export function useWelcome(memberId: string | null) {
  const [letter, setLetter] = useState<Letter | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (!supabase || !memberId) return
    let alive = true
    void Promise.all([
      supabase.from('studio_welcome_letters').select('title, body, signature, seen_at, photo_data').eq('member_id', memberId).maybeSingle(),
      supabase.from('studio_tasks').select('id, title, intro, steps, done_steps').eq('member_id', memberId).order('sort'),
    ]).then(([letterResult, taskResult]) => {
      if (!alive) return
      setLoadedFor(memberId)
      const fallo = Boolean(letterResult.error || taskResult.error)
      setError(fallo)
      if (fallo) return
      setLetter((letterResult.data as Letter | null) ?? null)
      const rows = (taskResult.data ?? []) as { id: string; title: string; intro: string; steps: unknown; done_steps: unknown }[]
      setTasks(rows.map((row) => {
        const steps = sanitizeSteps(row.steps)
        const done = sanitizeDone(row.done_steps, steps.length)
        return { id: row.id, title: row.title, intro: row.intro, steps, done, completed: isComplete(done, steps.length) }
      }))
    })
    return () => {
      alive = false
    }
  }, [memberId, intento])
  const recargar = useCallback(() => setIntento((n) => n + 1), [])

  const markSeen = useCallback(async () => {
    if (!supabase || !memberId) return
    const seen = new Date().toISOString()
    setLetter((current) => (current ? { ...current, seen_at: seen } : current))
    await supabase.from('studio_welcome_letters').update({ seen_at: seen }).eq('member_id', memberId)
  }, [memberId])

  const saveProgress = useCallback(async (taskId: string, done: number[]) => {
    if (!supabase) return
    setTasks((current) => current.map((task) => {
      if (task.id !== taskId) return task
      const clean = sanitizeDone(done, task.steps.length)
      return { ...task, done: clean, completed: isComplete(clean, task.steps.length) }
    }))
    const task = tasks.find((item) => item.id === taskId)
    const total = task?.steps.length ?? 0
    const clean = sanitizeDone(done, total)
    await supabase.from('studio_tasks').update({
      done_steps: clean,
      completed_at: isComplete(clean, total) ? new Date().toISOString() : null,
    }).eq('id', taskId)
  }, [tasks])

  const loading = Boolean(supabase && memberId && loadedFor !== memberId)
  return { letter, tasks, loading, error, recargar, markSeen, saveProgress }
}
