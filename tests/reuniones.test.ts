import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aLocal, desdeLocal, minutosTotales, reloj, textoActa, tiempoPunto, type Punto, type Reunion } from '../src/domain/reuniones.ts'

test('el temporizador avisa al 80 % y marca cuando os pasáis', () => {
  const inicio = '2026-12-09T20:00:00Z'
  const t = (seg: number) => Date.parse(inicio) + seg * 1000
  assert.equal(tiempoPunto(10, inicio, t(60)).estado, 'bien')
  assert.equal(tiempoPunto(10, inicio, t(480)).estado, 'aviso')
  assert.equal(tiempoPunto(10, inicio, t(600)).estado, 'aviso')
  assert.equal(tiempoPunto(10, inicio, t(601)).estado, 'pasado')
  assert.equal(tiempoPunto(10, inicio, t(660)).restantes, -60)
  assert.equal(tiempoPunto(10, null).pasados, 0)
})

test('reloj con minutos y segundos, y tiempo extra con +', () => {
  assert.equal(reloj(605), '10:05')
  assert.equal(reloj(9), '0:09')
  assert.equal(reloj(-75), '+1:15')
  assert.equal(minutosTotales([{ minutes: 10 }, { minutes: 5 }]), 15)
})

test('fecha y hora en Madrid ida y vuelta', () => {
  assert.equal(aLocal('2026-12-09T19:30:00Z'), '2026-12-09T20:30')
  assert.equal(desdeLocal('2026-12-09T20:30'), '2026-12-09T19:30:00.000Z')
  assert.equal(desdeLocal('2026-07-01T20:30'), '2026-07-01T18:30:00.000Z')
})

test('el acta para WhatsApp incluye puntos, acuerdos y responsables', () => {
  const reunion: Reunion = {
    id: 'r', title: 'Reunión de diciembre', scheduled_at: '2026-12-09T19:00:00Z', place: 'Estudio', status: 'cerrada', current_point: null,
    attendees: ['a', 'b'], summary: 'Buen ambiente', started_at: '2026-12-09T19:05:00Z', ended_at: '2026-12-09T19:50:00Z',
  }
  const puntos: Punto[] = [
    { id: 'p2', position: 2, title: 'Cuota', minutes: 5, status: 'aplazado', outcome: null, started_at: null, ended_at: null, board_item_id: null },
    { id: 'p1', position: 1, title: 'Fiesta', minutes: 10, status: 'hablado', outcome: 'El 27 en el estudio', started_at: null, ended_at: null, board_item_id: null },
  ]
  const texto = textoActa(reunion, puntos, [{ id: 'x', point_id: 'p1', text: 'Reservar sonido', owner_member_id: 'b', due_on: '2026-12-20' }], (id) => (id === 'a' ? 'Cosa' : 'León'))
  assert.match(texto, /^\*Reunión de diciembre\*/)
  assert.match(texto, /Estuvimos: Cosa, León/)
  assert.match(texto, /Duración: 45 min/)
  assert.match(texto, /1\. Fiesta\n {3}→ El 27 en el estudio\n {3}✔ Reservar sonido — León \(para el 20\/12\)/)
  assert.match(texto, /2\. Cuota \(aplazado\)/)
  assert.match(texto, /Buen ambiente/)
})
