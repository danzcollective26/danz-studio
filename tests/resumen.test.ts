import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarHora, resumenColectivo, resumenPersonal } from '../src/domain/resumen.ts'

const ahora = Date.parse('2026-12-11T12:00:00Z')

test('hora escrita a mano', () => {
  assert.equal(normalizarHora('19'), '19:00')
  assert.equal(normalizarHora('19:30'), '19:30')
  assert.equal(normalizarHora('1930'), '19:30')
  assert.equal(normalizarHora('7.30'), '07:30')
  assert.equal(normalizarHora('730'), '07:30')
  assert.equal(normalizarHora('20h'), '20:00')
  assert.equal(normalizarHora('9:5'), '09:50')
  assert.equal(normalizarHora('25:00'), null)
  assert.equal(normalizarHora('hola'), null)
})

test('resumen personal: lo urgente primero y solo reuniones a las que estás citado', () => {
  const filas = resumenPersonal({
    yo: 'cosa', ahora,
    reuniones: [
      { id: 'r1', title: 'Enero', status: 'propuesta', scheduled_at: '2026-12-15T19:00:00Z', invitees: null },
      { id: 'r2', title: 'Sello', status: 'preparada', scheduled_at: '2026-12-16T19:00:00Z', invitees: ['leon'] },
      { id: 'r3', title: 'Fiesta', status: 'preparada', scheduled_at: '2026-12-17T19:00:00Z', invitees: ['cosa', 'leon'] },
      { id: 'r4', title: 'Cuota', status: 'preparada', scheduled_at: '2026-12-18T19:00:00Z', invitees: null },
    ],
    votadas: [], confirmadas: ['r4'],
    comunicados: { total: 0, importantes: 0 },
    prestamos: { total: 1, vencidos: 0, primero: 'JBL' },
    eventosSinResponder: [], misiones: { pendientes: 2, primera: { id: 't1', title: 'Foto' } },
  })
  assert.deepEqual(filas.map((f) => f.clave), ['votar-r1', 'confirmar-r3', 'material', 'misiones', 'proxima-r4'])
  assert.equal(filas[0].destino.id, 'r1')
})

test('resumen del colectivo: ideas nuevas, debate, proyectos, sello y agenda', () => {
  const c = resumenColectivo({
    ahora,
    ideas: [
      { id: 'a', title: 'Barco', board_column: 'nuevas', score: 4, created_at: '2026-12-10T10:00:00Z' },
      { id: 'b', title: 'Reels', board_column: 'debate', score: 3, created_at: '2026-11-01T10:00:00Z' },
      { id: 'c', title: 'Web', board_column: 'aceptadas', score: 5, created_at: '2026-11-01T10:00:00Z' },
      { id: 'd', title: 'Vieja', board_column: 'aparcadas', score: 5, created_at: '2026-12-10T10:00:00Z' },
    ],
    eventos: [{ id: 'e', title: 'Bolo', starts_at: '2026-12-20T21:00:00Z' }, { id: 'f', title: 'Lejos', starts_at: '2027-02-01T21:00:00Z' }],
    lanzamientos: [{ id: 'l', title: 'EP1', artist: 'León', stage: 'master', release_date: '2027-01-10' }, { id: 'm', title: 'Viejo', artist: 'X', stage: 'publicado', release_date: null }],
  })
  const n = Object.fromEntries(c.map((x) => [x.clave, x.numero]))
  assert.deepEqual(n, { nuevas: 1, debate: 1, marcha: 1, sello: 1, agenda: 1 })
  assert.equal(c[0].detalle, '⭐ Barco')
  assert.equal(c[0].destino.id, 'a')
})
