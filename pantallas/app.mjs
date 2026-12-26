// Abre la app ya compilada en un móvil de mentira, con una base de datos inventada en memoria.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as playwright from 'playwright'
import { build, preview } from 'vite'
import { base } from './datos.mjs'

const NAVEGADOR = process.env.NAVEGADOR ?? 'chromium'
export const MOVILES = { iPhone: { width: 390, height: 844 }, Android: { width: 360, height: 780 } }
const API = 'https://pruebas.supabase.co'
let servidor, navegador, url

export async function arrancar() {
  process.env.VITE_SUPABASE_URL = API
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_de_pruebas_123456'
  const outDir = mkdtempSync(join(tmpdir(), 'pantallas-'))
  await build({ logLevel: 'error', build: { outDir } })
  servidor = await preview({ logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1' } })
  url = `http://127.0.0.1:${servidor.httpServer.address().port}`
  navegador = await playwright[NAVEGADOR].launch()
}
export async function parar() {
  await navegador?.close()
  await servidor?.close()
}

const CABECERAS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range', 'content-type': 'application/json' }
const NO_FILTROS = ['select', 'order', 'limit', 'offset', 'or', 'columns', 'on_conflict']

function cumple(valor, op, dato) {
  if (op === 'eq') return String(valor) === dato
  if (op === 'neq') return String(valor) !== dato
  if (op === 'is') return dato === 'null' ? valor == null : String(valor) === dato
  if (op === 'in') return dato.slice(1, -1).split(',').map((s) => s.replace(/"/g, '')).includes(String(valor))
  if (valor == null) return false
  if (op === 'gte') return String(valor) >= dato
  if (op === 'gt') return String(valor) > dato
  if (op === 'lte') return String(valor) <= dato
  if (op === 'lt') return String(valor) < dato
  return true
}

/**
 * Abre la app con sesión iniciada. `falla` es una expresión con las tablas que darán error;
 * `funciones`, lo que contesta cada función del servidor.
 * Devuelve la página, lo que la app ha escrito y los errores que han salido.
 */
export async function abrir({ movil = 'iPhone', pestana = '', falla, funciones = {} } = {}) {
  const db = base()
  const errores = []
  const escrituras = []
  const contexto = await navegador.newContext({
    viewport: MOVILES[movil], hasTouch: true, serviceWorkers: 'block', locale: 'es-ES', timezoneId: 'Europe/Madrid', reducedMotion: 'reduce',
  })
  await contexto.addInitScript(() => {
    const carga = btoa(JSON.stringify({ sub: 'u1' })).replace(/=/g, '')
    const caduca = Math.floor(Date.now() / 1000) + 900_000
    localStorage.setItem('sb-pruebas-auth-token', JSON.stringify({
      access_token: `a.${carga}.c`, refresh_token: 'r', token_type: 'bearer', expires_in: 900_000, expires_at: caduca,
      user: { id: 'u1', aud: 'authenticated', app_metadata: {}, user_metadata: {} },
    }))
    localStorage.setItem('danz-studio-guia-v2', 'vista')
    // Con los avisos ya activados no sale la hoja que los pide.
    if ('Notification' in window) Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
    else window.Notification = { permission: 'granted' }
  })
  await contexto.route(`${API}/**`, async (ruta) => {
    const peticion = ruta.request()
    const destino = new URL(peticion.url())
    const metodo = peticion.method()
    const responde = (cuerpo, status = 200, mas = {}) => ruta.fulfill({ status, headers: { ...CABECERAS, ...mas }, body: JSON.stringify(cuerpo) })
    if (metodo === 'OPTIONS') return responde({})
    const tabla = destino.pathname.split('/').pop()
    if (destino.pathname.includes('/rpc/')) {
      if (tabla === 'studio_current_member') return responde('m0')
      if (tabla === 'studio_current_role') return responde('admin')
      const datos = peticion.postDataJSON()
      if (!['studio_track', 'studio_offsite_status', 'studio_backup_status'].includes(tabla)) escrituras.push({ metodo: 'RPC', tabla, datos })
      if (tabla === 'studio_accept_idea') {
        db.studio_board_items.find((i) => i.id === datos.p_item).board_column = 'aceptadas'
        const dueno = db.studio_members.find((m) => m.id === datos.p_owner)
        db.studio_shared_tasks.push({ id: 's9', title: datos.p_title, owner_member_id: datos.p_owner, due_on: datos.p_due, done_at: null, board_item_id: datos.p_item, source: 'idea', created_at: new Date().toISOString(), studio_members: dueno ?? null })
      }
      if (tabla === 'studio_offsite_status') return responde([{ has_key: false, key_set_at: null, connected: false, last_at: null, last_files: null, last_bytes: null }])
      return responde(null)
    }
    if (destino.pathname.includes('/functions/') && funciones[tabla]) return responde(funciones[tabla])
    if (!destino.pathname.includes('/rest/')) return responde({ ok: true })
    if (falla?.test(tabla)) return responde({ message: 'fallo de prueba' }, 500)
    const filas = (db[tabla] ??= [])
    const filtros = [...destino.searchParams].filter(([k]) => !NO_FILTROS.includes(k)).map(([k, v]) => [k, ...v.match(/^(not\.)?(\w+)\.(.*)$/s).slice(1)])
    const elegidas = filas.filter((f) => filtros.every(([k, no, op, dato]) => cumple(f[k], op, dato) !== Boolean(no)))
    if (metodo !== 'GET' && metodo !== 'HEAD') {
      const datos = metodo === 'DELETE' ? null : peticion.postDataJSON()
      escrituras.push({ metodo, tabla, datos })
      if (metodo === 'POST') filas.push({ id: `nuevo${filas.length}`, status: 'disponible', has_photo: Boolean(datos.photo_data), updated_at: new Date().toISOString(), ...datos })
      if (metodo === 'PATCH') elegidas.forEach((f) => Object.assign(f, datos, 'photo_data' in datos ? { has_photo: Boolean(datos.photo_data) } : {}))
      if (metodo === 'DELETE') db[tabla] = filas.filter((f) => !elegidas.includes(f))
      if (metodo === 'POST' && peticion.headers().accept?.includes('vnd.pgrst.object')) return responde(filas.at(-1), 201)
      return responde([], metodo === 'POST' ? 201 : 200)
    }
    if (peticion.headers().accept?.includes('vnd.pgrst.object')) return elegidas.length ? responde(elegidas[0]) : responde({ code: 'PGRST116', message: 'none', details: '0 rows' }, 406)
    return responde(elegidas, 200, { 'content-range': `0-${elegidas.length}/${elegidas.length}` })
  })
  const pagina = await contexto.newPage()
  pagina.setDefaultTimeout(8000)
  pagina.on('pageerror', (e) => errores.push(e.message))
  await pagina.goto(`${url}/${pestana ? `?pestana=${pestana}` : ''}`)
  await pagina.locator('nav.tabbar').waitFor()
  // Lo pendiente que se pone delante al abrir se cierra como lo haría cualquiera (si fallan los datos, no sale).
  if (!falla) await pagina.getByRole('button', { name: 'Lo hago luego' }).click()
  return { pagina, errores, escrituras, cerrar: () => contexto.close() }
}
