import { test } from 'node:test'
import assert from 'node:assert/strict'

// Las funciones puras de la carta viven en el componente; se prueban con una copia mínima del módulo.
const { envelopeName, splitSignature } = await import('../src/screens/cartaTexto.ts')

test('nombre del sobre a partir del saludo', () => {
  assert.equal(envelopeName('Querido Jokeino Balaklava,', 'Jokano'), 'Jokeino Balaklava')
  assert.equal(envelopeName('Querida familia', 'X'), 'familia')
  assert.equal(envelopeName('', 'Jokano'), 'Jokano')
})

test('firma manuscrita y línea de acompañamiento', () => {
  assert.deepEqual(splitSignature('Cosa y toda la familia DANZ'), ['Cosa', 'y toda la familia DANZ'])
  assert.deepEqual(splitSignature('El colectivo DANZ'), ['El colectivo DANZ', ''])
})
