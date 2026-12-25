import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actaPrompt, leerActa, limpiarTrozo, notaParaMesa, puedeRehacerActa, quienEs, tareasParaGuardar } from '../supabase/functions/escuchar/logic.ts'

test('escuchar: quita las frases que Whisper se inventa con silencio', () => {
  assert.equal(limpiarTrozo('Subtítulos realizados por la comunidad de Amara.org'), '')
  assert.equal(limpiarTrozo('  Gracias.  '), '')
  assert.equal(limpiarTrozo('Vale, entonces el sábado montamos el estand a las diez.'), 'Vale, entonces el sábado montamos el estand a las diez.')
})

test('escuchar: lee el acta en JSON y, si no, usa el texto', () => {
  const r = leerActa('Aquí va: {"acta": "RESUMEN\\n- Hablamos del bolo", "ideas": ["Hacer merch del bolo", 3, "ok"]}')
  assert.equal(r.acta, 'RESUMEN\n- Hablamos del bolo')
  assert.deepEqual(r.ideas, ['Hacer merch del bolo'])
  assert.deepEqual(leerActa('Acta sin formato'), { acta: 'Acta sin formato', ideas: [], tareas: [] })
})

test('escuchar: la nota para la Mesa solo sale si hay ideas', () => {
  assert.equal(notaParaMesa('Lunes', []), null)
  assert.match(notaParaMesa('Lunes', ['Una idea']) ?? '', /«Lunes»[\s\S]*- Una idea/)
})

test('escuchar: el prompt lleva título, nombres y transcripción; rehacer espera 2 minutos', () => {
  const p = actaPrompt('Reunión', ['León', 'Cosa'], ['hola', 'adiós'])
  assert.match(p, /León, Cosa/)
  assert.match(p, /hola\nadiós/)
  const ahora = Date.parse('2026-12-14T19:00:00Z')
  assert.equal(puedeRehacerActa(null, ahora), true)
  assert.equal(puedeRehacerActa('2026-12-14T18:59:00Z', ahora), false)
  assert.equal(puedeRehacerActa('2026-12-14T18:55:00Z', ahora), true)
})

test('escuchar: el acta va a la Mesa en notas que caben, con su marca', async () => {
  const { notasActaMesa, marcaReunion } = await import('../supabase/functions/escuchar/logic.ts')
  const corta = notasActaMesa('Lunes', '14 de diciembre', 'RESUMEN\n- Bolo el sábado', 'abcdef12-3456')
  assert.equal(corta.length, 1)
  assert.match(corta[0], /«Lunes»[\s\S]*\[reunión abcdef12\][\s\S]*Bolo el sábado/)
  const larga = notasActaMesa('Lunes', 'hoy', Array.from({ length: 3000 }, (_, i) => `- punto ${i} con algo de texto`).join('\n'), 'abcdef12-3456')
  assert.ok(larga.length >= 2 && larga.length <= 3)
  assert.ok(larga.every((n) => n.length <= 29500 && n.includes(marcaReunion('abcdef12-3456'))))
})

test('escuchar: si el JSON llega cortado, rescata el acta y nunca guarda código roto', () => {
  const cortado = leerActa('{"acta": "RESUMEN\\n- Fiesta en enero\\n- El \\"sello\\" sigue')
  assert.equal(cortado.acta, 'RESUMEN\n- Fiesta en enero\n- El "sello" sigue')
  assert.deepEqual(cortado.ideas, [])
  // Cortado en las ideas: el acta está entera.
  assert.equal(leerActa('{"acta": "RESUMEN\\n- Todo", "ideas": ["Una ide').acta, 'RESUMEN\n- Todo')
  // Cortado justo en una barra o con saltos de línea sin escapar.
  assert.equal(leerActa('{"acta": "Hola\\').acta, 'Hola')
  assert.equal(leerActa('{"acta": "Uno\nDos", "ideas": []}').acta, 'Uno\nDos')
})

test('escuchar: el acta trae tareas; las mal formadas se quedan fuera (D086)', () => {
  const r = leerActa(JSON.stringify({ acta: 'RESUMEN', ideas: [], tareas: [{ texto: ' Reservar  sala ', responsable: 'Ana', fecha: '2026-12-31' }, { texto: 'Luces', responsable: '', fecha: 'el viernes' }, { texto: 'x' }, null, 'nada'] }))
  assert.deepEqual(r.tareas, [{ texto: 'Reservar sala', responsable: 'Ana', fecha: '2026-12-31' }, { texto: 'Luces', responsable: null, fecha: null }])
  assert.match(actaPrompt('Lunes', ['Ana'], ['hola'], { dia: 'lunes, 28 de diciembre', apuntadas: ['Sala'] }), /Día de la reunión: lunes, 28[\s\S]*Tareas ya apuntadas: Sala/)
})

test('escuchar: el responsable solo se pone si no hay dudas (D086)', () => {
  const equipo = [{ id: '1', display_name: 'León' }, { id: '2', display_name: 'Ana Ruiz' }, { id: '3', display_name: 'Ana Gil' }]
  assert.equal(quienEs('leon', equipo), '1')
  assert.equal(quienEs('Ana', equipo), null)
  assert.equal(quienEs('ana gil', equipo), '3')
  assert.equal(quienEs('Pepe', equipo), null)
  assert.equal(quienEs(null, equipo), null)
})

test('escuchar: no repite tareas ni guarda fechas pasadas (D086)', () => {
  const t = tareasParaGuardar([
    { texto: 'Reservar la sala.', responsable: 'Ana', fecha: '2026-12-31' },
    { texto: 'Pedir luces', responsable: 'Ana', fecha: '2026-12-01' },
    { texto: 'pedir luces', responsable: null, fecha: null },
  ], [{ id: 'a', display_name: 'Ana' }], ['Reservar la sala'], '2026-12-28')
  assert.deepEqual(t, [{ title: 'Pedir luces', owner_member_id: 'a', due_on: null }])
})
