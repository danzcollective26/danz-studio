import { test } from 'node:test'
import assert from 'node:assert/strict'
import { citados, estaCitado, opcionesCita, opcionesPorDia, quienEsta, recuentoAsistencia, recuentoCita, semanasDelMes, textoActa, type Reunion } from '../src/domain/reuniones.ts'

test('el calendario empieza en lunes y rellena huecos', () => {
  const dic = semanasDelMes(2026, 11) // diciembre de 2026 empieza en martes
  assert.equal(dic[0][0], null)
  assert.equal(dic[0][1], '2026-12-01')
  assert.ok(dic.every((s) => s.length === 7))
  assert.equal(dic.flat().filter(Boolean).length, 31)
})

test('cada día por cada hora, en orden y sin fechas pasadas', () => {
  const ahora = Date.parse('2026-12-15T12:00:00Z')
  const o = opcionesCita(['2026-12-18', '2026-12-15', '2026-12-17'], ['20:00', '18:00'], ahora)
  assert.equal(o.length, 6)
  assert.equal(o[0].iso, '2026-12-15T17:00:00.000Z') // 18:00 en Madrid (invierno)
  assert.equal(o[o.length - 1].iso, '2026-12-18T19:00:00.000Z')
  assert.equal(opcionesCita(['2026-12-14'], ['20:00'], ahora).length, 0)
})

test('recuento: sí vale 2, si hace falta 1; empate lo gana la que tiene menos «no»', () => {
  const opciones = [{ id: 'a', starts_at: '2026-12-18T19:00:00Z' }, { id: 'b', starts_at: '2026-12-19T19:00:00Z' }]
  const votos = [
    { option_id: 'a', member_id: 'cosa', answer: 'si' as const },
    { option_id: 'a', member_id: 'leon', answer: 'no' as const },
    { option_id: 'a', member_id: 'tomy', answer: 'si' as const },
    { option_id: 'b', member_id: 'cosa', answer: 'si' as const },
    { option_id: 'b', member_id: 'leon', answer: 'quizas' as const },
    { option_id: 'b', member_id: 'tomy', answer: 'quizas' as const },
  ]
  const r = recuentoCita(opciones, votos, ['cosa', 'leon', 'tomy', 'bau'])
  assert.equal(r.filas[0].puntos, 4)
  assert.equal(r.filas[1].puntos, 4)
  assert.equal(r.mejor, 'b')
  assert.deepEqual(r.faltan, ['bau'])
  assert.equal(recuentoCita(opciones, [], ['cosa']).mejor, null)
})

test('presencia: el estudio cuenta siempre; casa, solo si sigue conectado', () => {
  const ahora = Date.parse('2026-12-18T20:10:00Z')
  const q = quienEsta([
    { member_id: 'cosa', place: 'estudio', last_seen: '2026-12-18T19:00:00Z' },
    { member_id: 'leon', place: 'casa', last_seen: '2026-12-18T20:09:30Z' },
    { member_id: 'tomy', place: 'casa', last_seen: '2026-12-18T20:00:00Z' },
  ], ahora)
  assert.deepEqual(q.estudio, ['cosa'])
  assert.deepEqual(q.casa, ['leon'])
})

test('el acta marca quién estuvo online', () => {
  const r: Reunion = { id: 'r', title: 'Reunión', scheduled_at: '2026-12-18T19:00:00Z', place: 'Estudio', status: 'cerrada', current_point: null, attendees: ['c', 'l'], summary: null, started_at: null, ended_at: null }
  const t = textoActa(r, [], [], (id) => (id === 'c' ? 'Cosa' : 'León'), ['l'])
  assert.match(t, /Estuvimos: Cosa, León \(online\)/)
})

test('asistencia: estudio, casa, no y quién falta por confirmar', () => {
  const r = recuentoAsistencia([
    { member_id: 'cosa', answer: 'estudio' }, { member_id: 'leon', answer: 'casa' }, { member_id: 'tomy', answer: 'no' }, { member_id: 'vip', answer: 'casa' },
  ], ['cosa', 'leon', 'tomy', 'bau'])
  assert.deepEqual(r, { estudio: ['cosa'], casa: ['leon'], no: ['tomy'], faltan: ['bau'] })
})

test('citados: la lista elegida o todo el colectivo', () => {
  assert.deepEqual(citados({ invitees: null }, ['a', 'b']), ['a', 'b'])
  assert.deepEqual(citados({ invitees: ['b', 'x'] }, ['a', 'b']), ['b'])
  assert.equal(estaCitado({ invitees: ['b'] }, 'a'), false)
  assert.equal(estaCitado({ invitees: null }, 'a'), true)
})

test('cada día con sus horas: sábado por la mañana y martes por la tarde', () => {
  const ahora = Date.parse('2026-12-11T12:00:00Z')
  const o = opcionesPorDia({ '2026-12-15': ['19:00', '20:00'], '2026-12-12': ['11:00', '12:00'], '2026-12-10': ['20:00'] }, ahora)
  assert.deepEqual(o.map((x) => `${x.dia} ${x.hora}`), ['2026-12-12 11:00', '2026-12-12 12:00', '2026-12-15 19:00', '2026-12-15 20:00'])
})
