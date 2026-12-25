# Puesta en marcha de la base (F0)

Lo que hay programado: app instalable (PWA) con entrada sin contraseña,
invitaciones, como mucho dos formas de entrar por persona, personalización del
agente personal, pestaña a DANZ Collective App y la base de datos con permisos
(incluida la tabla de notas para la fase siguiente). Las pestañas Notas, Mesa y
Material muestran «Próximamente».

Nada de esto está publicado todavía. Para usarla hacen falta estos pasos, que
necesitan tu autorización porque crean recursos en tus cuentas:

## 1. Proyecto Supabase propio (gratis)
1. En [supabase.com/dashboard](https://supabase.com/dashboard) crea un proyecto
   nuevo, por ejemplo `danz-studio`, región Europa. El plan gratuito permite dos
   proyectos activos; el otro es el de DANZ Collective App. Un proyecto gratuito
   se pausa tras una semana sin uso y se reactiva desde el panel.
2. En **SQL Editor**, ejecuta el contenido de
   `supabase/migrations/20261208100000_studio_base.sql`.
3. En **Authentication → URL Configuration**, pon la dirección de la app como
   *Site URL* y añádela a *Redirect URLs*.
4. En **Authentication → Sign In / Providers**, activa **Allow anonymous sign-ins**.
   Es lo que permite entrar solo con el código DANZ, sin correo.
5. Opcional: en **Authentication → Email Templates → Magic Link**, añade
   `{{ .Token }}` para que el correo incluya el código de 6 cifras además del enlace.
6. Copia la *Project URL* y la clave **publishable** (Settings → API Keys).

## 2. Primer administrador
Copia `supabase/seed.example.sql` **fuera del repositorio**, pon tu nombre y un
código secreto de 12 letras o números, y ejecútalo en el SQL Editor. Después abre la
app y escribe ese código: con eso basta, sin correo.

Para el resto de miembros: crea su fila en `studio_members` (role `member`) y
genera su invitación con `select public.studio_create_invitation('<id>')` desde
la app o pídemelo cuando exista el panel de administración. Pasa a cada uno su
código por privado.

## 3. Publicar en Vercel (gratis)
1. En Vercel, importa el repositorio `danzcollective26/danz-studio`
   (Framework: Vite).
2. Variables de entorno: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y,
   si quieres, `VITE_DANZ_APP_URL`.
3. Despliega y abre la dirección en el móvil → «Añadir a pantalla de inicio».

## Comprobaciones
- `npm test`: reglas de dominio.
- `npm run test:pantallas`: abre la app en un móvil de mentira con datos inventados (`NAVEGADOR=webkit` para el motor del iPhone).
- `npm run build`: compilación.
- `supabase/tests/permissions.sql`: permisos con datos sintéticos (lo ejecuta la
  CI en un PostgreSQL limpio).

## 4. Conectar la IA (agente de mesa)
1. Crea una clave en [platform.claude.com](https://platform.claude.com) → API Keys
   y compra el mínimo de créditos (5 USD). En **Limits** pon un límite de gasto
   mensual (por ejemplo 20 USD): es un tope real, no solo un aviso.
2. En Supabase → **Edge Functions → Secrets**, añade `ANTHROPIC_API_KEY` con esa
   clave. Nunca la pegues en el chat, en Git ni en la app.
3. Opcional: `MESA_MODEL` para cambiar de modelo (por defecto `claude-haiku-5-5`,
   el más barato).
4. En la app, pestaña Mesa → «Revisar notas ahora» (solo administradores).
