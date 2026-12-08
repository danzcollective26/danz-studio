# Producto y requisitos iniciales (propuesta)

Fuente: documento maestro de traspaso desde ChatGPT, 7/12/2026. Nada de esto está
implementado. Son propuestas, no decisiones cerradas.

## Objetivo
DANZ combina música, moda, eventos y producción creativa. El estudio recibe
prendas de forma irregular, fabrica pruebas y tiradas pequeñas, hace DTF y
planchado internamente y puede externalizar bordado y etiquetado. La herramienta
debe mostrar **qué existe, dónde está, qué falta por hacer, quién lo hace, cuándo
se necesita y cuánto cuesta**, aunque nunca se venda por Shopify. Debe ahorrar
trabajo administrativo, no multiplicarlo.

## Casos que deben funcionar
1. Llegan 20 camisetas por 130 € (10 L y 10 XL). Dos se reservan para DJs, cinco
   para muestras y trece quedan sin destino. Confirmar tallas de las reservas
   antes de registrarlas. Una reserva no es una salida física.
2. Una muestra se convierte en producto comercial, regalo o armario sin perder
   costes ni trazabilidad.
3. Un cliente pide 12 camisetas con fecha. DTF, etiquetado y control de calidad
   asignados a personas distintas, con avances parciales y avisos de bloqueo.
4. Una prenda prestada para un rodaje no se puede reservar ni vender hasta que
   se registre su devolución y estado.
5. Venta en fiesta y pedido Shopify a la vez: sin doble asignación;
   reconciliar cancelaciones, devoluciones y eventos duplicados.
6. Repartir una plancha DTF entre diseños por superficie y desperdicio; registrar
   mermas y reprocesos.
7. Registrar trabajo por unidad, hora, lote o proyecto, con estado de aprobación
   y pago, sin ejecutar pagos reales y sin duplicar costes.

## Módulos
- **Inventario y transformación**: prendas base, muestras, encargos externos,
  producción comercial, regalos a DJs, uso interno, armario, colecciones antiguas,
  defectos y consumibles. Entradas por lote o unidad, división de lotes, destino,
  talla, color, proveedor, gramaje, ubicación, fotos y costes. Stock físico,
  reservado, disponible y en tránsito diferenciados. QR opcional.
- **Producción**: rutas configurables y no lineales (diseño, DTF, bordado,
  estampación externa, etiquetado, control de calidad, foto, embolsado,
  publicación, envío). Dependencias, cantidades parciales, responsables, fechas,
  prioridad, bloqueos y reprocesos. Tablero y «Mis trabajos».
- **Canales y armario**: Shopify DANZFLOR, ventas en fiestas, encargos, regalos y
  uso propio. Armario con reservas, préstamos, destinatario, evento/rodaje y
  devolución.
- **Escandallos y equipo**: costes previstos, reales e históricos; PVP, mínimo
  rentable, margen, precios por canal, simulación de 1/10/50/100 unidades.
  Ver `ESCANDALLO.md`.
- **IA e integraciones (más adelante)**: consultas y propuestas por voz o texto,
  lectura de albaranes, informes. Toda escritura sensible pide confirmación humana.

## Experiencia de uso
PWA para móvil y escritorio, blanco y negro con identidad DANZ, acciones táctiles
rápidas, registro de información incompleta con pendientes claros. Prioridad a
lo funcional sobre la estética.

## Propuesta de primer bloque (revisión de Claude, 8/12/2026)
El alcance completo es el de un ERP. Para que se use de verdad, empezar por:
lotes y movimientos, destinos, reservas frente a salidas físicas, préstamos del
armario y escandallo sencillo. Producción completa, Shopify e IA, después.
Decidido programarlo desde cero (D017). InvenTree queda solo como referencia (inventario de código
abierto y gratuito con ubicaciones, lotes, listas de materiales, órdenes de
fabricación, códigos de barras/QR y API). Si no encaja, sirve de referencia para
el modelo de datos. El caso 1 debe ser la primera prueba automática.
