import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMesaPrompt, par, parseMesaResponse, privateOnlyAuthors, type NoteRow } from '../supabase/functions/mesa-review/logic.ts'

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
  assert.deepEqual(parseMesaResponse('sin json', new Set()), { nuevas: [], actualizar: [], relaciones: [], unir: [], resumen: '' })
  assert.deepEqual(parseMesaResponse('{roto', new Set()), { nuevas: [], actualizar: [], relaciones: [], unir: [], resumen: '' })
})

test('mesa: autor solo si firmó nota pública, y valoración acotada', () => {
  const text = JSON.stringify({
    nuevas: [
      { title: 'Barco', summary: 's', autor: 'León', valoracion: 5, veredicto: 'Muy buena', siguiente_paso: 'Pedir precio' },
      { title: 'Otra', summary: 's', autor: 'Mike', valoracion: 9 },
    ],
    actualizar: [], resumen: '',
  })
  const r = parseMesaResponse(text, new Set(), ['Mike'], ['León'])
  assert.equal(r.nuevas[0].author, 'León')
  assert.equal(r.nuevas[0].score, 5)
  assert.equal(r.nuevas[0].next_step, 'Pedir precio')
  assert.equal(r.nuevas[1].author, null)
  assert.equal(r.nuevas[1].score, null)
})

test('mesa: las tarjetas sin valorar se marcan en el prompt', () => {
  const p = buildMesaPrompt([], [{ id: 'a', title: 'T', summary: 'S', area: null, board_column: 'nuevas', score: null }])
  assert.match(p, /SIN VALORAR/)
  assert.match(p, /ninguna; valora solo/)
})

test('relaciona ideas (también las nuevas) y une repetidas sin inventar tarjetas', () => {
  const text = JSON.stringify({
    nuevas: [{ title: 'Fiesta en barco', summary: 'DANZERS flotante' }],
    actualizar: [],
    relaciones: [
      { a: 'x1', b: 'nueva:0', tipo: 'complementa', motivo: 'El barco puede ser la sesión' },
      { a: 'nueva:0', b: 'x1', tipo: 'parecida', motivo: 'repetida al revés' },
      { a: 'x1', b: 'nueva:5', tipo: 'parecida' },
      { a: 'x1', b: 'inventada', tipo: 'parecida' },
      { a: 'x1', b: 'x2', tipo: 'rara', motivo: 'Mike lo dijo' },
    ],
    unir: [{ queda: 'x1', sale: 'x2', motivo: 'Lo mismo' }, { queda: 'x2', sale: 'x3' }, { queda: 'x1', sale: 'nada' }],
  })
  const r = parseMesaResponse(text, new Set(['x1', 'x2', 'x3']), ['Mike'])
  assert.equal(r.relaciones.length, 2)
  assert.deepEqual(r.relaciones[0], { a: 'x1', b: 'nueva:0', kind: 'complementa', reason: 'El barco puede ser la sesión' })
  assert.equal(r.relaciones[1].kind, 'complementa')
  assert.equal(r.relaciones[1].reason, 'alguien del colectivo lo dijo')
  assert.deepEqual(r.unir, [{ queda: 'x1', sale: 'x2', reason: 'Lo mismo' }])
  assert.deepEqual(par('b', 'a'), ['a', 'b'])
})
