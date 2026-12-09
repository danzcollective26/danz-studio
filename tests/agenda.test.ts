import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cabeceraDia, hora, ics, porDias, type EventoAgenda } from '../src/domain/agenda.ts'

const ev = (id: string, starts_at: string, extra: Partial<EventoAgenda> = {}): EventoAgenda => ({
  id, title: 'Bolo', kind: 'bolo', starts_at, ends_at: null, all_day: false, place: null, notes: null, origen: 'evento', ...extra,
})

test('agrupa por día en hora de Madrid', () => {
  const g = porDias([ev('b', '2026-12-12T22:30:00Z'), ev('a', '2026-12-12T20:00:00Z'), ev('c', '2026-12-13T10:00:00Z')])
  assert.deepEqual(g.map((x) => x.dia), ['2026-12-12', '2026-12-13'])
  assert.deepEqual(g[0].eventos.map((e) => e.id), ['a', 'b'])
  assert.deepEqual(g[1].eventos.map((e) => e.id), ['c'])
  // 23:30 UTC ya es el día siguiente en Madrid
  assert.equal(porDias([ev('d', '2026-12-12T23:30:00Z')])[0].dia, '2026-12-13')
})

test('cabecera de día y hora', () => {
  assert.deepEqual(cabeceraDia('2026-12-09', '2026-12-09'), { numero: '9', mes: 'dic', semana: 'miércoles', etiqueta: 'Hoy' })
  assert.equal(cabeceraDia('2026-12-10', '2026-12-09').etiqueta, 'Mañana')
  assert.equal(hora('2026-12-12T22:30:00Z'), '23:30')
})

test('archivo de calendario válido', () => {
  const t = ics(ev('x1', '2026-12-12T22:30:00Z', { title: 'Bolo, Sala Sol; noche', place: 'Sala Sol', notes: 'Llevar\nchaquetas' }), new Date('2026-12-09T10:00:00Z'))
  assert.match(t, /^BEGIN:VCALENDAR\r\n/)
  assert.match(t, /DTSTART:20261212T223000Z\r\n/)
  assert.match(t, /DTEND:20261213T003000Z\r\n/)
  assert.ok(t.includes('SUMMARY:Bolo\\, Sala Sol\\; noche · DANZ\r\n'))
  assert.ok(t.includes('DESCRIPTION:Llevar\\nchaquetas\r\n'))
  assert.match(t, /TRIGGER:-PT2H/)
  const dia = ics(ev('x2', '2026-12-24T23:30:00Z', { all_day: true }))
  assert.match(dia, /DTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226/)
  const largo = ics(ev('x3', '2026-12-12T20:00:00Z', { notes: 'ñ'.repeat(100) }))
  for (const linea of largo.split('\r\n')) assert.ok(new TextEncoder().encode(linea).length <= 75)
})
