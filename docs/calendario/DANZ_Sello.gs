/**
 * DANZ Studio ↔ Google Calendar (D081)
 * Sincroniza los lanzamientos del sello con el calendario «DANZ Sello» de esta cuenta
 * (la del sello: danzinrecords@gmail.com), en los dos sentidos, cada 10 minutos.
 * Además (D082): comparte el calendario con los correos de Google que cada miembro pone en «Yo»
 * e invita a su propio calendario a quien le toque cada lanzamiento (secciones o personas).
 *
 * Cómo se instala (una sola vez, ver docs/CALENDARIO.md):
 *   1. En «Servicios» (+), añade «Google Calendar API» (para compartir el calendario solo).
 *   2. Ejecuta «crearClave» y copia la clave del registro en Supabase como CALENDARIO_TOKEN.
 *   3. Ejecuta «activar» y acepta los permisos de Google.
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
    compartir_(cal, estado.cuentas || []);
    const delColectivo = {};
    (estado.cuentas || []).forEach((e) => { delColectivo[e.toLowerCase()] = true; });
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
        invitar_(ev, l.invitados || [], delColectivo);
        llamar_({ accion: 'vincular', id: id, gcal_event_id: ev.getId() });
      } else if (cambioGoogle) {
        llamar_({ accion: 'desde_google', id: id, gcal_event_id: ev.getId(), titulo: ev.getTitle(), fecha: fechaEv });
      } else if (invitar_(ev, l.invitados || [], delColectivo)) {
        llamar_({ accion: 'vincular', id: id, gcal_event_id: ev.getId() });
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
      invitar_(ev, l.invitados || [], delColectivo);
      llamar_({ accion: 'vincular', id: l.id, gcal_event_id: ev.getId() });
    });
  } finally {
    lock.releaseLock();
  }
}

/** Comparte el calendario con los correos del colectivo y deja de compartirlo con quien lo quitó (D082).
 *  Necesita el servicio avanzado «Google Calendar API» (Servicios +). Sin él, se salta y lo dice en el registro. */
function compartir_(cal, correos) {
  if (typeof Calendar === 'undefined') { Logger.log('Para compartir el calendario solo, añade el servicio «Google Calendar API».'); return; }
  const props = PropertiesService.getScriptProperties();
  const antes = JSON.parse(props.getProperty('COMPARTIDOS') || '[]');
  const ahora = correos.map((e) => e.toLowerCase());
  const reglas = (Calendar.Acl.list(cal.getId()).items || []);
  const tienen = {};
  reglas.forEach((r) => { if (r.scope && r.scope.type === 'user') tienen[String(r.scope.value).toLowerCase()] = r.id; });
  ahora.forEach((email) => {
    if (tienen[email]) return;
    try { Calendar.Acl.insert({ role: 'writer', scope: { type: 'user', value: email } }, cal.getId(), { sendNotifications: true }); }
    catch (e) { Logger.log('No se pudo compartir con ' + email + ': ' + e); }
  });
  antes.filter((email) => ahora.indexOf(email) < 0 && tienen[email]).forEach((email) => {
    try { Calendar.Acl.remove(cal.getId(), tienen[email]); } catch (e) { Logger.log('No se pudo dejar de compartir con ' + email + ': ' + e); }
  });
  props.setProperty('COMPARTIDOS', JSON.stringify(ahora));
}

/** Invita al evento a quien le toca; quita solo a gente del colectivo que ya no le toca. Devuelve si cambió algo. */
function invitar_(ev, correos, delColectivo) {
  const quiero = {};
  correos.forEach((e) => { quiero[e.toLowerCase()] = true; });
  const estan = {};
  ev.getGuestList().forEach((g) => { estan[g.getEmail().toLowerCase()] = true; });
  let cambio = false;
  Object.keys(quiero).forEach((e) => { if (!estan[e]) { ev.addGuest(e); cambio = true; } });
  Object.keys(estan).forEach((e) => { if (!quiero[e] && delColectivo[e]) { ev.removeGuest(e); cambio = true; } });
  return cambio;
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
