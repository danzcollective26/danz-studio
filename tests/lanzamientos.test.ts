import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisosLanzamiento, categoria, destinatariosLanzamiento, quiere } from '../supabase/functions/avisos/logic.ts'
import { secciones, textoPublico } from '../src/domain/sello.ts'

const miembros = [{ id: 'a', areas: ['DJs', 'sello'] }, { id: 'b', areas: ['moda'] }, { id: 'c', areas: [] }]
const base = { id: 'L1', title: 'Noche Flor', artist: 'León', release_date: '2027-01-15', audience: 'todos' as const, audience_areas: [], audience_members: [], reminders: ['semana', 'dia', 'mismo'], checklist: [] }

test('lanzamientos: a quién le salta', () => {
  assert.deepEqual(destinatariosLanzamiento(base, miembros), ['a', 'b', 'c'])
  assert.deepEqual(destinatariosLanzamiento({ ...base, audience: 'areas', audience_areas: ['Sello'] }, miembros), ['a'])
  assert.deepEqual(destinatariosLanzamiento({ ...base, audience: 'personas', audience_members: ['b', 'zz'] }, miembros), ['b'])
})

test('lanzamientos: recordatorios en su día y solo los elegidos', () => {
  assert.equal(avisosLanzamiento(base, '2027-01-08', ['a']).length, 1)
  assert.match(avisosLanzamiento(base, '2027-01-14', ['a'])[0].title, /Mañana sale León — Noche Flor/)
  assert.match(avisosLanzamiento(base, '2027-01-15', ['a', 'b'])[1].title, /Hoy sale/)
  assert.equal(avisosLanzamiento(base, '2027-01-10', ['a']).length, 0)
  assert.equal(avisosLanzamiento({ ...base, reminders: [] }, '2027-01-15', ['a']).length, 0)
  const conTareas = { ...base, reminders: ['tareas'], checklist: [{ texto: 'Pitch a playlists', dias: -21, hecho: false }, { texto: 'Hecha', dias: -21, hecho: true }] }
  const t = avisosLanzamiento(conTareas, '2026-12-25', ['a'])
  assert.equal(t.length, 1)
  assert.match(t[0].title, /Pitch a playlists/)
  assert.equal(categoria(t[0].tag), 'lanzamientos')
  assert.equal(quiere(null, t[0].tag), true)
  assert.equal(quiere({ lanzamientos: false }, t[0].tag), false)
})

test('sello: secciones sin repetir y texto de a quién', () => {
  assert.deepEqual(secciones([{ areas: ['DJs', 'moda'] }, { areas: ['djs', 'Sello'] }, { areas: null }]), ['DJs', 'moda', 'Sello'])
  assert.equal(textoPublico('todos', [], [], () => ''), 'Todo el colectivo')
  assert.equal(textoPublico('areas', ['DJs'], [], () => ''), 'Secciones: DJs')
  assert.equal(textoPublico('personas', [], ['a'], () => 'León'), 'León')
})
