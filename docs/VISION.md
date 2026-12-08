# Visión — app de gestión del colectivo DANZ

Fuente: explicación del propietario, 08/12/2026. Es la base de la app. Lo marcado
como propuesta es de Claude y está pendiente de aprobación.

## Qué es
Una app de teléfono a la que cualquier miembro del colectivo recurre para
gestionar cualquier cosa del colectivo y crecer con él. Recoge ideas y notas,
gestiona el material, ayuda con el sello y el contenido, toma acta de las
reuniones y aconseja: cómo entendernos entre nosotros, cómo relacionarnos con el
mundo y qué se está haciendo en la industria que nos pueda servir.

## Relación con DANZ Collective App
Son dos apps distintas. DANZ Collective App es la de presentación para el
público (fotos, Arcade, pases, ofertas, DANZPOINTS). Esta es la de gestión
interna. Esta app tiene una pestaña que abre DANZ Collective App. No se fusionan.

## Módulos
1. **Bloc de notas personal.** Cada miembro vuelca ideas cuando le surgen. Notas
   públicas o privadas (D009).
2. **Captura rápida.** Botón en la pantalla de inicio y voz: «anótame esto en
   DANZ» con Siri u «Ok Google» (D013).
3. **Agente personal por miembro (propuesta de diseño).** Un asistente por
   persona que aprende con el uso: guarda en una memoria propia y privada sus
   intereses, áreas, proyectos y forma de trabajar. No se reentrena el modelo:
   aprende mediante esa memoria.
4. **Agente de mesa.** Lee las ideas compartidas y lo que cada agente personal
   tenga permiso para compartir. Hace recuento, mezcla ideas compatibles,
   mantiene la pizarra, propone, recuerda lo importante que quedó aparcado y
   media en los desacuerdos (D010).
5. **Material.** Ropa, piezas de impresión 3D, filamento y cualquier otro
   material: stock, ubicación, préstamos con avisos (D021, D022).
6. **Sello musical.** A definir con los DJs, conversando con la app: lanzamientos,
   calendario, tareas y lo que necesiten.
7. **Contenido.** Se le da material (vídeos, fotos) y propone reels y fechas de
   publicación.
8. **Reuniones.** Graba (con permiso de los asistentes), transcribe y saca un
   acta: qué se habló, qué se propuso, qué se decidió, qué quedó aparcado pero
   no se puede olvidar y tareas con responsable. Para quien no pudo asistir.
9. **Vigía de industria.** Resumen periódico de tendencias y novedades en moda,
   música electrónica, sellos, fiestas e impresión 3D que puedan servirnos.
10. **Invitados VIP.** Pestaña para personas cercanas (allegados, gente con más
    DANZPOINTS, jugadores habituales…), que el colectivo puede dar y quitar.
    Pueden aportar ideas y opiniones, pero no deciden ni ven lo interno. La app
    filtra lo que aportan y solo trae al colectivo lo que merece la pena,
    combinándolo con otras ideas.
11. **WhatsApp exportado.** Resumen semanal del chat del grupo (D014).

## Propuesta técnica (Claude)
- **Fase 1: web app instalable (PWA)**, con el mismo stack que DANZ Collective App
  (React + TypeScript + Vite + Supabase + Vercel). Gratis, una sola versión para
  iPhone y Android y actualizaciones al instante.
  - iPhone: avisos con la app instalada; «Oye Siri, anota en DANZ» mediante un
    Atajo de Apple que dicta y envía la nota sin abrir la app.
  - Android: accesos directos desde el icono (mantener pulsado → «Nueva nota»)
    y botón de compartir. La voz sin abrir la app es más limitada en PWA.
- **Fase 2, si hace falta: envolver la misma app con Capacitor** para publicarla
  como app nativa y conseguir widgets en la pantalla de inicio y comandos de voz
  completos en Android, sin reescribir el código.
- IA: API de Claude con un reparto de modelos para gastar poco: Haiku para
  clasificar y ordenar notas, Sonnet para conversar y para los resúmenes
  semanales, caché de prompts para los perfiles y la Batch API (50 % más barata)
  para los resúmenes nocturnos. Memoria de cada agente en la base de datos, con
  permisos por persona.
- Transcripción de reuniones: primero opciones gratuitas o de código abierto
  (por ejemplo Whisper vía Hugging Face); de pago solo con autorización.
- Contenido: valorar integraciones con herramientas de clips y programación de
  publicaciones (comprobar API, permisos y costes antes de integrar).

## Costes (orientativos, a confirmar)
La API de Claude no tiene plan gratuito (compra mínima de 5 USD). Con el reparto
de modelos anterior y diez miembros usándola a diario, el orden de magnitud
estimado es de unas decenas de dólares al mes. Hosting y base de datos pueden
empezar en planes gratuitos. Nada se activa sin autorización expresa.

## Ampliación (08/12/2026, segunda parte)
- **Notas privadas y agente de mesa:** ver D026.
- **Agente personal personalizable:** nombre, carácter, tono, humor, extensión de
  respuestas, avatar, forma de saludar, horarios de avisos y detalles simpáticos (D027).
- **Conector para ChatGPT/Claude de cada miembro (propuesta):** D028.
- **Reuniones en directo:** temas sugeridos, mediación y tiempos de intervención (D029).
- **VIP:** privilegios también en DANZ Collective App y canal propio de sugerencias con
  capturas y fotos (D030). Ideas para la app pública: sello o portada especial en
  el pasaporte, insignia en el perfil, acceso anticipado a galerías, votar la foto de
  la noche o la portada del álbum, preventa de prendas DANZFLOR, acceso a betas de
  juegos y saludo especial de Yeppo. Nada de acceso a fotos que no podrían ver.
- **Red de contactos profesionales** con valoraciones internas y recomendaciones (D031).
- **WhatsApp:** compartir solo lo importante (D032).
- **Orden de construcción:** D033. **Coste:** D034.
