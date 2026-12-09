import {
  boolean, date, doublePrecision, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

export const tenantKind = pgEnum('tenant_kind', ['courier', 'store']);
export const role = pgEnum('role', ['owner', 'admin', 'dispatcher', 'store', 'driver']);
export const orderStatus = pgEnum('order_status', [
  'created', 'ready', 'assigned', 'in_route', 'delivered', 'failed', 'returned', 'cancelled',
]);

const id = () => uuid('id').primaryKey().defaultRandom();
const tenantId = () => uuid('tenant_id').notNull().references(() => tenants.id);
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Empresa (courier o tienda). Cada tenant tiene sus datos aislados con RLS. */
export const tenants = pgTable('tenants', {
  id: id(),
  kind: tenantKind('kind').notNull(),
  name: text('name').notNull(),
  rut: text('rut').notNull(),
  razonSocial: text('razon_social'),
  giro: text('giro'),
  acteco: integer('acteco'),
  direccion: text('direccion'),
  comuna: text('comuna'),
  plan: text('plan').notNull().default('starter'),
  /** Transportista visible para que las tiendas lo elijan (marketplace). */
  listed: boolean('listed').notNull().default(false),
  description: text('description'),
  contactEmail: text('contact_email'),
  contactPhone: text('contact_phone'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ rutIdx: uniqueIndex('tenants_rut_idx').on(t.rut) }));

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  isSuperadmin: boolean('is_superadmin').notNull().default(false),
  createdAt: createdAt(),
}, (t) => ({ emailIdx: uniqueIndex('users_email_idx').on(t.email) }));

/** Multiadministrador: un usuario puede pertenecer a varias empresas con distinto rol. */
export const memberships = pgTable('memberships', {
  userId: uuid('user_id').notNull().references(() => users.id),
  tenantId: tenantId(),
  role: role('role').notNull(),
  /** Para rol "store": la tienda cliente (shipper) a la que está limitado. */
  shipperId: uuid('shipper_id'),
  createdAt: createdAt(),
}, (t) => ({ pk: primaryKey({ columns: [t.userId, t.tenantId] }) }));

/** Tiendas clientes de un courier (quien envía). */
export const shippers = pgTable('shippers', {
  id: id(),
  tenantId: tenantId(),
  name: text('name').notNull(),
  rut: text('rut'),
  razonSocial: text('razon_social'),
  giro: text('giro'),
  email: text('email'),
  pickupAddress: text('pickup_address'),
  pickupComuna: text('pickup_comuna'),
  createdAt: createdAt(),
});

export const drivers = pgTable('drivers', {
  id: id(),
  tenantId: tenantId(),
  userId: uuid('user_id').references(() => users.id),
  name: text('name').notNull(),
  rut: text('rut'),
  phone: text('phone'),
  vehicle: text('vehicle'),
  plate: text('plate'),
  capacity: integer('capacity').default(60),
  active: boolean('active').notNull().default(true),
  lastLat: doublePrecision('last_lat'),
  lastLng: doublePrecision('last_lng'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  createdAt: createdAt(),
});

export const routes = pgTable('routes', {
  id: id(),
  tenantId: tenantId(),
  driverId: uuid('driver_id').references(() => drivers.id),
  date: date('date').notNull(),
  status: text('status').notNull().default('planned'), // planned | in_progress | done
  /** ids de pedidos en orden de visita */
  stopOrder: jsonb('stop_order').$type<string[]>().notNull().default([]),
  distanceKm: doublePrecision('distance_km'),
  createdAt: createdAt(),
});

export const orders = pgTable('orders', {
  id: id(),
  tenantId: tenantId(),
  shipperId: uuid('shipper_id').references(() => shippers.id),
  trackingCode: text('tracking_code').notNull(),
  externalRef: text('external_ref'),
  source: text('source').notNull().default('manual'),
  status: orderStatus('status').notNull().default('created'),
  recipientName: text('recipient_name').notNull(),
  recipientPhone: text('recipient_phone'),
  recipientEmail: text('recipient_email'),
  address: text('address').notNull(),
  comuna: text('comuna').notNull(),
  region: text('region').notNull().default('Metropolitana'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  packages: integer('packages').notNull().default(1),
  weightKg: doublePrecision('weight_kg'),
  codAmount: integer('cod_amount').notNull().default(0),
  notes: text('notes'),
  routeId: uuid('route_id').references(() => routes.id),
  driverId: uuid('driver_id').references(() => drivers.id),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  proofPhotoUrl: text('proof_photo_url'),
  proofReceiverName: text('proof_receiver_name'),
  proofReceiverRut: text('proof_receiver_rut'),
  failureReason: text('failure_reason'),
  /** Marketplace: pedido espejo en la otra empresa (tienda <-> transportista). */
  linkedTenantId: uuid('linked_tenant_id'),
  linkedOrderId: uuid('linked_order_id'),
  /** En el pedido de la tienda: transportista elegido y precio cotizado (neto). */
  carrierTenantId: uuid('carrier_tenant_id'),
  quotedPrice: integer('quoted_price'),
  createdAt: createdAt(),
}, (t) => ({
  trackingIdx: uniqueIndex('orders_tracking_idx').on(t.trackingCode),
  extIdx: uniqueIndex('orders_ext_idx').on(t.tenantId, t.source, t.externalRef),
}));

export const orderEvents = pgTable('order_events', {
  id: id(),
  tenantId: tenantId(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  status: orderStatus('status').notNull(),
  note: text('note'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  byUserId: uuid('by_user_id'),
  createdAt: createdAt(),
});

/** Tarifas que el courier cobra a sus tiendas (por comuna o tarifa base). */
export const rates = pgTable('rates', {
  id: id(),
  tenantId: tenantId(),
  shipperId: uuid('shipper_id'),
  comuna: text('comuna'),
  pricePerOrder: integer('price_per_order').notNull(), // CLP neto
  pricePerExtraPackage: integer('price_per_extra_package').notNull().default(0),
});

/** Estado de cuenta: cobro por periodo a una tienda. */
export const statements = pgTable('statements', {
  id: id(),
  tenantId: tenantId(),
  shipperId: uuid('shipper_id').notNull().references(() => shippers.id),
  periodStart: date('period_start').notNull(),
  periodEnd: date('period_end').notNull(),
  ordersCount: integer('orders_count').notNull(),
  neto: integer('neto').notNull(),
  iva: integer('iva').notNull(),
  total: integer('total').notNull(),
  codCollected: integer('cod_collected').notNull().default(0),
  status: text('status').notNull().default('draft'), // draft | invoiced | paid
  dteId: uuid('dte_id'),
  lines: jsonb('lines').notNull().default([]),
  createdAt: createdAt(),
});

/** Credenciales SII por empresa (certificado digital cifrado). */
export const siiCredentials = pgTable('sii_credentials', {
  tenantId: uuid('tenant_id').primaryKey().references(() => tenants.id),
  certP12Encrypted: text('cert_p12_encrypted').notNull(),
  certPasswordEncrypted: text('cert_password_encrypted').notNull(),
  rutEnvia: text('rut_envia').notNull(),
  fechaResolucion: date('fecha_resolucion').notNull(),
  numeroResolucion: integer('numero_resolucion').notNull(),
  environment: text('environment').notNull().default('certificacion'),
});

/** CAF: rango de folios autorizado por el SII para un tipo de DTE. */
export const cafs = pgTable('cafs', {
  id: id(),
  tenantId: tenantId(),
  dteType: integer('dte_type').notNull(),
  folioFrom: integer('folio_from').notNull(),
  folioTo: integer('folio_to').notNull(),
  nextFolio: integer('next_folio').notNull(),
  cafXmlEncrypted: text('caf_xml_encrypted').notNull(),
  expiresAt: date('expires_at'),
  createdAt: createdAt(),
});

export const dteDocuments = pgTable('dte_documents', {
  id: id(),
  tenantId: tenantId(),
  dteType: integer('dte_type').notNull(),
  folio: integer('folio').notNull(),
  receiverRut: text('receiver_rut').notNull(),
  receiverName: text('receiver_name').notNull(),
  neto: integer('neto').notNull().default(0),
  exento: integer('exento').notNull().default(0),
  iva: integer('iva').notNull().default(0),
  total: integer('total').notNull(),
  issuedAt: date('issued_at').notNull(),
  xml: text('xml').notNull(),
  siiTrackId: text('sii_track_id'),
  siiStatus: text('sii_status').notNull().default('pending'), // pending | sent | accepted | rejected | accepted_with_repairs
  siiResponse: text('sii_response'),
  createdAt: createdAt(),
}, (t) => ({ folioIdx: uniqueIndex('dte_folio_idx').on(t.tenantId, t.dteType, t.folio) }));

/** Conexiones de marketplaces por empresa (tokens cifrados). */
export const integrations = pgTable('integrations', {
  id: id(),
  tenantId: tenantId(),
  shipperId: uuid('shipper_id'),
  provider: text('provider').notNull(), // shopify | mercadolibre | woocommerce | jumpseller | vtex
  externalAccountId: text('external_account_id').notNull(),
  credentialsEncrypted: text('credentials_encrypted'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ acctIdx: uniqueIndex('integrations_acct_idx').on(t.provider, t.externalAccountId) }));

/** Marketplace: tienda (tenant store) conectada a un transportista (tenant courier). */
export const connections = pgTable('connections', {
  storeTenantId: uuid('store_tenant_id').notNull().references(() => tenants.id),
  courierTenantId: uuid('courier_tenant_id').notNull().references(() => tenants.id),
  /** Ficha de la tienda dentro del transportista (shippers.id). */
  shipperId: uuid('shipper_id').notNull(),
  createdAt: createdAt(),
}, (t) => ({ pk: primaryKey({ columns: [t.storeTenantId, t.courierTenantId] }) }));

/** Avisos que ve la empresa en el panel (campana) y en la app. */
export const notifications = pgTable('notifications', {
  id: id(),
  tenantId: tenantId(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  data: jsonb('data').notNull().default({}),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: createdAt(),
});

/** Tokens de push (Expo) de los celulares de cada usuario. */
export const pushTokens = pgTable('push_tokens', {
  token: text('token').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  platform: text('platform'),
  createdAt: createdAt(),
});

/** Inventario de la tienda: un producto por SKU. */
export const products = pgTable('products', {
  id: id(),
  tenantId: tenantId(),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  price: integer('price').notNull().default(0), // CLP con IVA
  stock: integer('stock').notNull().default(0),
  lowStockAt: integer('low_stock_at').notNull().default(3),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ skuIdx: uniqueIndex('products_sku_idx').on(t.tenantId, t.sku) }));

/** Historial de movimientos de stock (venta, ajuste, carga, cancelación). */
export const stockMovements = pgTable('stock_movements', {
  id: id(),
  tenantId: tenantId(),
  productId: uuid('product_id').notNull().references(() => products.id),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(), // sale | cancel | adjust | import
  orderId: uuid('order_id'),
  note: text('note'),
  createdAt: createdAt(),
});

/** Productos de cada pedido. */
export const orderItems = pgTable('order_items', {
  id: id(),
  tenantId: tenantId(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  productId: uuid('product_id'),
  sku: text('sku').notNull(),
  name: text('name'),
  qty: integer('qty').notNull(),
  price: integer('price'),
});

/** Publicación de un producto en un canal (para sincronizar stock hacia Shopify, WooCommerce, etc.). */
export const channelListings = pgTable('channel_listings', {
  id: id(),
  tenantId: tenantId(),
  productId: uuid('product_id').notNull().references(() => products.id),
  integrationId: uuid('integration_id').notNull().references(() => integrations.id),
  externalId: text('external_id').notNull(),
  lastSyncedStock: integer('last_synced_stock'),
  lastSyncError: text('last_sync_error'),
}, (t) => ({ uniq: uniqueIndex('channel_listings_uniq').on(t.productId, t.integrationId) }));
