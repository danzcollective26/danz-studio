import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actaPrompt, leerActa, limpiarTrozo, notaParaMesa, puedeRehacerActa } from '../supabase/functions/escuchar/logic.ts'

test('escuchar: quita las frases que Whisper se inventa con silencio', () => {
  assert.equal(limpiarTrozo('Subtítulos realizados por la comunidad de Amara.org'), '')
  assert.equal(limpiarTrozo('  Gracias.  '), '')
  assert.equal(limpiarTrozo('Vale, entonces el sábado montamos el estand a las diez.'), 'Vale, entonces el sábado montamos el estand a las diez.')
})

test('escuchar: lee el acta en JSON y, si no, usa el texto', () => {
  const r = leerActa('Aquí va: {"acta": "RESUMEN\\n- Hablamos del bolo", "ideas": ["Hacer merch del bolo", 3, "ok"]}')
  assert.equal(r.acta, 'RESUMEN\n- Hablamos del bolo')
  assert.deepEqual(r.ideas, ['Hacer merch del bolo'])
  assert.deepEqual(leerActa('Acta sin formato'), { acta: 'Acta sin formato', ideas: [] })
})

test('escuchar: la nota para la Mesa solo sale si hay ideas', () => {
  assert.equal(notaParaMesa('Lunes', []), null)
  assert.match(notaParaMesa('Lunes', ['Una idea']) ?? '', /«Lunes»[\s\S]*- Una idea/)
})

test('escuchar: el prompt lleva título, nombres y transcripción; rehacer espera 2 minutos', () => {
  const p = actaPrompt('Reunión', ['León', 'Cosa'], ['hola', 'adiós'])
  assert.match(p, /León, Cosa/)
  assert.match(p, /hola\nadiós/)
  const ahora = Date.parse('2026-12-14T19:00:00Z')
  assert.equal(puedeRehacerActa(null, ahora), true)
  assert.equal(puedeRehacerActa('2026-12-14T18:59:00Z', ahora), false)
  assert.equal(puedeRehacerActa('2026-12-14T18:55:00Z', ahora), true)
})
