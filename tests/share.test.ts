import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sharedText, guessType, acceptFile, safeFileName, attachmentPath, kindOf, MAX_ATTACHMENT_BYTES } from '../src/domain/share.ts'

test('el texto compartido se une sin repetir', () => {
  assert.equal(sharedText('Idea', 'Idea para la fiesta https://x.com', 'https://x.com'), 'Idea\nIdea para la fiesta https://x.com')
  assert.equal(sharedText(null, '  ', undefined), '')
})

test('las notas de voz de WhatsApp se aceptan aunque lleguen sin tipo', () => {
  assert.equal(guessType({ name: 'PTT-20261208-WA0001.opus', type: '', size: 10 }), 'audio/ogg')
  assert.equal(acceptFile({ name: 'PTT.opus', type: '', size: 2048 }), true)
  assert.equal(acceptFile({ name: 'foto.jpg', type: 'image/jpeg', size: 2048 }), true)
  assert.equal(acceptFile({ name: 'doc.pdf', type: 'application/pdf', size: 2048 }), false)
  assert.equal(acceptFile({ name: 'grande.mp4', type: 'video/mp4', size: MAX_ATTACHMENT_BYTES + 1 }), false)
  assert.equal(acceptFile({ name: 'vacio.ogg', type: 'audio/ogg', size: 0 }), false)
})

test('nombres y rutas seguros', () => {
  assert.equal(safeFileName('../../etc/passwd', 0), '0-passwd')
  assert.equal(safeFileName('Audio de León.opus', 1), '1-Audio_de_Leo_n.opus')
  assert.equal(safeFileName('', 2), '2-adjunto')
  assert.equal(attachmentPath('m', 'n', '0-a.ogg'), 'm/n/0-a.ogg')
  assert.equal(kindOf('m/n/0-a.opus'), 'audio')
  assert.equal(kindOf('m/n/1-b.JPG'), 'imagen')
})

test('la copia de share.ts de la función del atajo es idéntica a la de la app', async () => {
  const { readFile } = await import('node:fs/promises')
  const app = await readFile(new URL('../src/domain/share.ts', import.meta.url), 'utf8')
  const fn = await readFile(new URL('../supabase/functions/capturar/share.ts', import.meta.url), 'utf8')
  assert.equal(fn, app)
})
