// Tareas guiadas (por ejemplo, conectar Instagram): pasos con texto y, si hace falta, un botón.

export type TaskStep = { title: string; text: string; url?: string; button?: string }

const clip = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** Solo enlaces https; cualquier otra cosa se descarta para no abrir esquemas raros. */
export function safeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

/** Limpia los pasos guardados en la base de datos. */
export function sanitizeSteps(input: unknown): TaskStep[] {
  if (!Array.isArray(input)) return []
  return input
    .map((raw) => {
      const step = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
      const url = safeUrl(step.url)
      return {
        title: clip(step.title, 120),
        text: clip(step.text, 1200),
        ...(url ? { url, button: clip(step.button, 40) || 'Abrir' } : {}),
      }
    })
    .filter((step) => step.title)
    .slice(0, 12)
}

/** Índices de pasos hechos, válidos y sin repetir. */
export function sanitizeDone(input: unknown, total: number): number[] {
  if (!Array.isArray(input)) return []
  return [...new Set(input.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < total))].sort((a, b) => a - b)
}

export function toggleStep(done: number[], index: number, total: number): number[] {
  const next = done.includes(index) ? done.filter((n) => n !== index) : [...done, index]
  return sanitizeDone(next, total)
}

export function isComplete(done: number[], total: number): boolean {
  return total > 0 && sanitizeDone(done, total).length === total
}
