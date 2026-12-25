# Lanzamientos del sello en Google Calendar (D081)

Los lanzamientos del Sello se ven y se pueden cambiar en el calendario **«DANZ Sello»** de la cuenta
del sello (**danzinrecords@gmail.com**). Se sincroniza cada 10 minutos, en los dos sentidos.

**Unirse (D082):** cada miembro pone su correo de Google en la app, en **Yo → Tu Google Calendar**.
El calendario se le comparte solo (puede ver y cambiar). Si lo quita, se le deja de compartir.

**A quién le salta cada lanzamiento:** en la app, al crearlo o editarlo: todo el colectivo (de serie),
secciones (las áreas de cada miembro) o personas. A las secciones o personas elegidas les llega además
como invitación a su propio calendario. **Recordatorios** (semana antes, día antes, mismo día, fechas de
tareas): llegan como aviso de la app al móvil; cada uno puede apagarlos en Yo → Qué te avisa.

| Dónde lo cambias | Qué pasa |
| --- | --- |
| En la app | Sale o se actualiza en Google: título, fecha, fase y notas. |
| En Google, la fecha o el título | Cambia en la app. |
| En Google, un evento nuevo en «DANZ Sello» | Se crea un lanzamiento en fase «Idea». |
| En Google, borrar el evento | El lanzamiento sigue en la app; deja de salir en Google hasta que se le cambie la fecha en la app. |
| En los dos sitios a la vez | Gana la app. |

La fase, las tareas, los enlaces y las notas se gestionan en la app.

## Instalación (una vez, con la cuenta danzinrecords@gmail.com)

1. Entra en https://script.google.com con **danzinrecords@gmail.com** → **Nuevo proyecto**. Llámalo «DANZ Sello».
2. En **Configuración del proyecto** (rueda dentada), pon la zona horaria **(GMT+01:00) Madrid**.
3. Borra lo que haya en `Código.gs` y pega todo el contenido de `docs/calendario/DANZ_Sello.gs`. Guarda.
   En la columna izquierda, junto a **Servicios**, pulsa **+**, elige **Google Calendar API** y **Añadir**.
4. Arriba, elige la función **crearClave** y pulsa **Ejecutar**. Acepta los permisos.
   Abajo, en el registro, aparece una clave larga. Cópiala.
5. En Supabase → proyecto danz-studio → **Edge Functions → Secrets → Add new secret**:
   nombre `CALENDARIO_TOKEN`, valor la clave copiada. Guarda. (No la pegues en ningún chat.)
6. Vuelve a Apps Script, elige **activar** y pulsa **Ejecutar**. Acepta los permisos de Calendar.
   Se crea el calendario «DANZ Sello» y salen los lanzamientos que tienen fecha.
7. Ya no hace falta compartirlo a mano: cada uno pone su correo en la app (Yo → Tu Google Calendar)
   y en 10 minutos le llega el calendario.

Para pararlo: ejecuta **desactivar** en Apps Script.

## Bolos: calendario «DANZ Bolos» y pestaña Noches (D090)

El mismo script sincroniza los **bolos** de la Agenda con un segundo calendario, **«DANZ Bolos»**, también
compartido con quien puso su correo en Yo. No lee los calendarios personales de nadie.

| Dónde | Qué pasa |
| --- | --- |
| Bolo nuevo en la Agenda | Sale en «DANZ Bolos» y avisa a los administradores. |
| Evento nuevo en «DANZ Bolos» | Entra en la Agenda como bolo y avisa a los administradores. |
| Un administrador pulsa «Publicar» | Sale en Noches, en DANZ Collective App: título, fecha, horas y lugar. Nada más. |
| Cambia el título, la fecha o el lugar | Cambia en los tres sitios sin volver a aprobarlo. |
| Se borra en Google | Sigue en la Agenda; si estaba publicado, se oculta y vuelve a pedir visto bueno. |
| Se borra en la Agenda o deja de ser un bolo | Se quita de Google y de Noches. |

Los eventos que se repiten (series) no se copian. La descripción que se escriba en Google se queda en Google.

### Instalación
1. Migración `20261225150000_studio_bolos_publicos.sql` **antes** de publicar la web (la Agenda lee columnas nuevas).
2. En DANZ Collective App: su migración `20261225140000_danz_studio_nights.sql` y la función `studio-nights`.
3. La clave se genera dentro de Supabase y no la ve nadie. En danz-studio, si no existe ya:
   `select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'studio_noches_token');`
   La otra app solo guarda su huella: `select encode(extensions.digest(public.studio_noches_token(), 'sha256'), 'hex');`
   va a `danz_private.studio_nights_key` (ver el README de `studio-nights`).
4. Publicar las funciones `noches`, `avisos` y `calendario` (las tres con `verify_jwt` desactivado; comprueban ellas).
5. Tarea de cada 10 minutos (se configura en Supabase, no en Git, como la de `docs/AVISOS.md`):
   ```sql
   select cron.schedule('studio-noches', '*/10 * * * *', $$
     select net.http_post(
       url := 'https://ltybcnnwinmegbvdseag.supabase.co/functions/v1/noches',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'studio_avisos_cron')),
       body := '{}'::jsonb)
   $$);
   ```
6. En Apps Script, sustituir el código por el de `docs/calendario/DANZ_Sello.gs` y ejecutar **activar**.
   Si nunca se instaló, seguir antes los pasos 1 a 5 de arriba.

Para pararlo: `select cron.unschedule('studio-noches');`. Lo ya publicado se queda como esté.
