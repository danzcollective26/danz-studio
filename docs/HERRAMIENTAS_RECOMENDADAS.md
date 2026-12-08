# Herramientas y proyectos recomendados para DANZ Studio

Revisión del 08/12/2026. Todo es propuesta: cada dependencia se añade solo
cuando se programe el módulo que la necesita, comprobando antes su
documentación actual (Context7) y su licencia. Prioridad a lo gratuito y de
código abierto (`AGENTS.md`).

## 1. Conexiones que ya tienes (nada que instalar)
Son de tu cuenta de Claude, no de cada proyecto, así que sirven igual aquí:
Supabase, Vercel, Sentry, Figma, Hugging Face, Context7, Notion, Linear, Canva,
Metricool, OpusClip y Google Drive / Calendar.

| Conexión | Uso en Studio |
|---|---|
| Supabase | Base de datos, permisos, funciones del servidor para los agentes. |
| Vercel | Publicación automática con cada cambio aprobado. |
| Sentry | Avisos de errores reales en los móviles del colectivo (como en DANZ App). |
| Hugging Face | Transcripción gratuita (Whisper) y otros modelos libres. |
| Metricool / OpusClip / Canva | Módulo de contenido: clips, calendario de publicación y diseños. |
| Google Calendar | Reuniones, fiestas y fechas de entrega. |
| Figma | Diseño de pantallas antes de programarlas. |

## 2. Para los agentes (núcleo de la app)
| Proyecto | Para qué | Coste |
|---|---|---|
| API de Claude + herramienta de memoria | Agente personal con memoria propia por miembro y agente de mesa. | De pago por uso (presupuesto aprobado, D041). |
| Supabase Edge Functions | Donde viven los agentes: el navegador nunca ve claves ni notas privadas. | Gratis en el plan actual. |
| pgvector (incluido en Supabase) | Buscar ideas parecidas entre cientos de notas para mezclarlas, enviando al modelo solo lo relevante (menos coste). | Gratis. |
| Supabase Realtime | La pizarra se actualiza sola en todos los móviles. | Gratis. |
| SDK oficial de MCP en TypeScript | Conector para que cada uno use su propio ChatGPT o Claude con la app (D028). Claude permite un conector propio incluso en el plan gratuito; ChatGPT, en sus planes con conectores. | Gratis. |

## 3. Para el móvil
| Proyecto | Para qué | Coste |
|---|---|---|
| Web Push con claves VAPID + Edge Function (guía oficial de Supabase) | Avisos en el móvil: préstamos, preguntas, ideas nuevas. En iPhone funciona con la app instalada. | Gratis. |
| `barcode-detector` (zxing-wasm) o `@yudiel/react-qr-scanner` | Escanear el QR de prendas, piezas 3D y cajas con la cámara. | Gratis, código abierto. |
| Atajos de Apple + manifiesto de la app | «Oye Siri, anota en DANZ» y accesos directos al mantener pulsado el icono. | Gratis. |
| `vite-plugin-pwa` (Workbox) | Gestión avanzada sin conexión y actualizaciones. Ahora usamos un service worker propio y sencillo; adoptarlo solo si confirma compatibilidad con Vite 8. | Gratis. |
| Capacitor | Solo si hace falta app nativa (widgets, voz completa en Android). | Gratis. |

## 4. Para reuniones y voz
| Proyecto | Para qué | Coste |
|---|---|---|
| Reconocimiento de voz del navegador | Transcripción en directo en la reunión. | Gratis. |
| Whisper en el navegador (Transformers.js, `whisper-web`) | Transcribir en el propio móvil o portátil, sin enviar audio fuera. Necesita un dispositivo potente (WebGPU). | Gratis. |
| Whisper vía Hugging Face | Alternativa en servidor para grabaciones largas. | Gratis con límites. |

## 5. Para la pizarra
| Proyecto | Para qué | Licencia |
|---|---|---|
| Excalidraw | Pizarra libre para dibujar y mover ideas. | MIT (libre). |
| tldraw | Muy completa, pero en producción exige licencia; la gratuita es solo no comercial, con marca de agua y previa aprobación. | Restrictiva. **No recomendada.** |
| Pizarra propia en columnas | Para empezar: columnas Nuevas / En debate / Aceptadas / Aparcadas, más rápida en el móvil. | — |

## 6. Otros
| Proyecto | Para qué |
|---|---|
| grammY | Bot de Telegram para captura rápida (D013). Libre. |
| Playwright (ya en DANZ App) | Pruebas automáticas de recorridos en móvil. |
| Skill oficial de Supabase para agentes (`supabase/agent-skills`) | Buenas prácticas de seguridad al programar con Claude o Codex. |

## 7. Plugins y conectores de Claude que se pueden añadir
| Nombre | Tipo | Para qué |
|---|---|---|
| Supabase (oficial) | Plugin | Buenas prácticas de base de datos y seguridad al programar. |
| code-review (Anthropic) | Plugin | Revisión automática de cada cambio antes de fusionarlo. |
| Product Management (Anthropic) | Plugin | Lluvia de ideas, especificaciones y hoja de ruta; incluye conexión con Fireflies para actas. |
| Shopify | Conector | Tienda DANZFLOR: productos y pedidos, base para enlazar con el inventario. |
| AnythingMCP | Conector | Telegram y más de 180 API sin programar cada integración. |
| Viberate | Conector | Datos de la industria musical (artistas, festivales, listas) para el sello y el vigía de industria. |
| Windsor.ai | Conector | Analizar y publicar en Instagram, TikTok y YouTube. |

Ya activos: Playwright, Context7, revisión de seguridad, diseño, marketing y Notion.

## Lo que se copia de DANZ Collective App
Ya copiado: reglas de agentes (`AGENTS.md`, `GEMINI.md`), CI con pruebas,
regla de no gastar sin «autorizo» y búsqueda de secretos. Pendiente cuando haga
falta: Sentry, Speed Insights de Vercel, pruebas Playwright y la revisión manual
con Gemini bloqueada por coste.

## Fuentes
- vite-plugin-pwa: https://github.com/vite-pwa/vite-plugin-pwa/issues/923
- Licencia de tldraw: https://tldraw.dev/sdk-features/license-key
- Push con Supabase: https://supabase.com/docs/guides/functions/examples/push-notifications
- Web Push en iPhone (Apple): https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
- Whisper en el navegador: https://github.com/xenova/whisper-web
- Conectores propios en Claude: https://support.claude.com/en/articles/11175166
- Conectores MCP en ChatGPT: https://developers.openai.com/apps-sdk/build/mcp-server
- Escáner QR: https://github.com/Sec-ant/barcode-detector
