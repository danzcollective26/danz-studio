import { test } from 'node:test'
import assert from 'node:assert/strict'
import { abiertas, hechasHacePoco, plazoTarea, resumenTareas, textoPlazoTarea, type TareaC } from '../src/domain/tareas.ts'
import { avisosSemana, categoria, esLunes, quiere } from '../supabase/functions/avisos/logic.ts'

const hoy = '2026-12-28'
const t = (id: string, extra: Partial<TareaC> = {}): TareaC => ({ id, title: id, owner_member_id: null, due_on: null, done_at: null, done_by: null, meeting_id: null, source: 'persona', created_by: null, created_at: `2026-12-0${id.length}T10:00:00Z`, ...extra })

test('tareas: plazos y su texto', () => {
  assert.deepEqual(['2026-12-27', hoy, '2026-12-30', '2027-01-20', null].map((d) => plazoTarea(d, hoy)), ['tarde', 'hoy', 'pronto', 'luego', 'sin'])
  assert.deepEqual(['2026-12-20', '2026-12-27', hoy, '2026-12-29', '2026-12-31', '2027-01-20', null].map((d) => textoPlazoTarea(d, hoy)), ['Era para el 20 dic', 'Era para ayer', 'Hoy', 'Mañana', 'jueves', '20 ene', 'Sin fecha'])
})

test('tareas: mías, de todos y sin dueño, por fecha', () => {
  const lista = [t('a', { owner_member_id: 'yo' }), t('b', { owner_member_id: 'yo', due_on: '2027-01-02' }), t('c', { owner_member_id: 'otro', due_on: '2026-12-29' }), t('d'), t('e', { owner_member_id: 'yo', done_at: '2026-12-27T10:00:00Z' }), t('f', { owner_member_id: 'yo', done_at: '2026-12-01T10:00:00Z' })]
  assert.deepEqual(abiertas(lista, 'mias', 'yo').map((x) => x.id), ['b', 'a'])
  assert.deepEqual(abiertas(lista, 'todas', 'yo').map((x) => x.id), ['c', 'b', 'a', 'd'])
  assert.deepEqual(abiertas(lista, 'sin', 'yo').map((x) => x.id), ['d'])
  assert.deepEqual(hechasHacePoco(lista, 'mias', 'yo', Date.parse('2026-12-28T10:00:00Z')).map((x) => x.id), ['e'])
  assert.deepEqual(resumenTareas([{ title: 'Luego', due_on: null }, { title: 'Sala', due_on: hoy }], hoy), { total: 2, urgentes: 1, primera: 'Sala', plazo: 'Hoy' })
})

test('tu semana: los lunes, cada uno sus tareas y lo que viene', () => {
  assert.equal(esLunes('2026-12-28'), true)
  assert.equal(esLunes('2026-12-29'), false)
  const a = avisosSemana(hoy, ['ana', 'leo'], [{ title: 'Luces', owner_member_id: 'ana', due_on: null }, { title: 'Sala', owner_member_id: 'ana', due_on: '2026-12-31' }, { title: 'Flyer', owner_member_id: 'ana', due_on: '2026-12-20' }, { title: 'Libre', owner_member_id: null, due_on: null }], [{ title: 'Bolo', dia: '2027-01-02' }])
  assert.equal(a[0].title, 'Tu semana: 3 tareas')
  assert.equal(a[0].body, 'Flyer (atrasada) · Sala (jueves) · Luces. Esta semana: Bolo (sábado)')
  assert.equal(a[1].title, 'Esta semana en DANZ')
  assert.equal(a[1].body, 'Bolo (sábado)')
  assert.deepEqual(avisosSemana(hoy, ['leo'], [], []), [])
  assert.equal(categoria(a[0].tag), 'semana')
  assert.equal(quiere(null, a[0].tag), true)
  assert.equal(quiere({ semana: false }, a[0].tag), false)
})
