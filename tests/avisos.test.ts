import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoPrestamo, avisosComentario, avisosComunicado, avisosEstreno, avisosEvento, avisosLlamada, avisosMisiones, avisosPendientes, avisosReunion, hoyMadrid, mismoSecreto, avisosReunionCita, avisosVotar, avisosConfirmar, comunicadoAvisa, categoria, enSilencio, quiere } from '../supabase/functions/avisos/logic.ts'

const p = (due_on: string) => ({ member_id: 'm', due_on, item: 'Altavoz' })

test('los préstamos avisan el día antes, el mismo día y a los 1, 3 y 7 días de retraso', () => {
  const hoy = '2026-12-09'
  assert.match(avisoPrestamo(p('2026-12-10'), hoy)!.title, /Mañana vence «Altavoz»/)
  assert.match(avisoPrestamo(p('2026-12-09'), hoy)!.title, /Hoy vence/)
  assert.match(avisoPrestamo(p('2026-12-08'), hoy)!.title, /1 día de retraso/)
  assert.match(avisoPrestamo(p('2026-12-06'), hoy)!.title, /3 días de retraso/)
  assert.match(avisoPrestamo(p('2026-12-02'), hoy)!.title, /7 días de retraso/)
  assert.equal(avisoPrestamo(p('2026-12-12'), hoy), null)
  assert.equal(avisoPrestamo(p('2026-12-07'), hoy), null)
  assert.equal(avisoPrestamo(p('2026-12-10'), hoy)!.url, '/?pestana=material')
})

test('la reunión avisa a todos con la hora de Madrid', () => {
  const avisos = avisosReunion({ title: 'Diciembre', scheduled_at: '2026-12-09T19:00:00Z', place: 'Estudio' }, ['a', 'b'])
  assert.equal(avisos.length, 2)
  assert.match(avisos[0].body, /A las 20:00 en Estudio/)
})

test('las misiones nuevas se agrupan en un aviso por persona', () => {
  const avisos = avisosMisiones([{ member_id: 'a', title: 'Uno' }, { member_id: 'a', title: 'Dos' }, { member_id: 'b', title: 'Tres' }])
  assert.equal(avisos.length, 2)
  assert.equal(avisos[0].title, 'Tienes 2 misiones nuevas')
  assert.equal(avisos[1].body, 'Tres')
})

test('fecha de Madrid y secreto', () => {
  assert.equal(hoyMadrid(new Date('2026-12-09T23:30:00Z')), '2026-12-10')
  assert.ok(mismoSecreto('abc123', 'abc123'))
  assert.ok(!mismoSecreto('abc123', 'abc124'))
  assert.ok(!mismoSecreto('', ''))
})

test('el comunicado avisa a todos menos a quien lo envía', () => {
  const avisos = avisosComunicado({ id: 'c1', title: 'Cambio de llaves', body: 'La llave la tiene León', important: true, autor: 'Cosa' }, ['a', 'b', 'c'], 'a')
  assert.equal(avisos.length, 2)
  assert.equal(avisos[0].title, '❗ Cosa: Cambio de llaves')
  assert.equal(avisos[0].url, '/?pestana=comunicados&id=c1')
  const largo = avisosComunicado({ id: 'c2', title: 'T', body: 'x'.repeat(300), important: false, autor: 'B' }, ['a'], 'z')
  assert.equal(largo[0].body.length, 138)
})

test('el evento del día no avisa a quien dijo que no', () => {
  const avisos = avisosEvento({ id: 'e', title: 'Bolo', starts_at: '2026-12-12T22:00:00Z', all_day: false, place: 'Sala Sol' }, ['a', 'b', 'c'], ['b'])
  assert.deepEqual(avisos.map((a) => a.member_id), ['a', 'c'])
  assert.match(avisos[0].body, /A las 23:00 · Sala Sol/)
})

test('llamada: avisa a todos menos a quien la abre', () => {
  const a = avisosLlamada({ id: 'c1', kind: 'voz', topic: 'Cartel', autor: 'Cosa' }, ['m1', 'm2', 'm3'], 'm1')
  assert.deepEqual(a.map((x) => x.member_id), ['m2', 'm3'])
  assert.match(a[0].title, /Cosa ha abierto una llamada/)
  assert.equal(a[0].url, '/?pestana=llamada')
})

test('estreno: sin novedades no molesta al admin', () => {
  assert.equal(avisosEstreno(['a'], { dentro: 2, total: 9, opiniones: 0, fallos: 0, activos: 0 }).length, 0)
  const [aviso] = avisosEstreno(['a'], { dentro: 3, total: 9, opiniones: 2, fallos: 1, activos: 3 })
  assert.match(aviso.body, /3\/9 dentro · 3 activos ayer · 2 opiniones nuevas · 1 fallo/)
})

test('pendientes: recuerda a quien falta y avisa del punto', () => {
  const a = avisosPendientes({ id: 'x', title: '¿Vienes?', deadline: '2026-12-10T19:00:00Z', penalty: true, options: ['Sí', 'No'] }, ['b'])
  assert.equal(a.length, 1)
  assert.match(a[0].title, /Te falta responder/)
  assert.match(a[0].body, /20:00.*pierdes 1 punto/)
})

test('comentario: avisa al autor de la idea y a quien comentó, sin repetir ni a uno mismo', () => {
  const a = avisosComentario({ item_id: 'i', titulo: 'Barco', autor: 'Tomy', texto: 'Me apunto' }, ['leon', 'mike', 'leon', 'tomy'], 'tomy')
  assert.deepEqual(a.map((x) => x.member_id), ['leon', 'mike'])
  assert.equal(a[0].url, '/?pestana=mesa&id=i')
})

test('reuniones con cita: propuesta, fijada y empieza, nunca a quien la lanza', () => {
  const r = { id: 'r1', title: 'Reunión de enero', scheduled_at: '2026-12-18T19:00:00Z', autor: 'Cosa' }
  const p = avisosReunionCita('propuesta', r, ['cosa', 'leon', 'leon', 'tomy'], 'cosa')
  assert.deepEqual(p.map((a) => a.member_id), ['leon', 'tomy'])
  assert.match(p[0].title, /Cosa propone reunión/)
  assert.equal(p[0].url, '/?pestana=reuniones&id=r1')
  const f = avisosReunionCita('fijada', r, ['leon'], 'cosa')
  assert.match(f[0].body, /20:00/)
  assert.match(avisosReunionCita('empieza', r, ['leon'], 'cosa')[0].body, /desde casa/)
  assert.equal(avisosVotar({ id: 'r1', title: 'Reunión' }, ['leon'])[0].tag, 'votar-r1')
})

test('solo decisiones importantes: comunicados importantes, con respuesta o con plazo; confirmar asistencia', () => {
  assert.equal(comunicadoAvisa({ important: false, options: null, deadline: null }), false)
  assert.equal(comunicadoAvisa({ important: true, options: null, deadline: null }), true)
  assert.equal(comunicadoAvisa({ important: false, options: ['Sí', 'No'], deadline: null }), true)
  assert.equal(comunicadoAvisa({ important: false, options: [], deadline: '2026-12-20T10:00:00Z' }), true)
  const a = avisosConfirmar({ id: 'r1', title: 'Reunión', scheduled_at: '2026-12-15T19:00:00Z' }, ['leon'])
  assert.match(a[0].title, /Confirma tu asistencia/)
  assert.match(a[0].body, /martes 15 a las 20:00/)
  assert.equal(a[0].url, '/?pestana=reuniones&id=r1')
})

test('cada uno elige sus avisos; votación y fecha fijada llegan siempre', () => {
  assert.equal(categoria('reunion-fijada-r1'), 'siempre')
  assert.equal(categoria('reunion-propuesta-r1'), 'siempre')
  assert.equal(categoria('reunion-empieza-r1'), 'empieza')
  assert.equal(categoria('reunion-2026-12-15T19:00:00Z'), 'recordatorios')
  assert.equal(categoria('comunicado-normal-c1'), 'comunicados_todos')
  assert.equal(categoria('pendiente-c1'), 'comunicados')
  assert.equal(quiere({ eventos: false, recordatorios: false }, 'reunion-fijada-r1'), true)
  assert.equal(quiere(null, 'evento-e1'), true)
  assert.equal(quiere(null, 'prestamo-JBL'), false)
  assert.equal(quiere({ material: true }, 'prestamo-JBL'), true)
  assert.equal(quiere({ eventos: false }, 'evento-e1'), false)
  assert.equal(avisosComunicado({ id: 'c', title: 't', body: 'b', important: false, autor: 'Cosa', normal: true }, ['a'], 'x')[0].tag, 'comunicado-normal-c')
})

test('horas sin avisos: hora de Madrid, cruzan la medianoche y de serie de 23:00 a 09:00', () => {
  const a = (iso: string) => new Date(iso)
  assert.equal(enSilencio(null, a('2026-12-24T22:30:00Z')), true) // 23:30 en Madrid
  assert.equal(enSilencio(undefined, a('2026-12-24T07:59:00Z')), true) // 08:59
  assert.equal(enSilencio({}, a('2026-12-24T08:00:00Z')), false) // 09:00 justas
  assert.equal(enSilencio({}, a('2026-07-01T21:00:00Z')), true) // 23:00 en verano
  const siesta = { quietFrom: '15:00', quietTo: '17:00' }
  assert.equal(enSilencio(siesta, a('2026-12-24T15:00:00Z')), true)
  assert.equal(enSilencio(siesta, a('2026-12-24T22:30:00Z')), false)
  assert.equal(enSilencio({ quietFrom: '09:00', quietTo: '09:00' }, a('2026-12-24T03:00:00Z')), false)
  assert.equal(enSilencio({ quietFrom: 'mal', quietTo: 7 }, a('2026-12-24T22:30:00Z')), true)
})
