import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { before, test } from 'node:test'
import { abrir, adjuntosDe, cerrar, crearLlaves, llamadaValida } from '../supabase/functions/copia/logic.ts'

let llaves: Awaited<ReturnType<typeof crearLlaves>>
before(async () => { llaves = await crearLlaves() })
const texto = (t: string) => new TextEncoder().encode(t)

test('lo que se cierra con la llave pública se abre igual con la privada, y el nombre no se ve', async () => {
  const contenido = new Uint8Array([0, 10, 255, 10, 1])
  const cerrado = await cerrar(contenido, { nombre: 'adjuntos/secreto.jpg', tipo: 'image/jpeg' }, llaves.publica)
  assert.ok(!Buffer.from(cerrado).includes('secreto'))
  const { archivo, contenido: vuelta } = await abrir(cerrado, llaves.privada)
  assert.deepEqual(archivo, { nombre: 'adjuntos/secreto.jpg', tipo: 'image/jpeg' })
  assert.deepEqual([...vuelta], [...contenido])
  assert.ok(!('d' in llaves.publica), 'la pública no lleva nada de la privada')
  assert.ok(/^[A-Za-z0-9_-]{680,690}$/.test(llaves.publica.n), 'el largo que admite la base')
})

test('si se toca un byte o la llave es otra, no se abre', async () => {
  const cerrado = await cerrar(texto('hola'), { nombre: 'a', tipo: '' }, llaves.publica)
  const tocado = cerrado.slice()
  tocado[tocado.length - 1] ^= 1
  await assert.rejects(abrir(tocado, llaves.privada))
  await assert.rejects(abrir(cerrado, (await crearLlaves()).privada))
  await assert.rejects(abrir(texto('otra cosa cualquiera'), llaves.privada), /no es una copia/)
})

test('solo puede pedirla el repositorio privado apuntado, desde main', () => {
  const buena = { repository_id: '42', repository_visibility: 'private', ref: 'refs/heads/main', event_name: 'schedule' }
  assert.ok(llamadaValida(buena, '42'))
  assert.ok(llamadaValida({ ...buena, event_name: 'workflow_dispatch' }, '42'))
  for (const mala of [{ repository_id: '43' }, { repository_visibility: 'public' }, { ref: 'refs/heads/otra' }, { event_name: 'pull_request' }]) assert.ok(!llamadaValida({ ...buena, ...mala }, '42'))
  assert.ok(!llamadaValida(buena, null))
  assert.ok(!llamadaValida({ ...buena, repository_id: undefined }, ''))
})

test('los adjuntos salen una vez cada uno', () => {
  assert.deepEqual(adjuntosDe([{ attachments: ['a', 'b'] }, { attachments: ['b', 3] }, { attachments: null }]), ['a', 'b'])
})

test('el programa que abre la copia deja los datos y los adjuntos, y no escribe fuera', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'copia-'))
  const [entrada, mala, llave] = [mkdtempSync(join(dir, 'e')), mkdtempSync(join(dir, 'm')), join(dir, 'llave.json')]
  writeFileSync(llave, JSON.stringify({ privada: llaves.privada }))
  writeFileSync(join(entrada, '0000.danz'), await cerrar(texto('{"exported_at":"2026-12-27","tables":{"studio_notes":[]}}'), { nombre: 'datos.json', tipo: '' }, llaves.publica))
  writeFileSync(join(entrada, '0001.danz'), await cerrar(texto('foto'), { nombre: 'adjuntos/m/n/foto.jpg', tipo: '' }, llaves.publica))
  writeFileSync(join(mala, '0000.danz'), await cerrar(texto('x'), { nombre: '../../fuera', tipo: '' }, llaves.publica))
  const correr = (de: string) => spawnSync(process.execPath, ['scripts/abrir-copia.mjs', llave, de, join(dir, 'salida')], { encoding: 'utf8' })
  const r = correr(entrada)
  assert.match(r.stdout, /2 archivos abiertos.*1 tablas/, r.stderr)
  assert.equal(readFileSync(join(dir, 'salida/adjuntos/m/n/foto.jpg'), 'utf8'), 'foto')
  assert.notEqual(correr(mala).status, 0)
})
