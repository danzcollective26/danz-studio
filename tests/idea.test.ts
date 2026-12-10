import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ideaPrompt, puedeAnalizar } from '../supabase/functions/idea/logic.ts'

test('idea: el prompt lleva autor, valoración e hilo', () => {
  const p = ideaPrompt({ title: 'Barco', summary: 'Fiesta flotante', area: 'DANZERS', verdict: 'Viable', author: 'León' }, [{ who: 'Tomy', body: 'Me apunto' }])
  assert.match(p, /propuesta por León/)
  assert.match(p, /VALORACIÓN PREVIA: Viable/)
  assert.match(p, /- Tomy: Me apunto/)
})

test('idea: una vuelta cada 6 horas', () => {
  const ahora = Date.parse('2026-12-10T12:00:00Z')
  assert.equal(puedeAnalizar(null, ahora), true)
  assert.equal(puedeAnalizar('2026-12-10T08:00:00Z', ahora), false)
  assert.equal(puedeAnalizar('2026-12-10T05:00:00Z', ahora), true)
})
