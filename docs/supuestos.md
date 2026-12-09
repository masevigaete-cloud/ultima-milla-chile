# Supuestos del MVP (pendientes de confirmar)

Estas decisiones se tomaron para avanzar. Cualquiera se puede cambiar.

1. **Cliente que paga primero: la empresa de transporte (courier).** El modelo principal es courier → tiendas clientes (shippers). Una tienda también puede registrarse sola como empresa.
2. **Cobro**: el panel de cobro es lo que el courier cobra a sus tiendas (tarifa por pedido según tienda/comuna + bulto adicional, más IVA), y se factura con DTE 33. El cobro de la suscripción de la plataforma a cada empresa queda para la fase siguiente (campo `plan` ya existe).
3. **Facturador propio** (decisión de Matias): emisión directa al SII con el certificado y los CAF de cada empresa. Primero se valida en ambiente de certificación (maullin).
4. **Integraciones del MVP**: Shopify y WooCommerce operativas por webhook. Mercado Libre Flex tiene el mapeo listo; falta la app en el portal de desarrolladores de ML y el flujo OAuth. Jumpseller, VTEX, Falabella, Paris, Ripley y Walmart quedan para después.
5. **Inventario multicanal**: fase 2.
6. **App móvil única** con tres experiencias según el rol: chofer (ruta, navegación, entrega/fallo, GPS), tienda (envíos, crear envío, compartir seguimiento) y empresa de transporte (operación del día, rutas, choferes en terreno). La planificación de rutas y la facturación se hacen en la web.
7. **Prueba de entrega**: nombre y RUT de quien recibe + GPS. Foto y firma requieren almacenamiento de archivos (S3/R2), pendiente.
8. **Geocodificación**: las rutas usan pedidos con coordenadas. Falta geocodificar direcciones automáticamente (Google Maps o similar, tiene costo).
9. **Optimización de rutas**: algoritmo propio sin costo (barrido + vecino más cercano + 2-opt, distancia en línea recta). Se puede cambiar a un motor con distancias reales (OSRM/Google) más adelante.
10. **Stack**: TypeScript en todo (NestJS, Next.js, Expo, PostgreSQL). Hosting no definido.
