# Encargo para Codex: privilegios VIP en DANZ Collective App

Pega este archivo completo en Codex, en el proyecto
`danzcollective26/danzcollectiveapp`. Trabaja en paralelo con DANZ Studio
(repositorio `danzcollective26/danz-studio`), que se encarga del lado interno.

## Antes de empezar
1. Lee `AGENTS.md`, la issue #62 y `docs/REVISION_Y_PENDIENTES_DANZ_2026-11-15.md`
   de DANZ Collective App. Sus reglas mandan: no romper nada aprobado, trabajar en
   rama, PR con pruebas y sin tocar `main` ni producción sin aprobación del propietario.
2. Revisa RLS y migraciones antes de tocar perfiles, pasaporte, fotos o puntos.
3. Añade esta petición al registro de pendientes con su identificador.

## Objetivo
Que las personas que el colectivo nombre **VIP** se sientan especiales en DANZ
Collective App. El estado VIP lo da y lo quita el colectivo (administradores);
nunca se compra ni se gana automáticamente. Los VIP no deciden nada ni ven datos
internos.

## Propuesta de primer bloque (ajústala tras revisar el código)
1. **Modelo de datos**: marca VIP por usuario (por ejemplo, tabla
   `danz_vip_members` con `user_id`, `granted_by`, `granted_at`, `revoked_at`)
   gestionada solo por administradores con MFA, con RLS y pruebas negativas.
2. **Insignia VIP** en el perfil y **sello o portada especial** en el pasaporte
   DANZERS. Respetar las portadas y diseños ya aprobados: añadir, no sustituir.
3. **Buzón VIP**: formulario para enviar una sugerencia con texto y, opcionalmente,
   una foto o captura, indicando el origen (fiesta, web, prenda). Privado para su
   autor y administradores, como `danz_yeppo_feedback`. Límite de envíos por día.
4. **Acceso anticipado a galerías** de los eventos a los que asistió (por ejemplo,
   24 h antes), sin dar acceso a eventos o fotos que no podría ver.

## Ideas para fases siguientes (no implementar aún)
Votar la foto de la noche o la portada del álbum, preventa de prendas DANZFLOR,
acceso a juegos en beta de ARCADANZ y saludo especial de Yeppo.

## Integración con DANZ Studio (más adelante)
Las sugerencias del buzón VIP llegarán al agente de mesa de DANZ Studio. No
conectes las bases de datos directamente: deja preparado un punto de exportación
de solo lectura para administradores y documenta el formato. El contrato
versionado se acordará en un PR separado en cada repositorio.

## Entrega
PR en rama propia con: comportamiento anterior, cambios, riesgos, pruebas
(`npm test`, `npm run build`, Playwright cuando aplique), qué queda sin probar
en móvil y cómo revertir.
