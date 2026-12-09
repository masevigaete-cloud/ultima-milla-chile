# Última Milla Chile

Plataforma SaaS multi-tenant de última milla para Chile. Tiendas y empresas de transporte cargan pedidos, gestionan choferes y rutas, cobran y facturan con un facturador electrónico propio (DTE SII), e integran sus tiendas online.

## Estructura

| Carpeta | Qué es |
|---|---|
| `apps/api` | API (NestJS + Drizzle + PostgreSQL con Row Level Security) |
| `apps/web` | Panel web (Next.js) para transportistas y tiendas |
| `apps/mobile` | App iOS/Android (Expo) con acceso para **chofer**, **tienda** y **empresa de transporte** según el rol |
| `packages/shared` | Tipos, validaciones (RUT, estados de pedido) compartidos |
| `docs/` | Supuestos del MVP, facturación SII, importación de pedidos |

## Módulos

- **Multiempresa (multi-tenant)**: cada empresa ve solo sus datos (RLS en Postgres). Un usuario puede administrar varias empresas y cambiar entre ellas sin volver a ingresar.
- **Roles**: dueño, administrador, operador, usuario de tienda (ve solo sus envíos) y chofer.
- **Pedidos**: creación manual, carga masiva CSV, API y webhooks; estados con transiciones válidas; historial de eventos; seguimiento público por código.
- **Choferes**: alta con acceso a la app, capacidad del vehículo, última ubicación GPS.
- **Rutas**: reparto automático entre choferes por capacidad y optimización del orden de visita (vecino más cercano + 2-opt).
- **Cobro**: tarifas por tienda/comuna, bultos adicionales, estados de cuenta con IVA y monto recaudado contra entrega.
- **Facturador SII propio**: CAF (folios), timbre TED, firma XMLDSig, sobre EnvioDTE, envío y consulta de estado al SII. Ver [docs/facturacion-sii.md](docs/facturacion-sii.md).
- **Integraciones**: Shopify y WooCommerce por webhook (firma verificada, idempotente); Mercado Libre Flex con el mapeo listo y OAuth pendiente.

## Cómo correrlo

Requisitos: Node 22, pnpm 10, Docker (o PostgreSQL 16 local).

```bash
pnpm install
pnpm db:up                                  # Postgres con PostGIS en localhost:5432
cp apps/api/.env.example apps/api/.env      # completa SECRETS_KEY: openssl rand -hex 32
cd apps/api && pnpm db:migrate              # tablas + políticas RLS
# Crea el rol de la app sin BYPASSRLS y úsalo en DATABASE_URL; DATABASE_SYSTEM_URL usa el rol dueño.
pnpm dev                                    # API en :3001

pnpm dev:web                                # Panel en :3000
pnpm dev:mobile                             # Expo; abre con Expo Go o un simulador
```

En la app móvil define `EXPO_PUBLIC_API_URL` con la IP de tu computador (ej. `http://192.168.1.10:3001`).

## Pruebas

```bash
pnpm test                                   # unitarias (RUT, rutas, tarifas, CSV, webhooks, DTE/TED/firma)
node apps/api/scripts/smoke.mjs             # end-to-end contra una API corriendo con base de datos
```

## Variables de entorno opcionales (API)

| Variable | Para qué |
|---|---|
| `WEB_URL` | URL pública del panel (links de seguimiento en correos y vuelta del login de Mercado Libre) |
| `PUBLIC_API_URL` | URL pública de la API (links de fotos de entrega) |
| `UPLOAD_DIR` | Carpeta para fotos de entrega (por defecto `apps/api/uploads`) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Correos al destinatario (va en camino, entregado, no entregado). Sin ellas no se envían |
| `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI` | App de Mercado Libre (developers.mercadolibre.cl) para conectar ventas Flex |
| `GOOGLE_MAPS_API_KEY` | Geocodificación con Google (si no, OpenStreetMap). `GEOCODER=off` la apaga |
| `PUSH_DISABLED=true` | No envía notificaciones push (útil en pruebas) |
