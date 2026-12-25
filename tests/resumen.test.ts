import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loProximo, normalizarHora, pendientesAlAbrir, resumenPersonal, textoVisto } from '../src/domain/resumen.ts'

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
    tareas: { total: 2, urgentes: 1, primera: 'Sala', plazo: 'Hoy' },
    eventosSinResponder: [], misiones: { pendientes: 2, primera: { id: 't1', title: 'Foto' } },
  })
  assert.deepEqual(filas.map((f) => f.clave), ['votar-r1', 'confirmar-r3', 'tareas', 'material', 'misiones'])
  assert.equal(filas[0].destino.id, 'r1')
})

test('lo próximo: mezcla reuniones, agenda y sello por fecha, sin repetir lo pendiente ni lo pasado', () => {
  const datos = {
    yo: 'cosa', ahora,
    reuniones: [
      { id: 'r1', title: 'Fiesta', status: 'preparada', scheduled_at: '2026-12-17T19:00:00Z', invitees: null },
      { id: 'r2', title: 'Solo León', status: 'preparada', scheduled_at: '2026-12-12T19:00:00Z', invitees: ['leon'] },
      { id: 'r3', title: 'Sin fecha', status: 'propuesta', scheduled_at: '2026-12-13T19:00:00Z', invitees: null },
    ],
    eventos: [{ id: 'e', title: 'Bolo', starts_at: '2026-12-20T21:00:00Z' }, { id: 'f', title: 'Pasado', starts_at: '2026-12-01T21:00:00Z' }],
    lanzamientos: [
      { id: 'l', title: 'EP1', artist: 'León', stage: 'master', release_date: '2026-12-18' },
      { id: 'm', title: 'Viejo', artist: 'X', stage: 'publicado', release_date: '2026-12-19' },
      { id: 'n', title: 'Sin fecha', artist: 'X', stage: 'idea', release_date: null },
    ],
  }
  assert.deepEqual(loProximo({ ...datos, max: 9 }).map((f) => f.clave), ['reunion-r1', 'sale-l', 'agenda-e'])
  assert.equal(loProximo(datos).length, 2)
  const pendiente = { clave: 'confirmar-r1', icono: 'mano' as const, texto: '', destino: { tab: 'reuniones' as const } }
  assert.deepEqual(loProximo({ ...datos, yaVistas: [pendiente] }).map((f) => f.clave), ['sale-l', 'agenda-e'])
})

test('al abrir: votar, confirmar y comunicados importantes; nada más', () => {
  const p = pendientesAlAbrir({
    yo: 'cosa', ahora,
    reuniones: [
      { id: 'r1', title: 'Enero', status: 'propuesta', scheduled_at: '2026-12-15T19:00:00Z', invitees: null },
      { id: 'r2', title: 'Sello', status: 'preparada', scheduled_at: '2026-12-16T19:00:00Z', invitees: ['leon'] },
      { id: 'r3', title: 'Fiesta', status: 'preparada', scheduled_at: '2026-12-17T19:00:00Z', invitees: null },
    ],
    votadas: [], confirmadas: [],
    comunicados: [
      { id: 'c1', title: 'Llaves', important: true, options: null, deadline: null },
      { id: 'c2', title: 'Cuota', important: false, options: ['Sí', 'No'], deadline: null },
      { id: 'c3', title: 'Info', important: false, options: null, deadline: null },
    ],
  })
  assert.deepEqual(p.map((x) => `${x.kind}:${x.ref}`), ['reunion_votar:r1', 'reunion_confirmar:r3', 'comunicado:c1', 'comunicado:c2'])
  assert.equal(p[3].boton, 'Responder')
})

test('texto de visto', () => {
  assert.equal(textoVisto(undefined, ahora), 'aún no lo ha visto')
  assert.equal(textoVisto({ times: 3, last_at: '2026-12-11T10:00:00Z' }, ahora), 'visto 3 veces · hace 2 h')
  assert.equal(textoVisto({ times: 1, last_at: '2026-12-11T11:59:50Z' }, ahora), 'visto 1 vez · ahora')
})
