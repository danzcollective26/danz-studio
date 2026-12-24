# Avisos en el móvil (D058)

Web Push gratis, sin servicios de terceros. En iPhone solo con la app instalada
en la pantalla de inicio (iOS 16.4 o posterior).

## Qué avisa
- Préstamos: el día antes, el mismo día y a los 1, 3 y 7 días de retraso.
- Reuniones: el mismo día, a todo el colectivo.
- Misiones nuevas de las últimas 24 horas (un aviso por persona).
- Horas sin avisos (D083): cada uno las pone en Yo; de serie, de 23:00 a 09:00 (hora de Madrid). En ese
  rato no le llega nada, salvo la prueba que pide él. Lo importante de la noche (comunicados que piden algo
  y votaciones de fecha) se recuerda en la tanda de la mañana.
- Como mucho una tanda al día, a las 10:00 (hora de Madrid en invierno; 11:00 en verano).

## Piezas
- Tabla `studio_push_subscriptions` (migración `20261209160000_studio_avisos.sql`):
  cada uno ve y borra solo las suyas; se registran con `studio_push_subscribe`.
- Edge Function `avisos` (`verify_jwt` desactivado porque hace su propia comprobación):
  - `{"accion":"probar"}` con la sesión del miembro: aviso de prueba a sus móviles.
  - `{"accion":"diario"}` con la cabecera `x-cron-secret`: recordatorios del día.
- Claves VAPID y secreto de la tarea en **Supabase Vault** (`studio_vapid_keys`,
  `studio_avisos_cron`). Solo la clave de servicio los lee, con `studio_avisos_config()`.
  Nunca se guardan en Git. La clave pública está en `src/config.ts`.
- Tarea diaria con `pg_cron` + `pg_net` (se configura en Supabase, no en Git, porque
  depende de extensiones que no existen en la base de pruebas de la CI).

## Cambiar las claves
Si alguna vez se filtran: generar un par nuevo, actualizar `studio_vapid_keys` en Vault
y `VAPID_PUBLIC_KEY` en `src/config.ts`. Los móviles tendrán que volver a activar los avisos.
