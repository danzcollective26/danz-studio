import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atrasadas, cuentaAtras, fechaTarea, limpiarEnlace, limpiarLista, listaBase } from '../src/domain/sello.ts'

test('lista base y fechas de cada tarea', () => {
  const l = listaBase()
  assert.equal(l.length, 10)
  assert.equal(fechaTarea('2027-02-05', -28), '2027-01-08')
  assert.equal(fechaTarea('2027-02-05', 7), '2027-02-12')
})

test('cuenta atrás', () => {
  assert.equal(cuentaAtras('2026-12-21', '2026-12-09'), 'Sale en 12 días')
  assert.equal(cuentaAtras('2026-12-10', '2026-12-09'), 'Sale mañana')
  assert.equal(cuentaAtras('2026-12-09', '2026-12-09'), '¡Sale hoy!')
  assert.equal(cuentaAtras('2026-12-08', '2026-12-09'), 'Salió hace 1 día')
  assert.equal(cuentaAtras(null, '2026-12-09'), 'Sin fecha')
})

test('tareas atrasadas', () => {
  const l = listaBase()
  l[0].hecho = true
  const tarde = atrasadas(l, '2027-01-10', '2026-12-09')
  // -42 ya hecha; -35 (6 dic) pasada y no hecha; -30 (11 dic) aún no
  assert.deepEqual(tarde.map((t) => t.texto), ['Portada y arte listos'])
})

test('enlaces seguros y del sitio correcto', () => {
  assert.equal(limpiarEnlace('spotify', 'https://open.spotify.com/track/abc'), 'https://open.spotify.com/track/abc')
  assert.equal(limpiarEnlace('spotify', 'https://evil.com/open.spotify.com'), null)
  assert.equal(limpiarEnlace('bandcamp', 'https://danz.bandcamp.com/album/x'), 'https://danz.bandcamp.com/album/x')
  assert.equal(limpiarEnlace('presave', 'https://lnk.to/danz'), 'https://lnk.to/danz')
  assert.equal(limpiarEnlace('presave', 'http://lnk.to/danz'), null)
  assert.equal(limpiarLista([{ texto: 'x', dias: 999, hecho: 'si' }, { texto: '' }]).length, 1)
  assert.equal(limpiarLista([{ texto: 'x', dias: 999 }])[0].dias, 365)
})
