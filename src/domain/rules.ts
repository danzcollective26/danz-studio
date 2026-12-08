/**
 * Reglas de dominio puras (sin red ni navegador) para poder probarlas con node:test.
 * Las mismas reglas se imponen en la base de datos (RLS y funciones); esto es la
 * versión de la interfaz, nunca la única barrera.
 */

/** D012: una persona = una identidad; como mucho dos formas de entrar. */
export const MAX_LOGINS_PER_MEMBER = 2

export type Role = 'admin' | 'member' | 'vip'
export type Visibility = 'publica' | 'privada' | 'solo_yo'
export type Reader = 'persona' | 'agente_mesa'

export function canLinkAnotherLogin(currentLogins: number): boolean {
  return Number.isInteger(currentLogins) && currentLogins >= 0 && currentLogins < MAX_LOGINS_PER_MEMBER
}

/**
 * D009, D026 y D035: quién puede leer una nota.
 * - El autor siempre.
 * - Los miembros (no VIP) leen las públicas.
 * - El agente de mesa lee públicas y privadas, nunca «solo para mí».
 */
export function canReadNote(
  note: { authorId: string; visibility: Visibility },
  viewer: { memberId: string; role: Role } | null,
  reader: Reader = 'persona',
): boolean {
  if (reader === 'agente_mesa') return note.visibility !== 'solo_yo'
  if (!viewer) return false
  if (viewer.memberId === note.authorId) return true
  return note.visibility === 'publica' && viewer.role !== 'vip'
}

export const VISIBILITY_HELP: Record<Visibility, string> = {
  publica: 'La ven todos los miembros del colectivo.',
  privada: 'No la ve nadie del colectivo. El agente de mesa sí la lee para encontrar ideas útiles; nunca cuenta quién la escribió.',
  solo_yo: 'Solo para ti. Ni los miembros ni el agente de mesa la leen.',
}

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  publica: 'Pública',
  privada: 'Privada',
  solo_yo: 'Solo para mí',
}

/** D019: áreas del colectivo para clasificar notas e ideas. */
export const AREAS = ['moda', 'foto y vídeo', 'DJs', 'DANZERS', 'sello', 'redes', 'impresión 3D', 'estudio', 'apps', 'otra'] as const

/** Códigos de invitación: se aceptan con espacios o guiones y en minúsculas. */
export function normalizeInviteCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, '')
  return /^[A-Z0-9]{8,16}$/.test(code) ? code : null
}

/** D027: personalización del agente personal. */
export const TONES = ['cercano', 'directo', 'formal', 'gamberro'] as const
export const LENGTHS = ['corto', 'medio', 'largo'] as const
export type Tone = (typeof TONES)[number]
export type Length = (typeof LENGTHS)[number]

export type AgentSettings = {
  agentName: string
  tone: Tone
  humor: 0 | 1 | 2 | 3
  length: Length
  emojis: boolean
  nickname: string
  greeting: string
  quietFrom: string
  quietTo: string
}

export const DEFAULT_AGENT_SETTINGS: AgentSettings = {
  agentName: 'Yeppo',
  tone: 'cercano',
  humor: 1,
  length: 'corto',
  emojis: true,
  nickname: '',
  greeting: '',
  quietFrom: '23:00',
  quietTo: '09:00',
}

const clip = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

const time = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback

/** Limpia cualquier entrada (formulario o base de datos) y devuelve ajustes válidos. */
export function sanitizeAgentSettings(input: unknown): AgentSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const humor = Number(raw.humor)
  return {
    agentName: clip(raw.agentName, 30) || DEFAULT_AGENT_SETTINGS.agentName,
    tone: TONES.includes(raw.tone as Tone) ? (raw.tone as Tone) : DEFAULT_AGENT_SETTINGS.tone,
    humor: ([0, 1, 2, 3] as const).find((level) => level === humor) ?? DEFAULT_AGENT_SETTINGS.humor,
    length: LENGTHS.includes(raw.length as Length) ? (raw.length as Length) : DEFAULT_AGENT_SETTINGS.length,
    emojis: typeof raw.emojis === 'boolean' ? raw.emojis : DEFAULT_AGENT_SETTINGS.emojis,
    nickname: clip(raw.nickname, 30),
    greeting: clip(raw.greeting, 120),
    quietFrom: time(raw.quietFrom, DEFAULT_AGENT_SETTINGS.quietFrom),
    quietTo: time(raw.quietTo, DEFAULT_AGENT_SETTINGS.quietTo),
  }
}

/** Saludo de la pantalla de inicio según la personalización. */
export function greetingFor(settings: AgentSettings, displayName: string): string {
  if (settings.greeting) return settings.greeting
  const who = settings.nickname || displayName
  const base: Record<Tone, string> = {
    cercano: `¡Hola, ${who}!`,
    directo: `${who}, al lío.`,
    formal: `Buenos días, ${who}.`,
    gamberro: `¿Qué pasa, ${who}? A liarla.`,
  }
  return base[settings.tone]
}
