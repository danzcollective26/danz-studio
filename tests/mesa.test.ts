import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMesaPrompt, parseMesaResponse, privateOnlyAuthors, type NoteRow } from '../supabase/functions/mesa-review/logic.ts'

const notes: NoteRow[] = [
  { id: '1', body: 'Camisetas con la flor bordada', visibility: 'publica', area: 'moda', author: 'Roncero' },
  { id: '2', body: 'Me molesta que León deje cables por medio', visibility: 'privada', area: null, author: 'Mike' },
  { id: '3', body: 'Mi diario personal', visibility: 'solo_yo', area: null, author: 'Cosa' },
]

test('el prompt nunca incluye notas «solo para mí» ni autores de privadas (D035)', () => {
  const prompt = buildMesaPrompt(notes, [])
  assert.ok(prompt.includes('de Roncero'))
  assert.ok(prompt.includes('(PRIVADA)'))
  assert.ok(!prompt.includes('Mike'), 'el autor de una privada no se envía')
  assert.ok(!prompt.includes('diario personal'), '«solo para mí» no se envía')
})

test('nombres que solo firman privadas se protegen', () => {
  assert.deepEqual(privateOnlyAuthors(notes), ['Mike'])
})

test('la respuesta del modelo se valida y se limpia', () => {
  const text = 'Aquí va: {"nuevas":[{"title":"Camisetas bordadas","summary":"Idea de Mike y Roncero","area":"moda","notas":2},{"title":""},{"title":"Sin área","area":"inventada"}],"actualizar":[{"id":"x1","summary":"ok"},{"id":"nope","summary":"descartar"}],"resumen":"Hola"} fin'
  const result = parseMesaResponse(text, new Set(['x1']), ['Mike'])
  assert.equal(result.nuevas.length, 2)
  assert.equal(result.nuevas[0].summary, 'Idea de alguien del colectivo y Roncero')
  assert.equal(result.nuevas[1].area, null)
  assert.deepEqual(result.actualizar.map((u) => u.id), ['x1'])
  assert.equal(result.resumen, 'Hola')
})

test('una respuesta rota no escribe nada', () => {
  assert.deepEqual(parseMesaResponse('sin json', new Set()), { nuevas: [], actualizar: [], resumen: '' })
  assert.deepEqual(parseMesaResponse('{roto', new Set()), { nuevas: [], actualizar: [], resumen: '' })
})
