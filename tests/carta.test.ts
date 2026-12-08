import { test } from 'node:test'
import assert from 'node:assert/strict'

// Las funciones puras de la carta viven en el componente; se prueban con una copia mínima del módulo.
const { envelopeName, splitSignature, isPostscript, inkJitter } = await import('../src/screens/cartaTexto.ts')

test('nombre del sobre a partir del saludo', () => {
  assert.equal(envelopeName('Querido Jokeino Balaklava,', 'Jokano'), 'Jokeino Balaklava')
  assert.equal(envelopeName('Querida familia', 'X'), 'familia')
  assert.equal(envelopeName('', 'Jokano'), 'Jokano')
})

test('firma manuscrita y línea de acompañamiento', () => {
  assert.deepEqual(splitSignature('Cosa y toda la familia DANZ'), ['Cosa', 'y toda la familia DANZ'])
  assert.deepEqual(splitSignature('El colectivo DANZ'), ['El colectivo DANZ', ''])
})

test('la posdata se reconoce', () => {
  assert.equal(isPostscript('P.D. Ya tienes un strike.'), true)
  assert.equal(isPostscript('PD: ojo'), true)
  assert.equal(isPostscript('Pídeme lo que quieras'), false)
})

test('la variación de tinta es estable y suave', () => {
  assert.deepEqual(inkJitter('Jokeino', 3), inkJitter('Jokeino', 3))
  for (let i = 0; i < 200; i += 1) {
    const j = inkJitter(`palabra${i}`, i)
    assert.ok(Math.abs(j.r) <= 1.2 && Math.abs(j.y) <= 1.1 && j.o >= 0.84 && j.o <= 1)
  }
})
