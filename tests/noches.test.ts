import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisosBolo, avisosBolosPendientes, quiere } from '../supabase/functions/avisos/logic.ts'
import { leerBolo, sinFinInventado } from '../supabase/functions/calendario/logic.ts'
import { envioNoches } from '../supabase/functions/noches/logic.ts'
import { estadoPublico } from '../src/domain/agenda.ts'

test('noches: las notas y las personas nunca salen del estudio', () => {
  const fila = { id: '1', title: 'Bolo', starts_at: '2027-01-15T22:30:00Z', ends_at: null, place: 'Sala Sol', all_day: false, notes: 'Caché 300 €', created_by: 'b' }
  assert.deepEqual(envioNoches([fila]), { version: 1, nights: [{ id: '1', title: 'Bolo', starts_at: '2027-01-15T22:30:00Z', ends_at: null, place: 'Sala Sol', all_day: false }] })
})

test('noches: un bolo nace pendiente y solo los bolos se publican', () => {
  assert.equal(estadoPublico({ kind: 'bolo' }), 'pendiente')
  assert.equal(estadoPublico({ kind: 'bolo', public_at: 'x', public_reviewed_at: 'x' }), 'publicado')
  assert.equal(estadoPublico({ kind: 'bolo', public_at: null, public_reviewed_at: 'x' }), 'interno')
  assert.equal(estadoPublico({ kind: 'fiesta' }), null)
})

test('noches: el aviso va a los administradores menos a quien lo apuntó', () => {
  const avisos = avisosBolo({ id: '1', title: 'Bolo de León', starts_at: '2027-01-15T22:30:00Z', place: 'Sala Sol' }, ['a', 'b'], 'a')
  assert.deepEqual(avisos.map((a) => a.member_id), ['b'])
  assert.match(avisos[0].body, /15 ene.*Sala Sol/)
  assert.equal(quiere({}, avisos[0].tag), true)
  assert.deepEqual(avisosBolosPendientes([], ['a']), [])
  assert.equal(avisosBolosPendientes(['Uno', 'Dos'], ['a'])[0].title, '2 bolos esperan tu visto bueno')
})

test('noches: leer un bolo de Google', () => {
  const b = leerBolo({ titulo: '  Bolo  en   Sala ', inicio: '2027-01-15T22:30:00.000Z', fin: '2027-01-16T00:30:00.000Z', todo_dia: false, lugar: 'Calle '.repeat(30) })!
  assert.equal(b.title, 'Bolo en Sala')
  assert.ok(b.place!.length <= 80)
  assert.equal(leerBolo({ titulo: 'X', inicio: 'mañana' }), null)
  assert.equal(leerBolo({ titulo: '', inicio: '2027-01-15T11:00:00Z', fin: '2027-01-15T11:00:00Z', todo_dia: true })!.ends_at, null)
  // Las dos horas de relleno no se convierten en un final de verdad.
  assert.equal(sinFinInventado(b, null).ends_at, null)
  assert.equal(sinFinInventado(b, '2027-01-16T03:00:00Z').ends_at, '2027-01-16T00:30:00.000Z')
})
