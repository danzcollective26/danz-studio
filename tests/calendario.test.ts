import { test } from 'node:test'
import assert from 'node:assert/strict'
import { descripcionEvento, fechaValida, leerTitulo, mismoSecreto, tituloEvento } from '../supabase/functions/calendario/logic.ts'

test('calendario: el título va y vuelve igual', () => {
  const t = tituloEvento('León', 'Noche Flor')
  assert.equal(t, '🎵 León — Noche Flor')
  assert.deepEqual(leerTitulo(t), { artist: 'León', title: 'Noche Flor' })
  assert.deepEqual(leerTitulo('Tomy - Sábado EP'), { artist: 'Tomy', title: 'Sábado EP' })
  assert.deepEqual(leerTitulo('Fiesta de enero', 'León'), { artist: 'León', title: 'Fiesta de enero' })
})

test('calendario: solo fechas reales y claves iguales', () => {
  assert.equal(fechaValida('2027-01-15'), '2027-01-15')
  assert.equal(fechaValida('2027-02-30'), null)
  assert.equal(fechaValida('mañana'), null)
  assert.equal(mismoSecreto('abc', 'abc'), true)
  assert.equal(mismoSecreto('abc', 'abd'), false)
  assert.equal(mismoSecreto('', ''), false)
})

test('calendario: la descripción lleva fase, notas y cómo editar', () => {
  const d = descripcionEvento({ id: '1', title: 'T', artist: 'A', kind: 'single', stage: 'master', catalog_no: 'DANZ-001', release_date: '2027-01-15', notes: 'Subir a Spotify', updated_at: '', gcal_event_id: null, gcal_synced_at: null, gcal_off: false })
  assert.match(d, /Fase: Máster · Tipo: single · DANZ-001/)
  assert.match(d, /Subir a Spotify/)
  assert.match(d, /cambiar aquí la fecha y el título/)
})

test('calendario: invitados solo si es para secciones o personas', async () => {
  const { invitados } = await import('../supabase/functions/calendario/logic.ts')
  const cuentas = [{ member_id: 'a', email: 'a@gmail.com', areas: ['DJs'] }, { member_id: 'b', email: 'b@gmail.com', areas: ['moda'] }]
  assert.deepEqual(invitados({ audience: 'todos' }, cuentas), [])
  assert.deepEqual(invitados({ audience: 'areas', audience_areas: ['djs'] }, cuentas), ['a@gmail.com'])
  assert.deepEqual(invitados({ audience: 'personas', audience_members: ['b'] }, cuentas), ['b@gmail.com'])
})
