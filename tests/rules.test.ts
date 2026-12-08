import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canLinkAnotherLogin, canReadNote, normalizeInviteCode, sanitizeAgentSettings,
  greetingFor, DEFAULT_AGENT_SETTINGS, MAX_LOGINS_PER_MEMBER, AREAS, VISIBILITY_LABEL, VISIBILITY_HELP,
} from '../src/domain/rules.ts'

test('como mucho dos formas de entrar por persona (D012)', () => {
  assert.equal(MAX_LOGINS_PER_MEMBER, 2)
  assert.equal(canLinkAnotherLogin(0), true)
  assert.equal(canLinkAnotherLogin(1), true)
  assert.equal(canLinkAnotherLogin(2), false)
  assert.equal(canLinkAnotherLogin(-1), false)
  assert.equal(canLinkAnotherLogin(1.5), false)
})

test('visibilidad de notas para personas (D009, D026)', () => {
  const author = { memberId: 'a', role: 'member' as const }
  const other = { memberId: 'b', role: 'member' as const }
  const vip = { memberId: 'v', role: 'vip' as const }
  for (const visibility of ['publica', 'privada', 'solo_yo'] as const) {
    assert.equal(canReadNote({ authorId: 'a', visibility }, author), true, `autor ve ${visibility}`)
  }
  assert.equal(canReadNote({ authorId: 'a', visibility: 'publica' }, other), true)
  assert.equal(canReadNote({ authorId: 'a', visibility: 'privada' }, other), false)
  assert.equal(canReadNote({ authorId: 'a', visibility: 'solo_yo' }, other), false)
  assert.equal(canReadNote({ authorId: 'a', visibility: 'publica' }, vip), false, 'los VIP no ven lo interno')
  assert.equal(canReadNote({ authorId: 'a', visibility: 'publica' }, null), false)
})

test('el agente de mesa lee públicas y privadas, nunca «solo para mí» (D026, D035)', () => {
  assert.equal(canReadNote({ authorId: 'a', visibility: 'publica' }, null, 'agente_mesa'), true)
  assert.equal(canReadNote({ authorId: 'a', visibility: 'privada' }, null, 'agente_mesa'), true)
  assert.equal(canReadNote({ authorId: 'a', visibility: 'solo_yo' }, null, 'agente_mesa'), false)
})

test('códigos de invitación', () => {
  assert.equal(normalizeInviteCode('ab12-cd34 ef56'), 'AB12CD34EF56')
  assert.equal(normalizeInviteCode('corto'), null)
  assert.equal(normalizeInviteCode('ÑÑÑÑÑÑÑÑ'), null)
  assert.equal(normalizeInviteCode('A'.repeat(17)), null)
})

test('la personalización se limpia y nunca rompe (D027)', () => {
  assert.deepEqual(sanitizeAgentSettings(null), DEFAULT_AGENT_SETTINGS)
  const clean = sanitizeAgentSettings({
    agentName: '  Bicho   raro  ', tone: 'hacker', humor: 7, length: 'largo', emojis: 'sí',
    greeting: 'x'.repeat(500), quietFrom: '25:00', quietTo: '08:30',
  })
  assert.equal(clean.agentName, 'Bicho raro')
  assert.equal(clean.tone, 'cercano')
  assert.equal(clean.humor, 1)
  assert.equal(clean.length, 'largo')
  assert.equal(clean.emojis, true)
  assert.equal(clean.greeting.length, 120)
  assert.equal(clean.quietFrom, '23:00')
  assert.equal(clean.quietTo, '08:30')
  assert.equal(sanitizeAgentSettings({ agentName: '   ' }).agentName, 'Yeppo')
})

test('saludo según el tono', () => {
  const base = sanitizeAgentSettings({})
  assert.equal(greetingFor(base, 'Cosa'), '¡Hola, Cosa!')
  assert.equal(greetingFor({ ...base, tone: 'gamberro', nickname: 'Jefe' }, 'Cosa'), '¿Qué pasa, Jefe? A liarla.')
  assert.equal(greetingFor({ ...base, greeting: 'Buenas, crack' }, 'Cosa'), 'Buenas, crack')
})

test('etiquetas y áreas válidas para la base de datos', () => {
  for (const area of AREAS) assert.ok(area.length <= 40, `área demasiado larga: ${area}`)
  assert.deepEqual(Object.keys(VISIBILITY_LABEL).sort(), ['privada', 'publica', 'solo_yo'])
  assert.ok(VISIBILITY_HELP.privada.includes('agente de mesa'), 'la ayuda de «privada» avisa de que la lee el agente de mesa (D035)')
})
