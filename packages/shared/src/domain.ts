import { z } from 'zod';

/** Tipo de organización (tenant). */
export const TenantKind = z.enum(['courier', 'store']);
export type TenantKind = z.infer<typeof TenantKind>;

/**
 * Roles por membresía (un usuario puede administrar varias empresas: multiadministrador).
 * - owner/admin: administran la empresa
 * - dispatcher: opera pedidos y rutas
 * - store: usuario de una tienda cliente de un courier (ve sus pedidos)
 * - driver: chofer
 */
export const Role = z.enum(['owner', 'admin', 'dispatcher', 'store', 'driver']);
export type Role = z.infer<typeof Role>;

export const OrderStatus = z.enum([
  'created',
  'ready',
  'assigned',
  'in_route',
  'delivered',
  'failed',
  'returned',
  'cancelled',
]);
export type OrderStatus = z.infer<typeof OrderStatus>;

/** Transiciones permitidas de estado de pedido. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  created: ['ready', 'assigned', 'cancelled'],
  ready: ['assigned', 'cancelled'],
  assigned: ['in_route', 'ready', 'cancelled'],
  in_route: ['delivered', 'failed'],
  failed: ['assigned', 'returned'],
  delivered: [],
  returned: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export const OrderSource = z.enum(['manual', 'csv', 'api', 'shopify', 'mercadolibre', 'woocommerce', 'jumpseller', 'vtex', 'marketplace']);
export type OrderSource = z.infer<typeof OrderSource>;

export const OrderItemInput = z.object({
  sku: z.string().min(1).max(80),
  name: z.string().max(200).optional(),
  qty: z.number().int().positive().default(1),
  /** Precio unitario con IVA, en CLP (opcional). */
  price: z.number().int().nonnegative().optional(),
});
export type OrderItemInput = z.infer<typeof OrderItemInput>;

export const CreateOrderInput = z.object({
  shipperId: z.string().uuid().optional(),
  externalRef: z.string().max(100).optional(),
  source: OrderSource.default('manual'),
  recipientName: z.string().min(1).max(200),
  recipientPhone: z.string().max(30).optional(),
  recipientEmail: z.string().email().optional(),
  address: z.string().min(3).max(300),
  comuna: z.string().min(2).max(100),
  region: z.string().max(100).default('Metropolitana'),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  packages: z.number().int().positive().default(1),
  weightKg: z.number().nonnegative().optional(),
  codAmount: z.number().int().nonnegative().default(0),
  notes: z.string().max(500).optional(),
  /** Productos del pedido: descuentan stock del inventario de la tienda. */
  items: z.array(OrderItemInput).max(100).optional(),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInput>;

export const DteType = {
  FACTURA_ELECTRONICA: 33,
  FACTURA_EXENTA: 34,
  BOLETA_ELECTRONICA: 39,
  BOLETA_EXENTA: 41,
  GUIA_DESPACHO: 52,
  NOTA_DEBITO: 56,
  NOTA_CREDITO: 61,
} as const;
export type DteType = (typeof DteType)[keyof typeof DteType];

export const IVA_RATE = 0.19;
