/**
 * DANZ Studio ↔ Google Calendar (D081)
 * Sincroniza los lanzamientos del sello con el calendario «DANZ Sello» de esta cuenta
 * (danzcollectiveapp@gmail.com), en los dos sentidos, cada 10 minutos.
 *
 * Cómo se instala (una sola vez, ver docs/CALENDARIO.md):
 *   1. Ejecuta «crearClave» y copia la clave del registro en Supabase como CALENDARIO_TOKEN.
 *   2. Ejecuta «activar» y acepta los permisos de Google.
 *
 * Qué se sincroniza:
 *   - App → Google: cada lanzamiento con fecha sale como evento de día entero, con su fase y notas.
 *   - Google → App: si cambias la fecha o el título de un evento, cambia en la app.
 *     Un evento nuevo en «DANZ Sello» crea un lanzamiento en fase «Idea».
 *     Si borras un evento, el lanzamiento sigue en la app pero deja de salir en Google.
 *   - Si se cambia lo mismo en los dos sitios a la vez, gana la app.
 */
const URL_FUNCION = 'https://ltybcnnwinmegbvdseag.supabase.co/functions/v1/calendario';
const NOMBRE_CALENDARIO = 'DANZ Sello';
const ZONA = 'Europe/Madrid';

/** Paso 1: crea la clave compartida con la app. Cópiala del registro de ejecución. */
function crearClave() {
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty('CLAVE');
  if (!clave) {
    clave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('CLAVE', clave);
  }
  Logger.log('Copia esta clave en Supabase → Edge Functions → Secrets, con el nombre CALENDARIO_TOKEN:');
  Logger.log(clave);
}

/** Paso 2: crea el calendario si hace falta y programa la sincronización cada 10 minutos. */
function activar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sincronizar').timeBased().everyMinutes(10).create();
  calendario_();
  sincronizar();
  Logger.log('Listo: el calendario «' + NOMBRE_CALENDARIO + '» se sincroniza con DANZ Studio cada 10 minutos.');
}

/** Para pararlo. */
function desactivar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  Logger.log('Sincronización parada.');
}

function sincronizar() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const cal = calendario_();
    const estado = llamar_({ accion: 'estado' });
    const porId = {};
    estado.lanzamientos.forEach((l) => { porId[l.id] = l; });
    const vistos = {};
    const eventos = cal.getEvents(new Date(Date.now() - 400 * 864e5), new Date(Date.now() + 3 * 365 * 864e5));

    eventos.forEach((ev) => {
      const id = ev.getTag('danzId');
      const fechaEv = deFecha_(ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime());
      if (!id) {
        // Evento nuevo creado en Google: nuevo lanzamiento en la app.
        const r = llamar_({ accion: 'desde_google', gcal_event_id: ev.getId(), titulo: ev.getTitle(), fecha: fechaEv });
        if (r.id) { ev.setTag('danzId', r.id); llamar_({ accion: 'vincular', id: r.id, gcal_event_id: ev.getId() }); vistos[r.id] = true; }
        return;
      }
      const l = porId[id];
      if (!l) { ev.deleteEvent(); return; } // Se borró en la app.
      vistos[id] = true;
      if (!l.release_date || l.gcal_off) {
        ev.deleteEvent();
        llamar_({ accion: 'desde_google', id: id, gcal_event_id: ev.getId(), borrado: true });
        return;
      }
      const sincronizado = l.gcal_synced_at ? Date.parse(l.gcal_synced_at) : 0;
      const cambioApp = Date.parse(l.updated_at) > sincronizado;
      const cambioGoogle = ev.getLastUpdated().getTime() > sincronizado + 2000;
      if (cambioApp || !l.gcal_event_id) {
        ev.setTitle(l.titulo_evento);
        ev.setDescription(l.descripcion_evento);
        ev.setAllDayDate(aFecha_(l.release_date));
        llamar_({ accion: 'vincular', id: id, gcal_event_id: ev.getId() });
      } else if (cambioGoogle) {
        llamar_({ accion: 'desde_google', id: id, gcal_event_id: ev.getId(), titulo: ev.getTitle(), fecha: fechaEv });
      }
    });

    estado.lanzamientos.forEach((l) => {
      if (vistos[l.id] || l.gcal_off) return;
      if (l.gcal_event_id) {
        // Tenía evento y ya no está: se borró en Google.
        llamar_({ accion: 'desde_google', id: l.id, gcal_event_id: l.gcal_event_id, borrado: true });
        return;
      }
      if (!l.release_date) return;
      const ev = cal.createAllDayEvent(l.titulo_evento, aFecha_(l.release_date), { description: l.descripcion_evento });
      ev.setTag('danzId', l.id);
      llamar_({ accion: 'vincular', id: l.id, gcal_event_id: ev.getId() });
    });
  } finally {
    lock.releaseLock();
  }
}

function calendario_() {
  const existentes = CalendarApp.getCalendarsByName(NOMBRE_CALENDARIO);
  if (existentes.length) return existentes[0];
  return CalendarApp.createCalendar(NOMBRE_CALENDARIO, { color: CalendarApp.Color.YELLOW, timeZone: ZONA, summary: 'Lanzamientos del sello DANZ, sincronizados con DANZ Studio.' });
}

function llamar_(datos) {
  const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
  if (!clave) throw new Error('Falta la clave: ejecuta primero «crearClave».');
  const r = UrlFetchApp.fetch(URL_FUNCION, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-calendario-token': clave }, payload: JSON.stringify(datos),
  });
  const texto = r.getContentText() || '{}';
  const j = JSON.parse(texto);
  if (r.getResponseCode() >= 300) throw new Error('DANZ Studio respondió ' + r.getResponseCode() + ': ' + (j.error || texto));
  return j;
}

function aFecha_(s) { return Utilities.parseDate(s, ZONA, 'yyyy-MM-dd'); }
function deFecha_(d) { return Utilities.formatDate(d, ZONA, 'yyyy-MM-dd'); }
