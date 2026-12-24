import { test } from 'node:test'
import assert from 'node:assert/strict'
import { borrarBorradores, guardarBorrador, leerBorrador } from '../src/borrador.ts'

const datos = new Map<string, string>()
const falso = new Proxy({
  getItem: (k: string) => datos.get(k) ?? null,
  setItem: (k: string, v: string) => { datos.set(k, v) },
  removeItem: (k: string) => { datos.delete(k) },
}, { ownKeys: () => [...datos.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) })
Object.defineProperty(globalThis, 'localStorage', { value: falso, configurable: true })

test('borrador: se guarda, se vacía al enviar y al cerrar sesión no queda ninguno', () => {
  guardarBorrador('nota-a', 'a medias')
  guardarBorrador('agente-a', 'hola')
  datos.set('otra-cosa', 'x')
  assert.equal(leerBorrador('nota-a'), 'a medias')
  guardarBorrador('nota-a', '')
  assert.equal(leerBorrador('nota-a'), '')
  borrarBorradores()
  assert.deepEqual([...datos.keys()], ['otra-cosa'])
})
