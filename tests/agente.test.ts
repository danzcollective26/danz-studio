import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENTE_SYSTEM, contextoMiembro, extraerIdea, extraerPropuesta, inicioDiaMadrid, limpiarMensaje, reunionesDe } from '../supabase/functions/agente/logic.ts'

test('el sistema incluye los recursos de crisis y los límites de privacidad', () => {
  assert.match(AGENTE_SYSTEM, /024/)
  assert.match(AGENTE_SYSTEM, /112/)
  assert.match(AGENTE_SYSTEM, /No eres psicólogo/)
  assert.match(AGENTE_SYSTEM, /No sabes ni inventas lo que otros escriben en privado/)
})

test('el contexto usa el nombre del agente, el apodo y el tono', () => {
  const ctx = contextoMiembro('Jokano', { agentName: 'Tigre', nickname: 'Jokeino', tone: 'gamberro', humor: 3, emojis: true }, [], [], [], [])
  assert.match(ctx, /Te llamas Tigre\. Hablas con Jokeino \(Jokano\)/)
  assert.match(ctx, /gamberro/)
  assert.match(ctx, /Humor 3 de 3/)
  assert.match(ctx, /algún emoji/)
})

test('el contexto usa valores por defecto y recorta textos largos', () => {
  const larga = 'x'.repeat(2000)
  const ctx = contextoMiembro('Bau', { humor: 9 }, [{ body: larga, visibility: 'solo_yo', created_at: '2026-12-09T10:00:00Z' }], [], [], [])
  assert.match(ctx, /Te llamas Yeppo\. Hablas con Bau \(Bau\)/)
  assert.match(ctx, /Humor 3 de 3/)
  assert.ok(!ctx.includes('x'.repeat(401)))
})

test('el contexto incluye pizarra, colectivo y misiones', () => {
  const ctx = contextoMiembro('Cosa', {}, [], [{ title: 'Fiesta', summary: 'Fin de año', board_column: 'debate' }],
    [{ display_name: 'León', areas: ['sello', 'dj'] }], ['Monta el atajo'])
  assert.match(ctx, /\[debate\] Fiesta: Fin de año/)
  assert.match(ctx, /León \(sello, dj\)/)
  assert.match(ctx, /Monta el atajo/)
})

test('el día empieza a medianoche de Madrid, en invierno y en verano', () => {
  assert.equal(inicioDiaMadrid(new Date('2026-12-09T01:30:00Z')).toISOString(), '2026-12-08T23:00:00.000Z')
  assert.equal(inicioDiaMadrid(new Date('2026-12-08T22:30:00Z')).toISOString(), '2026-12-07T23:00:00.000Z')
  assert.equal(inicioDiaMadrid(new Date('2026-12-08T23:10:00Z')).toISOString(), '2026-12-08T23:00:00.000Z')
  assert.equal(inicioDiaMadrid(new Date('2026-07-01T21:59:00Z')).toISOString(), '2026-06-30T22:00:00.000Z')
  assert.equal(inicioDiaMadrid(new Date('2026-07-01T22:30:00Z')).toISOString(), '2026-07-01T22:00:00.000Z')
})

test('los mensajes vacíos no se envían', () => {
  assert.equal(limpiarMensaje('   '), null)
  assert.equal(limpiarMensaje(42), null)
  assert.equal(limpiarMensaje(' hola '), 'hola')
  assert.equal(limpiarMensaje('a'.repeat(9000))?.length, 9000)
  assert.equal(limpiarMensaje('a'.repeat(70000))?.length, 60000)
})

test('el contexto incluye lo que tiene prestado', () => {
  const ctx = contextoMiembro('Bau', {}, [], [], [], [], ['Altavoz JBL (hasta el 2026-12-12)'])
  assert.match(ctx, /Material que tiene prestado ahora.*Altavoz JBL \(hasta el 2026-12-12\)/)
})

test('agente: separa la propuesta de idea del texto', () => {
  const r = extraerIdea('Me parece genial.\n\n[[IDEA: Fiesta en barco | Una DANZERS flotante en verano.]]')
  assert.equal(r.texto, 'Me parece genial.')
  assert.deepEqual(r.idea, { title: 'Fiesta en barco', summary: 'Una DANZERS flotante en verano.' })
  assert.equal(extraerIdea('Hola').idea, null)
})

test('agente: el historial recorta mensajes largos y el agente no pide trozos', async () => {
  const { recortarHistorial, AGENTE_SYSTEM } = await import('../supabase/functions/agente/logic.ts')
  assert.equal(recortarHistorial('hola'), 'hola')
  assert.match(recortarHistorial('x'.repeat(5000)), /recortado\]$/)
  assert.match(AGENTE_SYSTEM, /Nunca le pidas que te lo mande por partes/)
})

test('el agente sabe qué día es, tus tareas y tus reuniones', () => {
  const hoy = new Date('2026-12-28T09:00:00Z')
  const ctx = contextoMiembro('Ana', {}, [], [], [], [], [], {
    hoy,
    tareas: [{ title: 'Reservar la sala', due_on: '2026-12-26' }, { title: 'Pedir camisetas', due_on: null }],
    reuniones: [
      { title: 'Reunión de enero', scheduled_at: '2027-01-04T18:00:00Z', status: 'preparada', place: 'Estudio', invitees: null },
      { title: 'Fiesta', scheduled_at: '2027-01-06T18:00:00Z', status: 'propuesta', place: null, invitees: null },
    ],
  })
  assert.match(ctx, /Hoy es lunes, 28 de diciembre de 2026/)
  assert.match(ctx, /Reservar la sala \(para el sábado, 26 de diciembre de 2026, atrasada\)/)
  assert.match(ctx, /Pedir camisetas \(sin fecha\)/)
  assert.match(ctx, /Reunión de enero: lunes, 4 de enero de 2027 a las 19:00 en Estudio/)
  assert.match(ctx, /Fiesta: fecha aún en votación/)
})

test('sin tareas ni reuniones lo dice; si no se han podido leer, no afirma nada', () => {
  assert.match(contextoMiembro('Ana', {}, [], [], [], [], [], { hoy: new Date(), tareas: [], reuniones: [] }), /No tiene tareas[^]*No tiene reuniones/)
  assert.doesNotMatch(contextoMiembro('Ana', {}, [], [], [], []), /No tiene tareas/)
})

test('solo cuentan las reuniones a las que está citado', () => {
  const r = (title: string, invitees: string[] | null) => ({ title, invitees, scheduled_at: '', status: 'preparada', place: null })
  assert.deepEqual(reunionesDe([r('todos', null), r('mía', ['a', 'b']), r('de otros', ['c'])], 'a').map((x) => x.title), ['todos', 'mía'])
})

const libres = [{ id: 'i1', name: 'Cámara Sony' }]
test('el agente propone una tarea, un préstamo o un evento y la marca no se ve', () => {
  const t = extraerPropuesta('Claro.\n\n[[TAREA: Llamar a la sala | 2026-12-28]]', '2026-12-26', libres)
  assert.deepEqual(t, { texto: 'Claro.', propuesta: { tipo: 'tarea', title: 'Llamar a la sala', due_on: '2026-12-28' } })
  assert.deepEqual(extraerPropuesta('[[PRESTAMO: camara sony | Sesión de fotos | 2026-12-30]]', '2026-12-26', libres).propuesta,
    { tipo: 'prestamo', item_id: 'i1', name: 'Cámara Sony', reason: 'Sesión de fotos', due_on: '2026-12-30' })
  assert.deepEqual(extraerPropuesta('[[EVENTO: Sesión en la playa | Sesión | 2027-01-10 | 10:30 | ]]', '2026-12-26', libres).propuesta,
    { tipo: 'evento', title: 'Sesión en la playa', kind: 'sesion', day: '2027-01-10', time: '10:30', place: null })
})

test('una propuesta incompleta o imposible no se enseña, pero la marca se quita', () => {
  for (const mala of ['[[PRESTAMO: Altavoz | Fiesta | 2026-12-30]]', '[[PRESTAMO: Cámara Sony | Fotos | 2027-06-30]]', '[[EVENTO: Bolo | bolo | 2026-02-31 | | ]]', '[[EVENTO: Bolo | bolo | 2026-12-01 | | ]]']) {
    assert.deepEqual(extraerPropuesta(`Vale. ${mala}`, '2026-12-26', libres), { texto: 'Vale.', propuesta: null })
  }
  // Una fecha pasada en una tarea se queda sin fecha: la persona la elige.
  assert.equal((extraerPropuesta('[[TAREA: Recoger discos | 2026-01-01]]', '2026-12-26', libres).propuesta as { due_on: null }).due_on, null)
})
