import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeSteps, sanitizeDone, toggleStep, isComplete, safeUrl } from '../src/domain/tasks.ts'

test('solo se aceptan enlaces https', () => {
  assert.equal(safeUrl('https://app.metricool.com/x'), 'https://app.metricool.com/x')
  assert.equal(safeUrl('javascript:alert(1)'), undefined)
  assert.equal(safeUrl('http://inseguro.com'), undefined)
  assert.equal(safeUrl(42), undefined)
})

test('los pasos se limpian', () => {
  const steps = sanitizeSteps([
    { title: 'Uno', text: 'Hola', url: 'https://instagram.com', button: '' },
    { title: '', text: 'sin título' },
    { title: 'Dos', text: 'x', url: 'javascript:alert(1)' },
    'basura',
  ])
  assert.equal(steps.length, 2)
  assert.equal(steps[0].button, 'Abrir')
  assert.equal(steps[1].url, undefined)
  assert.deepEqual(sanitizeSteps('nada'), [])
})

test('marcar y desmarcar pasos', () => {
  assert.deepEqual(sanitizeDone([3, 1, 1, 9, -1, 'x'], 4), [1, 3])
  let done: number[] = []
  done = toggleStep(done, 2, 4)
  done = toggleStep(done, 0, 4)
  assert.deepEqual(done, [0, 2])
  done = toggleStep(done, 2, 4)
  assert.deepEqual(done, [0])
  assert.equal(isComplete([0, 1, 2, 3], 4), true)
  assert.equal(isComplete([0, 1], 4), false)
  assert.equal(isComplete([], 0), false)
})
