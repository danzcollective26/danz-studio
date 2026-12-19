# Lanzamientos del sello en Google Calendar (D081)

Los lanzamientos del Sello se ven y se pueden cambiar en el calendario **«DANZ Sello»** de la cuenta
del colectivo (danzcollectiveapp@gmail.com). Se sincroniza cada 10 minutos, en los dos sentidos.

| Dónde lo cambias | Qué pasa |
| --- | --- |
| En la app | Sale o se actualiza en Google: título, fecha, fase y notas. |
| En Google, la fecha o el título | Cambia en la app. |
| En Google, un evento nuevo en «DANZ Sello» | Se crea un lanzamiento en fase «Idea». |
| En Google, borrar el evento | El lanzamiento sigue en la app; deja de salir en Google hasta que se le cambie la fecha en la app. |
| En los dos sitios a la vez | Gana la app. |

La fase, las tareas, los enlaces y las notas se gestionan en la app.

## Instalación (una vez, con la cuenta danzcollectiveapp@gmail.com)

1. Entra en https://script.google.com con danzcollectiveapp@gmail.com → **Nuevo proyecto**. Llámalo «DANZ Sello».
2. En **Configuración del proyecto** (rueda dentada), pon la zona horaria **(GMT+01:00) Madrid**.
3. Borra lo que haya en `Código.gs` y pega todo el contenido de `docs/calendario/DANZ_Sello.gs`. Guarda.
4. Arriba, elige la función **crearClave** y pulsa **Ejecutar**. Acepta los permisos.
   Abajo, en el registro, aparece una clave larga. Cópiala.
5. En Supabase → proyecto danz-studio → **Edge Functions → Secrets → Add new secret**:
   nombre `CALENDARIO_TOKEN`, valor la clave copiada. Guarda. (No la pegues en ningún chat.)
6. Vuelve a Apps Script, elige **activar** y pulsa **Ejecutar**. Acepta los permisos de Calendar.
   Se crea el calendario «DANZ Sello» y salen los lanzamientos que tienen fecha.
7. Para que el colectivo lo vea: en Google Calendar → «DANZ Sello» → Configuración y uso compartido →
   **Compartir con personas concretas**, añade el correo de cada uno con el permiso
   «Hacer cambios en eventos» (si quieres que puedan cambiarlo desde Google) o «Ver todos los detalles».

Para pararlo: ejecuta **desactivar** en Apps Script.
