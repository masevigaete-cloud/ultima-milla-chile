# Supuestos del MVP (pendientes de confirmar)

Estas decisiones se tomaron para avanzar. Cualquiera se puede cambiar.

1. **Marketplace de dos lados desde el inicio** (decisión de Matias, tipo Envíame pero más simple): los transportistas gestionan sus tiendas, choferes y rutas, y además las tiendas con cuenta propia cotizan y envían con cualquier transportista publicado. El pedido se replica en el transportista y su avance vuelve solo a la tienda. La primera vez que una tienda envía con un transportista, queda conectada como su cliente (sin aprobación manual por ahora).
2. **Cobro**: el panel de cobro es lo que el courier cobra a sus tiendas (tarifa por pedido según tienda/comuna + bulto adicional, más IVA), y se factura con DTE 33. El cobro de la suscripción de la plataforma a cada empresa queda para la fase siguiente (campo `plan` ya existe).
3. **Facturador propio** (decisión de Matias): emisión directa al SII con el certificado y los CAF de cada empresa. Primero se valida en ambiente de certificación (maullin).
4. **Integraciones del MVP**: Shopify y WooCommerce operativas por webhook. Mercado Libre Flex tiene el mapeo listo; falta la app en el portal de desarrolladores de ML y el flujo OAuth. Jumpseller, VTEX, Falabella, Paris, Ripley y Walmart quedan para después.
5. **Inventario multicanal**: fase 2.
6. **App móvil única** con tres experiencias según el rol: chofer (ruta, navegación, entrega/fallo, GPS), tienda (envíos, crear envío, elegir transportista, compartir seguimiento) y empresa de transporte (operación del día, rutas, choferes en terreno). La planificación de rutas y la facturación se hacen en la web.
7. **Prueba de entrega**: nombre y RUT de quien recibe + GPS. Foto y firma requieren almacenamiento de archivos (S3/R2), pendiente.
8. **Ubicación automática** (pedido de Matias): nadie escribe latitud/longitud. Sin clave se usa OpenStreetMap (gratis, ~1 dirección por segundo, menos preciso en direcciones nuevas); para producción conviene Google Maps (~US$5 por cada 1.000 direcciones, con crédito mensual gratis), activado con GOOGLE_MAPS_API_KEY.
9. **Optimización de rutas**: algoritmo propio sin costo (barrido + vecino más cercano + 2-opt, distancia en línea recta). Se puede cambiar a un motor con distancias reales (OSRM/Google) más adelante.
10. **Stack**: TypeScript en todo (NestJS, Next.js, Expo, PostgreSQL). Hosting no definido.
11. **Precio que ve la tienda**: las tarifas generales del transportista (las sin tienda asignada) son públicas; si el transportista crea una tarifa para esa tienda, se usa esa. La plataforma aún no cobra comisión por envío (pendiente definir el modelo de ingresos).

## Integraciones (actualizado)
- **Jumpseller**: webhook "Pedido pagado" firmado con el Hooks token (header `Jumpseller-Hmac-Sha256`). Publicación de stock con `login:authtoken` de la API.
- **Mercado Libre Flex**: OAuth (auth.mercadolibre.cl) + notificaciones `shipments`/`orders_v2`. Como ML no firma las notificaciones, nunca se usa el cuerpo: se consulta el recurso con el token del vendedor. Requiere registrar la app en developers.mercadolibre.cl y definir `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI` y `WEB_URL`. Solo envíos `self_service` (Flex) se convierten en pedidos.
- **Inventario**: los productos se cruzan por SKU (en ML, el `seller_sku`). Para publicar stock se vincula cada producto con su id en el canal (Shopify `inventoryItemId:locationId`, WooCommerce id, Jumpseller id, ML `MLC…`).
