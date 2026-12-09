import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cantidad, diasEntre, errorMaterial, hoyMadrid, nivel, plazo, puntosDevolucion, sumarDias } from '../src/domain/material.ts'

test('los puntos de devolución son suaves', () => {
  assert.equal(puntosDevolucion(-3), 2)
  assert.equal(puntosDevolucion(0), 2)
  assert.equal(puntosDevolucion(1), -1)
  assert.equal(puntosDevolucion(2), -1)
  assert.equal(puntosDevolucion(5), -2)
  assert.equal(puntosDevolucion(30), -3)
})

test('niveles de confianza con lo que falta para el siguiente', () => {
  assert.equal(nivel(10).nombre, 'Brote')
  assert.deepEqual(nivel(10).siguiente, { nombre: 'Flor', faltan: 15 })
  assert.equal(nivel(9).nombre, 'Semilla')
  assert.equal(nivel(-4).nombre, 'Semilla')
  assert.equal(nivel(25).nombre, 'Flor')
  assert.equal(nivel(80).nombre, 'Jardín')
  assert.equal(nivel(80).siguiente, null)
})

test('fechas en Madrid y plazos', () => {
  assert.equal(hoyMadrid(new Date('2026-12-08T23:30:00Z')), '2026-12-09')
  assert.equal(sumarDias('2026-12-30', 3), '2027-01-02')
  assert.equal(diasEntre('2026-12-09', '2026-12-12'), 3)
  assert.deepEqual(plazo('2026-12-09', '2026-12-09'), { texto: 'Vence hoy', estado: 'pronto' })
  assert.deepEqual(plazo('2026-12-10', '2026-12-09'), { texto: 'Vence mañana', estado: 'pronto' })
  assert.deepEqual(plazo('2026-12-14', '2026-12-09'), { texto: 'Quedan 5 días', estado: 'ok' })
  assert.deepEqual(plazo('2026-12-08', '2026-12-09'), { texto: '1 día tarde', estado: 'tarde' })
  assert.deepEqual(plazo('2026-12-01', '2026-12-09'), { texto: '8 días tarde', estado: 'tarde' })
})

test('cantidades y errores legibles', () => {
  assert.equal(cantidad(750, 'g'), '750 g')
  assert.equal(cantidad('2.50', 'rollos'), '2,5 rollos')
  assert.equal(errorMaterial('ERROR: not_available'), 'Alguien se lo acaba de llevar. Mira quién lo tiene.')
  assert.equal(errorMaterial('algo raro'), 'No se ha podido guardar. Inténtalo de nuevo.')
})
