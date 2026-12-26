# Backlog

## P0 — arranque
- [x] Crear el repositorio `danz-studio` (08/12/2026).
- [x] Estructura inicial, contrato de agentes, documentación y mesa de ideas.
- [x] Visibilidad: público mientras no haya información delicada (D015). Falta el clic del propietario en GitHub.
- [ ] Invitar al segundo responsable (moda) y valorar una organización de GitHub
      con ambos como administradores.
- [ ] Proteger `main` (PR con una aprobación, sin force-push) cuando el plan lo permita.
- [x] Canal móvil y notas privadas: ver D008, D009 y D010.
- [x] Quién está en la mesa: todos los miembros del colectivo (D011).
- [ ] Lista de miembros y sus cuentas (fuera de Git) e invitaciones al repositorio.
- [x] Costes visibles para todos los miembros (D016).

## F0 — Base (rama feat/base)
- [x] PWA instalable, entrada sin contraseña, invitaciones, máximo dos formas de entrar.
- [x] Personalización del agente personal y pestaña a DANZ Collective App.
- [x] Base de datos con permisos y pruebas de permisos con datos sintéticos.
- [ ] Crear proyecto Supabase y publicar en Vercel (requiere autorización; ver PUESTA_EN_MARCHA.md).
- [x] Generar package-lock.json y pasar la CI a npm ci.
- [x] Alta rápida de material con foto (D087), fecha para decidir ideas y paso a tarea (D088), agente con tus tareas y reuniones, carga por partes y pruebas de pantallas (D089).
- [x] Botones y textos cortos, ocho tamaños de letra y foto en las ideas (D091); el agente propone tarea, préstamo o evento (D092).
- [x] Tareas del colectivo, acta que crea tareas, aviso de los lunes y portada real (D086). Falta verlo con un acta y un lunes reales.
- [x] Liberar los móviles de un miembro desde Yo → Estreno (D084).
- [x] Mejora gráfica: Inicio en una pantalla, paleta corta, letra e iconos propios, botones de 44 px (D085).

## P1 — Mesa (primer módulo con código)
- [x] PWA con cuentas por persona, Notas (públicas, privadas, solo para mí) y pizarra en Mesa.
- [x] Agente de mesa v1 (`mesa-review`). Falta la clave de Claude para activarlo.
- [x] Compartir desde WhatsApp a Notas (Android) y adjuntar audios, fotos y vídeos (D051).
- [ ] Transcribir los audios para que el agente de mesa los lea.
- [x] Código personal y función `capturar` para el Atajo de iPhone (D052).
- [ ] Montar el atajo en el iPhone de Cosa y poner su enlace en `VITE_ATAJO_URL`.
- [ ] Revisión automática diaria (pg_cron) en lugar de botón.
- [ ] Agente personal por miembro con memoria y límite diario generoso.
- [ ] Base de datos con permisos por persona (notas privadas visibles solo para su autor); tests de permisos.
- [ ] Revisión privada antes de publicar: aviso solo al autor con propuesta de redacción.
- [ ] Bot de Telegram para captura rápida (D013).
- [ ] Atajo de voz (Siri / Google) y botón de compartir (D013).
- [ ] Subida del chat exportado de WhatsApp y resumen semanal (D014).
- [ ] Pedir consentimiento al grupo de WhatsApp antes de la primera exportación.
- [ ] Acordar glosario, flujos reales y criterios de aceptación; prototipo de UX.
- [x] Desarrollo propio, sin InvenTree (D017).

## P1
- [ ] Autenticación y roles, catálogo, lotes, entradas/salidas, reservas, auditoría;
      tests de invariantes (empezando por el caso de las 20 camisetas).
- [ ] Producción flexible, tareas, costes históricos y calculadora de PVP;
      tests de redondeo y márgenes.

## P2
- [ ] Armario, préstamos, clientes, proveedores, QR, registros de trabajo y pagos informativos.

## P3
- [ ] Ventas físicas, Shopify en sandbox, devoluciones, sincronización, informes y exportaciones.

## P4
- [ ] Asistente con permisos y confirmación, OCR y voz, integración con la app pública por contrato.

## Bolos en Noches (D090)
- [x] Implementado y probado con datos de prueba.
- [x] Migraciones, clave, funciones y tarea de cada 10 minutos en Supabase (25/12/2026).
- [ ] Instalar el Apps Script en la cuenta del sello: `CALENDARIO_TOKEN` aún no existe, así que Google no sincroniza nada.
- [ ] Probar en móvil con un bolo real.

## Copia semanal fuera de Supabase (D093)
- [x] Función, cifrado, tarea semanal, pantalla y programa para abrirla, probados con datos inventados.
- [ ] Instalarla (repositorio privado, migración, función) cuando el propietario confirme el sitio.
- [ ] Hacer la primera copia y abrirla para comprobar que sirve.

## Ideas por evaluar
Muestrario digital, recetas, certificados de ediciones limitadas, reposición,
simulador de tiradas.
