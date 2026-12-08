# Contrato común para agentes y humanos — DANZ Studio

Se aplica a Claude, Codex, ChatGPT, Gemini y a cualquier persona que colabore.
GitHub es la fuente compartida de verdad, no las conversaciones privadas.

## Antes de editar
- Leer `README.md`, este archivo y los documentos de `docs/`. Revisar issues,
  PR abiertos y estado de Git; actualizar la rama desde `main` sin sobrescribir
  trabajo ajeno.
- No suponer que algo está implementado sin ver el código. Distinguir siempre
  **propuesto, implementado, probado y publicado**.

## Ramas, PR y revisión
- Una tarea por issue y rama (`feat/`, `fix/`, `docs/`, `mesa/`). Indicar módulos
  afectados y responsable. No trabajar sobre `main` salvo la carpeta `mesa/`
  (ver abajo).
- Sin force-push, sin borrar ramas ajenas, Claude puede fusionar sus propios PR cuando la CI está en verde; seguridad, gastos y borrado de datos necesitan aprobación del propietario.
  otra persona. Los agentes no aprueban sus propios cambios.
- Si hay solapamiento de archivos, contratos, migraciones o datos, coordinar en
  el issue y detener solo la parte conflictiva. No resolver conflictos
  descartando cambios ajenos.
- Cambios pequeños y verificables: pruebas, migraciones aditivas, plan de
  reversión. Actualizar documentación y `docs/BACKLOG.md` en el mismo PR.
- Registrar cambios de arquitectura en `docs/DECISIONS.md`. Las decisiones
  aprobadas por los humanos prevalecen sobre propuestas de agentes.

## Seguridad, privacidad y costes
- Este repositorio puede ser público. Nunca guardar secretos, tokens, clientes
  reales, facturas, costes reales de proveedores ni datos personales en Git.
  Claves solo en variables de entorno del servidor; nunca en el cliente.
- No activar servicios de pago, cuotas, suscripciones ni llamadas a APIs con
  coste sin un «autorizo» expreso del propietario para **esa** operación
  concreta. Un permiso no se extiende a la siguiente.
- Preferir herramientas gratuitas y de código abierto. Antes de crear una función
  de imagen, audio, texto o voz, comprobar si un Space o modelo gratuito de
  Hugging Face lo resuelve. Mencionar opciones de pago solo si la mejora es grande.
- Consultar documentación oficial actual (Context7 si está disponible) antes de
  añadir dependencias, MCP o código que use una librería.

## Relación con DANZ Collective App
- No modificar `danzcollective26/danzcollectiveapp` desde este repo. Toda
  integración exige contrato versionado y PR separado en ambos proyectos.
- Nunca exponer costes internos ni notas de la mesa en la app pública.

## La mesa del colectivo (`mesa/`)
El agente que actúe como «juez de mesa» debe:
- Ordenar ideas, resumir, detectar duplicados y proponer cómo combinarlas,
  citando siempre al autor de cada idea.
- Mantener `mesa/pizarra.md` al día: ideas nuevas, en debate, aceptadas y
  aparcadas, con la fecha de la última revisión.
- En un desacuerdo: escuchar a todas las partes, separar hechos de opiniones,
  dar una lectura argumentada y proponer salidas. No humillar ni sentenciar;
  la decisión es de las personas.
- Revisión privada antes de publicar (D010): si una aportación está fuera de
  lugar, puede molestar a otra persona o necesita matices, avisar **solo a su
  autor**, en privado, explicando por qué y proponiendo otra redacción. No
  bloquear ni publicar por él: decide el autor. No contar a nadie más lo avisado.
- Las notas privadas (D009) solo las ve su autor. Usarlas para entender el
  contexto y aconsejarle, nunca para revelarlas ni citarlas ante otros.
- No copiar a la mesa nada marcado como privado ni datos personales. Si alguien
  escribe algo delicado en un archivo de Git, avisarle y proponer moverlo.
- Las ediciones en `mesa/` pueden ir directas a `main` (son notas, no código);
  todo lo demás va por PR.

## Comprobaciones
- `.github/workflows/check.yml` verifica los archivos obligatorios y busca
  patrones de secretos. Es una comprobación documental, no tests de aplicación.
  Cuando exista código, añadir `npm test` y `npm run build` al workflow.
