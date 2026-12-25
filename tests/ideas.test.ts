import { test } from 'node:test'
import assert from 'node:assert/strict'
import { primeroLasQueVencen, textoDecidir } from '../src/domain/ideas.ts'

const hoy = '2026-12-28'
const idea = (decide_by: string | null, board_column = 'debate') => ({ decide_by, board_column })

test('el texto de la fecha dice cuándo se decide o que ya toca', () => {
  assert.equal(textoDecidir(idea(null), hoy), null)
  assert.deepEqual(textoDecidir(idea('2026-12-27'), hoy), { texto: 'Toca decidir ya', toca: true })
  assert.deepEqual(textoDecidir(idea('2026-12-28'), hoy), { texto: 'Se decide hoy', toca: true })
  assert.deepEqual(textoDecidir(idea('2026-12-29'), hoy), { texto: 'Se decide mañana', toca: false })
  assert.match(textoDecidir(idea('2027-01-04'), hoy)!.texto, /lun, 4 ene/)
})

test('una idea ya decidida no enseña fecha', () => {
  assert.equal(textoDecidir(idea('2026-12-27', 'aceptadas'), hoy), null)
  assert.equal(textoDecidir(idea('2026-12-27', 'aparcadas'), hoy), null)
})

test('primero las que vencen antes; el resto conserva su orden', () => {
  const lista = [{ n: 1, ...idea(null) }, { n: 2, ...idea('2027-01-04') }, { n: 3, ...idea(null) }, { n: 4, ...idea('2026-12-27') }]
  assert.deepEqual(primeroLasQueVencen(lista).map((i) => i.n), [4, 2, 1, 3])
})
