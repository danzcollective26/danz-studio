import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enlaceWhatsapp, limpiarEmail, limpiarInstagram, limpiarTelefono, limpiarWeb, media, textoEstrellas } from '../src/domain/contactos.ts'

test('teléfono y WhatsApp', () => {
  assert.equal(limpiarTelefono('600 11 22 33'), '600 11 22 33')
  assert.equal(limpiarTelefono('abc'), null)
  assert.equal(enlaceWhatsapp('600 11 22 33'), 'https://wa.me/34600112233')
  assert.equal(enlaceWhatsapp('+34 600 112 233'), 'https://wa.me/34600112233')
  assert.equal(enlaceWhatsapp('0044 7700 900123'), 'https://wa.me/447700900123')
  assert.equal(enlaceWhatsapp('91234'), null)
})

test('Instagram, web y correo', () => {
  assert.equal(limpiarInstagram('@laura.foto'), 'laura.foto')
  assert.equal(limpiarInstagram('https://www.instagram.com/laura.foto/'), 'laura.foto')
  assert.equal(limpiarInstagram('no vale!'), null)
  assert.equal(limpiarWeb('laura.com'), 'https://laura.com/')
  assert.equal(limpiarWeb('http://laura.com/fotos'), 'https://laura.com/fotos')
  assert.equal(limpiarWeb('javascript:alert(1)'), null)
  assert.equal(limpiarEmail('hola@laura.com'), 'hola@laura.com')
  assert.equal(limpiarEmail('hola'), null)
})

test('media de estrellas', () => {
  assert.equal(media([]), null)
  assert.equal(media([5, 4]), 4.5)
  assert.equal(textoEstrellas(4.5), '★★★★☆ 4,5')
  assert.equal(textoEstrellas(4.8), '★★★★★ 4,8')
  assert.equal(textoEstrellas(3.2), '★★★☆☆ 3,2')
  assert.equal(textoEstrellas(null), 'Sin valorar')
})
