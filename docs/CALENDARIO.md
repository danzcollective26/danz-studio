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
