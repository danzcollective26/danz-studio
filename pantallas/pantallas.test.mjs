// Pruebas de pantallas (D089): abren la app de verdad en un móvil de mentira y tocan lo principal.
// `npm run test:pantallas` usa Chromium (Android); con NAVEGADOR=webkit, el motor de Safari (iPhone).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { abrir, arrancar, MOVILES, parar } from './app.mjs'
import { dia, FOTO } from './datos.mjs'

before(arrancar)
after(parar)

const PANTALLAS = {
  inicio: null, notas: 'Notas', mesa: 'Mesa', material: 'Material', agente: null, reuniones: 'Reuniones', comunicados: 'Comunicados',
  contactos: 'Contactos', agenda: 'Agenda', sello: 'Sello', llamada: null, tareas: 'Tareas', yo: null,
}
const foto = { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(FOTO.split(',')[1], 'base64') }

for (const movil of Object.keys(MOVILES)) {
  test(`todas las pantallas se abren bien en ${movil}`, { concurrency: 4 }, async (t) => {
    await Promise.all(Object.entries(PANTALLAS).map(([pestana, titulo]) => (
      t.test(pestana, async () => {
        const { pagina, errores, cerrar } = await abrir({ movil, pestana })
        const h1 = pagina.locator('main h1').first()
        await h1.waitFor()
        if (titulo) assert.match(await h1.innerText(), new RegExp(titulo, 'i'))
        await pagina.waitForLoadState('networkidle')
        assert.equal(await pagina.getByText('No se ha podido').count(), 0, 'no hay avisos de fallo')
        const { sobra, pequenos } = await pagina.evaluate(() => ({
          sobra: document.documentElement.scrollWidth - window.innerWidth,
          pequenos: [...document.querySelectorAll('main button, main a.button, nav button')]
            .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5) })
            .map((b) => b.textContent.trim().slice(0, 40)),
        }))
        assert.ok(sobra <= 0, `se sale ${sobra} px por la derecha`)
        assert.deepEqual(pequenos, [], 'todo lo que se toca mide al menos 44 px')
        assert.deepEqual(errores, [])
        await cerrar()
      })
    )))
  })
}

test('si algo no se puede cargar, Inicio lo dice y no afirma que estés al día', async () => {
  const { pagina, cerrar } = await abrir({ falla: /studio_meetings|studio_shared_tasks/ })
  await pagina.getByText('No se ha podido cargar').first().waitFor()
  assert.equal(await pagina.getByText('Estás al día').count(), 0)
  await cerrar()
})

test('Material: dos objetos seguidos, el primero con foto', async () => {
  const { pagina, errores, escrituras, cerrar } = await abrir({ pestana: 'material' })
  await pagina.getByRole('button', { name: '+ Añadir' }).click()
  await pagina.getByLabel('Hacer foto').setInputFiles(foto)
  await pagina.getByAltText('Foto elegida').waitFor()
  await pagina.getByLabel('¿Qué es?').fill('Mesa de mezclas')
  await pagina.getByRole('button', { name: 'DJ', exact: true }).click()
  await pagina.getByRole('button', { name: 'Guardar y otra' }).click()
  await pagina.getByText('1 guardada').waitFor()
  assert.equal(await pagina.getByAltText('Foto elegida').count(), 0, 'la foto no pasa al siguiente')
  await pagina.getByLabel('¿Qué es?').fill('Cascos')
  await pagina.getByRole('button', { name: 'Guardar y otra' }).click()
  await pagina.getByText('2 guardadas').waitFor()
  await pagina.getByRole('button', { name: 'He terminado' }).click()
  await pagina.getByText('2 cosas nuevas en el inventario').waitFor()
  await pagina.getByRole('button', { name: 'Cascos' }).waitFor()
  const altas = escrituras.filter((e) => e.tabla === 'studio_items').map((e) => e.datos)
  assert.equal(altas.length, 2)
  assert.match(altas[0].photo_data, /^data:image\/jpeg;base64,/)
  assert.equal(altas[1].photo_data, null)
  assert.deepEqual(altas.map((a) => a.category), ['dj', 'dj'], 'el tipo se queda puesto')
  assert.deepEqual(errores, [])
  await cerrar()
})

test('Mesa: poner fecha a una idea y aceptarla deja una tarea', async () => {
  const { pagina, errores, escrituras, cerrar } = await abrir({ pestana: 'mesa' })
  await pagina.getByRole('button', { name: 'Abrir Idea nueva' }).click()
  await pagina.getByRole('button', { name: '1 semana' }).click()
  await pagina.getByText(/^\s*Se decide el/).waitFor()
  assert.deepEqual(escrituras.at(-1), { metodo: 'PATCH', tabla: 'studio_board_items', datos: { decide_by: dia(7) } })
  await pagina.getByRole('button', { name: 'Aceptar', exact: true }).click()
  await pagina.getByLabel('Quién').selectOption({ label: 'Persona B' })
  await pagina.locator('form').getByRole('button', { name: 'Aceptar', exact: true }).click()
  await pagina.getByText('En marcha:').waitFor()
  assert.deepEqual(escrituras.at(-1), { metodo: 'RPC', tabla: 'studio_accept_idea', datos: { p_item: 'i2', p_title: 'Pedir dos presupuestos.', p_owner: 'm1', p_due: null } })
  await pagina.getByText('Persona B · Sin fecha').waitFor()
  assert.deepEqual(errores, [])
  await cerrar()
})

test('Inicio avisa de la idea que toca decidir y lleva a ella', async () => {
  const { pagina, cerrar } = await abrir()
  const mas = pagina.getByRole('button', { name: /^Ver \d+ más/ })
  await pagina.getByText('Mirando qué hay…').waitFor({ state: 'detached' })
  if (await mas.count()) await mas.click()
  await pagina.getByRole('button', { name: /Toca decidir «Idea con prisa»/ }).click()
  await pagina.getByRole('heading', { name: 'Idea con prisa' }).waitFor()
  await cerrar()
})

test('Tareas: quedarse una sin dueño y terminar una propia', async () => {
  const { pagina, escrituras, cerrar } = await abrir({ pestana: 'tareas' })
  await pagina.getByRole('checkbox', { name: 'Hecha: Tarea atrasada' }).click()
  await pagina.getByText('Hechas esta semana').waitFor()
  assert.ok(escrituras.at(-1).datos.done_at)
  await pagina.getByRole('button', { name: /^Sin dueño/ }).click()
  await pagina.getByRole('button', { name: 'Me la quedo' }).click()
  await pagina.getByText('Todas tienen dueño.').waitFor()
  assert.deepEqual(escrituras.at(-1).datos, { owner_member_id: 'm0' })
  await cerrar()
})

test('Mesa: poner una foto a una idea y verla', async () => {
  const { pagina, errores, escrituras, cerrar } = await abrir({ pestana: 'mesa' })
  await pagina.getByRole('button', { name: 'Abrir Idea nueva' }).click()
  await pagina.getByRole('button', { name: 'Foto', exact: true }).click()
  await pagina.getByLabel('Hacer foto').setInputFiles(foto)
  await pagina.getByAltText('Foto de Idea nueva').waitFor()
  const cambio = escrituras.find((e) => e.tabla === 'studio_board_items')
  assert.match(cambio.datos.photo_data, /^data:image\/jpeg;base64,/)
  await pagina.getByRole('button', { name: 'Cambiar foto' }).waitFor()
  assert.deepEqual(errores, [])
  await cerrar()
})

const PROPUESTAS = [
  {
    propuesta: { tipo: 'tarea', title: 'Llamar a la sala', due_on: null }, boton: 'Crear tarea', hecho: 'Apuntada en Tareas.',
    cambia: (p) => p.getByLabel('Para cuándo').fill(dia(2)),
    escribe: { metodo: 'POST', tabla: 'studio_shared_tasks', datos: { title: 'Llamar a la sala', owner_member_id: 'm0', due_on: dia(2), created_by: 'm0' } },
  },
  {
    propuesta: { tipo: 'prestamo', item_id: 'it2', name: 'Cámara', reason: 'Sesión de fotos', due_on: dia(3) }, boton: 'Me lo llevo', hecho: 'Te lo llevas.',
    escribe: { metodo: 'RPC', tabla: 'studio_take_item', datos: { p_item: 'it2', p_reason: 'Sesión de fotos', p_due: dia(3) } },
  },
  {
    propuesta: { tipo: 'evento', title: 'Viaje a la feria', kind: 'viaje', day: dia(9), time: null, place: null }, boton: 'Añadir', hecho: 'Ya está en la Agenda',
    escribe: { metodo: 'POST', tabla: 'studio_events', datos: { title: 'Viaje a la feria', kind: 'viaje', all_day: true, ends_at: null, place: null, notes: null, created_by: 'm0' } },
  },
]
for (const { propuesta, boton, hecho, cambia, escribe } of PROPUESTAS) {
  test(`Agente: propone ${propuesta.tipo} y solo se guarda al confirmar`, async () => {
    const { pagina, errores, escrituras, cerrar } = await abrir({ pestana: 'agente', funciones: { agente: { ok: true, respuesta: 'Te lo preparo.', propuesta, id: 'x1', restantes: 20 } } })
    await pagina.getByLabel('Tu mensaje').fill('Apúntamelo')
    await pagina.getByRole('button', { name: 'Enviar' }).click()
    const guardar = pagina.getByRole('button', { name: boton, exact: true })
    await guardar.waitFor()
    assert.equal(escrituras.length, 0, 'antes de confirmar no se guarda nada')
    await cambia?.(pagina)
    await guardar.click()
    await pagina.getByText(hecho).waitFor()
    const { starts_at, ...datos } = escrituras[0].datos
    assert.deepEqual({ ...escrituras[0], datos }, escribe)
    if (propuesta.tipo === 'evento') assert.ok(starts_at.startsWith(dia(9)))
    assert.deepEqual(errores, [])
    await cerrar()
  })
}

test('Copias: la llave privada se descarga y solo se sube la pública', async () => {
  const { pagina, errores, escrituras, cerrar } = await abrir({ pestana: 'yo' })
  pagina.on('dialog', (d) => void d.accept())
  const descarga = pagina.waitForEvent('download', { timeout: 20_000 })
  await pagina.getByRole('button', { name: 'Crear llave' }).click()
  const archivo = JSON.parse(readFileSync(await (await descarga).path(), 'utf8'))
  await pagina.getByText('Llave lista. La copia sale').waitFor()
  const { p_key: subida } = escrituras.find((e) => e.tabla === 'studio_offsite_set_key').datos
  assert.deepEqual(Object.keys(subida).sort(), ['e', 'kty', 'n'])
  assert.equal(archivo.privada.n, subida.n)
  assert.ok(archivo.privada.d)
  assert.deepEqual(errores, [])
  await cerrar()
})
