# Registro de decisiones

Estado: **solicitado** (lo pidió el propietario), **propuesta** (falta aprobación),
**aprobada**, **descartada**.

| ID | Decisión | Estado | Fecha |
|---|---|---|---|
| D001 | Proyecto separado de DANZ Collective App, preparado para interoperar. | solicitado | 07/12/2026 |
| D002 | GitHub como punto de colaboración multiagente; permisos equivalentes entre responsables. | solicitado | 07/12/2026 |
| D003 | DANZ Studio como PWA con el stack propuesto en `ARQUITECTURA.md`. | propuesta | 07/12/2026 |
| D004 | Inventario basado en movimientos históricos, destinos flexibles y costes congelados. | propuesta | 07/12/2026 |
| D005 | No contratar servicios ni desplegar producción sin autorización; no cambiar el repo de la app pública. | solicitado | 07/12/2026 |
| D006 | La mesa del colectivo (banco de ideas, pizarra, notas, peticiones, moderación) vive dentro de DANZ Studio, en `mesa/`, y no en la app pública. | propuesta | 08/12/2026 |
| D008 | Canal de la mesa: el que sea más cómodo. WhatsApp es la preferencia si es viable; si no, un apartado dentro de la app de Studio. Propuesta de Claude: la mesa vive como apartado de la PWA de Studio (instalable en el móvil); WhatsApp no se usa como asistente porque desde el 15/01/2026 Meta prohíbe los chatbots de IA de propósito general en su API Business, además de exigir número, aprobación y coste. Telegram queda como atajo opcional de captura rápida. | solicitado / propuesta | 08/12/2026 |
| D009 | Notas privadas: el autor puede marcar una nota como privada y solo la ve él (y el asesor). Las notas privadas **nunca** se guardan en Git; van a una base de datos con permisos por persona. | solicitado | 08/12/2026 |
| D010 | Revisión privada antes de publicar: si el asesor ve que una opinión está fuera de lugar, puede molestar a otra persona o conviene matizarla, se lo dice **en privado solo a su autor** antes de que la vean los demás, con una propuesta de redacción. El autor decide si la cambia, la publica igual o la retira. | solicitado | 08/12/2026 |
| D007 | Repositorio `danzcollective26/danz-studio` creado. El propietario quiere que sea público para facilitar conexiones; se creó privado porque la herramienta usada solo permitía eso. Si pasa a público: ningún dato personal, coste real ni secreto en Git. | solicitado | 08/12/2026 |
| D011 | Participan **todos los miembros del colectivo**, no solo los responsables de Studio. Cada miembro tiene su propia cuenta en la mesa. La parte de producción (stock, costes, tareas) puede tener permisos por rol, que se acordarán aparte. | solicitado | 08/12/2026 |
| D012 | Una persona = una identidad en la mesa. Lo normal es una cuenta por persona; se admite como máximo una segunda forma de acceso (por ejemplo Google y correo) vinculada a la misma persona. Si se pierde o se quiere cambiar, se sustituye sin perder la autoría de sus ideas. | solicitado | 08/12/2026 |
| D013 | Formas de hablar con la mesa: **todas** las de `OPCIONES_MESA.md` apartado A (app en la pantalla de inicio, avisos, atajo de voz, botón de compartir y bot de Telegram). | solicitado | 08/12/2026 |
| D014 | WhatsApp del colectivo: se usará el **chat exportado** («Exportar chat», sin archivos) y se enviará a la mesa periódicamente (por ejemplo semanal) para resumir decisiones, pendientes y desacuerdos y aconsejar. Requiere el consentimiento de todos los miembros del grupo. Los archivos se guardan privados y nunca en Git. Sin conexiones automáticas no oficiales. | solicitado | 08/12/2026 |
| D015 | Repositorio **público** mientras no contenga información delicada (facilita las conexiones). Lo delicado (notas privadas, chats exportados, costes reales, datos personales) vive en la base de datos con permisos, nunca en Git. El cambio de visibilidad lo hace el propietario en GitHub. | solicitado | 08/12/2026 |
| D016 | Costes de producción (proveedores, márgenes, pagos): visibles para **todos los miembros del colectivo** con cuenta; nunca para el público ni en la app pública. | solicitado | 08/12/2026 |
| D017 | El inventario de Studio se **programa desde cero** (no se usa InvenTree); se puede tomar como referencia de diseño. | solicitado | 08/12/2026 |
| D018 | Diez miembros iniciales con cuenta en la mesa. La lista de nombres se guarda en la base de datos, no en Git. | solicitado | 08/12/2026 |
| D019 | Áreas del colectivo: Moda (DANZFLOR), Foto y vídeo, DJs, DANZERS (fiestas), Sello musical, Redes e Impresión 3D. Todos participan en todo, pero cada área tiene uno o varios referentes. La mesa usa estas áreas para clasificar ideas y dirigir preguntas; la asignación de personas a áreas se guarda en la base de datos, no en Git. | solicitado | 08/12/2026 |
| D020 | Propuesta: el inventario de Studio cubre también la impresión 3D (filamento como consumible, piezas impresas como producto, muestra o regalo), no solo textil. | propuesta | 08/12/2026 |
| D021 | Préstamos para **cualquier miembro**: quien coge una prenda o pieza registra para qué (sesión, fiesta, rodaje, uso propio, regalo), dónde estará y cuándo la devuelve. El stock se actualiza al momento y siempre se sabe dónde está cada cosa. | solicitado | 08/12/2026 |
| D022 | Propuesta para que no se olvide: registro en segundos (QR o búsqueda), avisos privados antes y en la fecha de devolución, y recordatorio en la mesa si se retrasa mucho. Incentivos por decidir: puntos internos de confianza (no son DANZPOINTS ni dinero) que suben al registrar y devolver a tiempo y bajan con retrasos; con préstamos vencidos no se pueden coger cosas nuevas hasta devolverlos. | propuesta | 08/12/2026 |
| D023 | Dos apps separadas: DANZ Collective App (presentación al público) y la app de gestión del colectivo (este repo). La app de gestión tiene una pestaña que abre DANZ Collective App. Visión completa en `VISION.md`. | solicitado | 08/12/2026 |
| D024 | Agente personal por miembro, que aprende con una memoria propia y privada, más un agente de mesa común; módulos de sello, contenido, reuniones, vigía de industria e invitados VIP (ver `VISION.md`). | solicitado | 08/12/2026 |
| D025 | Forma de la app: web app instalable (PWA) primero; envoltorio nativo con Capacitor solo si hacen falta widgets o voz completa en Android. | propuesta | 08/12/2026 |
