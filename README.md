# DANZ Studio

Casa interna del colectivo DANZ. Reúne dos cosas:

1. **DANZ Studio**: herramienta de producción textil (stock, lotes, muestras,
   regalos a DJs, armario y préstamos, tareas de DTF/etiquetado/control de calidad,
   escandallos y precio de venta). Nombre provisional. **Aún no hay aplicación
   programada**: este repositorio arranca con la especificación y el plan.
2. **La mesa del colectivo** (`mesa/`): banco de ideas, pizarra, notas y
   peticiones entre los miembros, ordenada y moderada por Claude. Funciona desde
   el primer día con archivos Markdown, sin necesidad de programar nada.

La app pública [DANZ Collective App](https://github.com/danzcollective26/danzcollectiveapp)
es un proyecto aparte y **no se modifica desde aquí**. Cualquier integración futura
(eventos, armario autorizado, tienda, DANZPOINTS) se hará mediante un contrato
versionado y PR separados en ambos repositorios.

> **Aviso de visibilidad.** Este repositorio puede hacerse público para que otras
> herramientas se conecten con facilidad. Por eso **nunca** se guardan aquí:
> datos personales, conflictos personales con nombres, costes o precios reales de
> proveedores, clientes, facturas, contraseñas, tokens ni claves. Lo delicado va
> fuera de Git (ver `mesa/README.md`).

## Por dónde empezar

| Quiero… | Leer |
|---|---|
| Entender la visión general | `docs/VISION.md` |
| Entender el producto | `docs/PRODUCTO.md` |
| Ver la arquitectura propuesta | `docs/ARQUITECTURA.md` |
| Saber qué está decidido | `docs/DECISIONS.md` |
| Ver qué falta y en qué orden | `docs/BACKLOG.md` |
| Calcular un precio de venta | `docs/ESCANDALLO.md` |
| Poner en marcha la app | `docs/PUESTA_EN_MARCHA.md` |
| Soltar una idea o una nota | `mesa/README.md` |
| Trabajar como agente (Claude, Codex, Gemini…) | `AGENTS.md` |

## Estado

- Propuesto: todo lo descrito en `docs/`.
- Implementado: documentación, plantillas y la base de la app (F0): cuentas por
  invitación, personalización del agente, pestaña a DANZ App y permisos.
- Probado: reglas de dominio, permisos de base de datos en PostgreSQL local y
  vista móvil (390 y 320 px) con datos simulados.
- Publicado: nada todavía (falta crear Supabase y Vercel).
