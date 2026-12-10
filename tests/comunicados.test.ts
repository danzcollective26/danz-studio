import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estadoDe, haceCuanto, recuentoRespuestas, resumenLectura, textoPlazo, type Lectura } from '../src/domain/comunicados.ts'

const lecturas: Lectura[] = [
  { announcement_id: 'c', member_id: 'b', opened_at: '2026-12-09T10:00:00Z', read_at: null },
  { announcement_id: 'c', member_id: 'd', opened_at: '2026-12-09T10:00:00Z', read_at: '2026-12-09T10:01:00Z' },
  { announcement_id: 'c', member_id: 'a', opened_at: '2026-12-09T10:00:00Z', read_at: '2026-12-09T10:01:00Z' },
]

test('estado por persona: enviado, abierto y leído', () => {
  assert.equal(estadoDe(lecturas, 'c', 'b'), 'abierto')
  assert.equal(estadoDe(lecturas, 'c', 'd'), 'leido')
  assert.equal(estadoDe(lecturas, 'c', 'e'), 'enviado')
  assert.equal(estadoDe(lecturas, 'otro', 'd'), 'enviado')
})

test('el recuento no cuenta al autor', () => {
  assert.deepEqual(resumenLectura(lecturas, 'c', ['a', 'b', 'd', 'e'], 'a'), { total: 3, abiertos: 2, leidos: 1 })
})

test('hace cuánto', () => {
  const ahora = Date.parse('2026-12-09T12:00:00Z')
  assert.equal(haceCuanto('2026-12-09T11:59:40Z', ahora), 'ahora')
  assert.equal(haceCuanto('2026-12-09T11:45:00Z', ahora), 'hace 15 min')
  assert.equal(haceCuanto('2026-12-09T09:00:00Z', ahora), 'hace 3 h')
  assert.equal(haceCuanto('2026-12-07T12:00:00Z', ahora), 'hace 2 días')
})

test('respuestas: recuento por opción y quién falta', () => {
  const l = [
    { announcement_id: 'a', member_id: 'b', opened_at: '', read_at: 'x', answer: 0 },
    { announcement_id: 'a', member_id: 'c', opened_at: '', read_at: null, answer: null },
  ]
  const r = recuentoRespuestas(l, 'a', ['Voy', 'No puedo'], ['autor', 'b', 'c', 'd'], 'autor')
  assert.deepEqual(r.porOpcion, [['b'], []])
  assert.deepEqual(r.faltan, ['c', 'd'])
})

test('plazo: textos y urgencia', () => {
  const ahora = Date.parse('2026-12-10T10:00:00Z')
  assert.equal(textoPlazo('2026-12-10T09:00:00Z', ahora).cerrado, true)
  assert.deepEqual(textoPlazo('2026-12-10T13:00:00Z', ahora), { texto: 'Quedan 3 h', urgente: true, cerrado: false })
  assert.equal(textoPlazo('2026-12-12T10:00:00Z', ahora).texto, 'Quedan 2 días')
})
