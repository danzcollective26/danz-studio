// Ejecuta el Apps Script de verdad contra un Google Calendar y una app de mentira.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const codigo = readFileSync(new URL('../docs/calendario/DANZ_Sello.gs', import.meta.url), 'utf8')
type Bolo = Record<string, unknown> & { id: string }
const dia = 864e5
const enDias = (n: number) => new Date(Math.floor(Date.now() / 36e5) * 36e5 + n * dia)

function mundo() {
  let reloj = Date.now()
  const ahora = () => new Date((reloj += 5000)).toISOString()
  const bolos: Bolo[] = []
  const calendarios = new Map<string, any>()
  const llamadas: string[] = []
  let serie = 0
  function crear(cal: any, titulo: string, inicio: Date, fin: Date, todoDia: boolean, op: any = {}) {
    const ev: any = { id: `g${(serie += 1)}`, titulo, inicio, fin, todoDia, lugar: op.location ?? '', tags: {}, editado: ahora(), series: false }
    const toca = () => { ev.editado = ahora() }
    Object.assign(ev, {
      getId: () => ev.id, getTag: (k: string) => ev.tags[k] ?? null, setTag: (k: string, v: string) => { ev.tags[k] = v; toca() },
      getTitle: () => ev.titulo, setTitle: (t: string) => { ev.titulo = t; toca() }, getLocation: () => ev.lugar, setLocation: (l: string) => { ev.lugar = l; toca() },
      isAllDayEvent: () => ev.todoDia, isRecurringEvent: () => ev.series, getCreators: () => ['c@example.com'],
      getStartTime: () => ev.inicio, getEndTime: () => ev.fin, getAllDayStartDate: () => ev.inicio, getAllDayEndDate: () => ev.fin,
      setTime: (a: Date, b: Date) => { ev.inicio = a; ev.fin = b; ev.todoDia = false; toca() }, setAllDayDates: (a: Date, b: Date) => { ev.inicio = a; ev.fin = b; ev.todoDia = true; toca() },
      getLastUpdated: () => new Date(ev.editado), deleteEvent: () => { cal.eventos = cal.eventos.filter((x: any) => x !== ev) },
    })
    cal.eventos.push(ev)
    return ev
  }
  function calendario(nombre: string) {
    const cal: any = { eventos: [], getId: () => nombre }
    cal.getEvents = () => [...cal.eventos]
    cal.createEvent = (t: string, a: Date, b: Date, op: any) => crear(cal, t, a, b, false, op)
    cal.createAllDayEvent = (t: string, a: Date, b: Date, op: any) => crear(cal, t, a, b, true, op)
    calendarios.set(nombre, cal)
    return cal
  }
  function responder(d: any): any {
    llamadas.push(d.accion)
    if (d.accion === 'estado') return { lanzamientos: [], cuentas: [] }
    if (d.accion === 'bolos') return { bolos: structuredClone(bolos) }
    const b = bolos.find((x) => x.id === d.id)
    if (d.accion === 'vincular_bolo') { Object.assign(b!, { gcal_event_id: d.gcal_event_id, gcal_synced_at: ahora() }); return { ok: true } }
    if (d.accion === 'bolo_desde_google') {
      if (d.borrado) { Object.assign(b!, { gcal_event_id: null, gcal_off: true }); return { ok: true } }
      const t = ahora()
      const fila = { title: d.titulo, starts_at: d.inicio, ends_at: d.fin, all_day: d.todo_dia, place: d.lugar, gcal_event_id: d.gcal_event_id, gcal_synced_at: t, updated_at: t, gcal_off: false }
      if (b) { Object.assign(b, fila); return { ok: true, id: b.id } }
      const id = `desde-google-${bolos.length}`
      bolos.push({ id, ...fila })
      return { ok: true, id }
    }
    throw new Error(d.accion)
  }
  const props: Record<string, string> = { CLAVE: 'x' }
  const errores: string[] = []
  const zona = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d)
  const ctx: any = vm.createContext({
    Date, JSON, Object, String, Error,
    Logger: { log: (t: string) => errores.push(String(t)) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v } }) },
    CalendarApp: { Color: {}, getCalendarsByName: (n: string) => (calendarios.has(n) ? [calendarios.get(n)] : []), createCalendar: calendario },
    UrlFetchApp: { fetch: (_: string, o: any) => { const r = JSON.stringify(responder(JSON.parse(o.payload))); return { getContentText: () => r, getResponseCode: () => 200 } } },
    Utilities: { formatDate: (d: Date) => zona(d), parseDate: (s: string) => new Date(`${s.slice(0, 10)}T11:00:00Z`) },
  })
  vm.runInContext(codigo, ctx)
  const sincronizar = () => { errores.length = 0; ctx.sincronizar(); assert.deepEqual(errores.filter((e) => e.startsWith('Bolos')), []) }
  const app = (b: Partial<Bolo>) => { const f = { id: `app-${bolos.length}`, title: 'Bolo', starts_at: enDias(10).toISOString(), ends_at: null, all_day: false, place: null, gcal_event_id: null, gcal_synced_at: null, gcal_off: false, updated_at: ahora(), ...b } as Bolo; bolos.push(f); return f }
  return { bolos, llamadas, calendarios, sincronizar, app, crear, ahora, cal: () => calendarios.get('DANZ Bolos') }
}

test('bolos: de la app a Google, sin repetir trabajo', () => {
  const m = mundo()
  const b = m.app({ title: 'Bolo en Sol', place: 'Sala Sol' })
  m.sincronizar()
  assert.equal(m.cal().eventos.length, 1)
  assert.equal(m.cal().eventos[0].lugar, 'Sala Sol')
  assert.equal(m.cal().eventos[0].fin - m.cal().eventos[0].inicio, 2 * 36e5)
  m.llamadas.length = 0
  m.sincronizar()
  assert.deepEqual(m.llamadas, ['estado', 'bolos'])
  Object.assign(b, { title: 'Cambiado', updated_at: m.ahora() })
  m.sincronizar()
  assert.equal(m.cal().eventos[0].titulo, 'Cambiado')
  m.bolos.length = 0
  m.sincronizar()
  assert.equal(m.cal().eventos.length, 0)
})

test('bolos: de Google a la app, con cambios y borrado', () => {
  const m = mundo()
  m.sincronizar()
  const ev = m.crear(m.cal(), 'Bolo de Tomy', enDias(5), new Date(+enDias(5) + 36e5), false, { location: 'Sala Luna' })
  m.crear(m.cal(), 'Ensayo semanal', enDias(5), enDias(5), false).series = true
  m.sincronizar()
  assert.equal(m.bolos.length, 1)
  assert.equal(m.bolos[0].place, 'Sala Luna')
  m.sincronizar()
  assert.equal(m.bolos.length, 1)
  ev.setTitle('Bolo de Tomy y León')
  m.sincronizar()
  assert.equal(m.bolos[0].title, 'Bolo de Tomy y León')
  ev.deleteEvent()
  m.sincronizar()
  assert.equal(m.bolos[0].gcal_off, true)
  m.sincronizar()
  assert.equal(m.cal().eventos.filter((e: any) => !e.series).length, 0)
})

test('bolos: si se pierde el calendario entero, se vuelve a llenar y no se despublica nada', () => {
  const m = mundo()
  m.app({}); m.app({ all_day: true, starts_at: '2027-01-15T11:00:00.000Z' })
  m.sincronizar()
  m.calendarios.delete('DANZ Bolos')
  m.sincronizar()
  assert.equal(m.cal().eventos.length, 2)
  assert.ok(m.bolos.every((b) => !b.gcal_off))
})
