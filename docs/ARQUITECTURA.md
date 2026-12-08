# Arquitectura propuesta (no implementada)

- PWA React + TypeScript (mismo stack que DANZ Collective App, para compartir
  conocimiento y, en el futuro, componentes).
- PostgreSQL/Supabase y Vercel como candidatos. No contratar ni desplegar aún.
  Valorar un proyecto Supabase **separado** del de la app pública.
- Módulos separados: dominio, persistencia, integraciones e interfaz.

## Entidades candidatas
Producto, variante, lote, unidad, ubicación, movimiento, reserva, material,
receta/versión, orden de trabajo, tarea, tarifa, registro de trabajo, coste
histórico, colección, proveedor, pedido/canal, préstamo, usuario/rol, auditoría.

## Principios
- Identificadores estables; cantidades con unidades; importes exactos (enteros
  en céntimos o decimal), moneda y tratamiento fiscal explícitos.
- Inventario basado en movimientos: el stock se calcula o se proyecta y siempre
  es reconciliable. Las correcciones son contramovimientos, nunca borrados.
- Movimientos y reservas transaccionales, sin duplicados.
- El coste se congela al registrar cada operación.
- Control de acceso en el servidor, mínimo privilegio, auditoría, copias y
  restauración probada. Entornos local / pruebas / producción aislados; datos
  sintéticos en tests.
- Integración con otras apps solo por API versionada; nunca acceso directo a
  tablas de otra app.
- Shopify: verificar firmas, idempotencia, reintentos, concurrencia y
  reconciliación antes de habilitar escrituras. Primero en sandbox.
- IA sin acceso directo a secretos ni SQL arbitrario: herramientas acotadas,
  auditadas y con confirmación humana.

## Ecosistema DANZ
```
DANZ Collective App (pública)  <── contrato versionado ──>  DANZ Studio (interna)
  fotos, Arcade, pases,                                       producción, stock,
  DANZPOINTS, música                                          armario, mesa de ideas
```
Un único repositorio con las dos apps (monorepo) es una opción futura si llegan a
compartir mucho código. No ahora.
