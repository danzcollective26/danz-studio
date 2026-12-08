# Atajo de iPhone «Compartir con DANZ»

Apple no deja que una web app aparezca en el menú Compartir. Un Atajo sí. Se
monta una vez en el iPhone de Cosa, se comparte por enlace de iCloud y cada
miembro lo instala y pega su código personal (pestaña «Yo» de la app).

Dirección que usa el atajo:
`https://ltybcnnwinmegbvdseag.supabase.co/functions/v1/capturar`

## Montarlo (Cosa, una vez, unos 5 minutos)
1. Abre la app **Atajos** → «+» para crear uno nuevo. Nómbralo **Compartir con DANZ**.
2. Toca el icono de información (ⓘ) → activa **Mostrar en hoja de compartir**.
   En «Tipos de hoja de compartir» deja: Archivos multimedia, Imágenes, Texto, URL.
3. Añade la acción **Texto** y escribe dentro: `PEGA_AQUÍ_TU_CODIGO`.
   (Al compartir el atajo, esto será la pregunta de importación.)
4. Añade **Obtener contenido de URL**:
   - URL: la dirección de arriba.
   - Método: **POST**.
   - Cuerpo de la solicitud: **Formulario**.
   - Campo `token` (texto) → variable **Texto** del paso 3.
   - Campo `archivo` (archivo) → **Entrada del atajo**.
   - Campo `texto` (texto) → **Entrada del atajo** (para cuando se comparte un mensaje).
5. Añade **Obtener valor del diccionario**: clave `mensaje`.
6. Añade **Mostrar notificación** con ese valor.
7. Toca **Compartir** → **Copiar enlace de iCloud**. En «Configurar» marca que el
   texto del paso 3 se pregunte al importar, con la pregunta «Pega tu código de DANZ Studio».
8. Pasa el enlace a Claude para ponerlo en la app (variable `VITE_ATAJO_URL` en Vercel).

## Usarlo (cada miembro)
1. En la app, pestaña **Yo** → «Crear mi código del atajo» → Copiar.
2. Abre el enlace del atajo → Añadir atajo → pega el código.
3. En WhatsApp: mantén pulsado un audio o foto → Compartir → **Compartir con DANZ**.
   Aparece «Guardado en DANZ ✓». La nota llega como **privada**.

## Seguridad
- El código es personal: quien lo tenga puede crear notas a tu nombre (nada más:
  no puede leer). Si se pierde, crea uno nuevo en «Yo» y el anterior deja de valer.
- Límite de 60 envíos por hora y persona; solo audio, foto, vídeo (25 MB) y texto.
