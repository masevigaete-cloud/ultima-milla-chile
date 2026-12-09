import type { CreateOrderInput } from '@um/shared';
import { createHmac, timingSafeEqual } from 'crypto';

/** Cada marketplace/tienda online implementa: verificar webhook + convertir su pedido al formato interno. */
export interface MarketplaceAdapter {
  provider: string;
  verify(rawBody: Buffer, headers: Record<string, string | undefined>, secret: string): boolean;
  /** Id de la cuenta que envía el webhook (dominio Shopify, URL WooCommerce, seller ML…) */
  accountId(headers: Record<string, string | undefined>, body: any): string | undefined;
  toOrders(body: any): CreateOrderInput[];
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const hmacB64 = (secret: string, raw: Buffer) => createHmac('sha256', secret).update(raw).digest('base64');

export const shopify: MarketplaceAdapter = {
  provider: 'shopify',
  verify: (raw, h, secret) => !!h['x-shopify-hmac-sha256'] && safeEq(hmacB64(secret, raw), h['x-shopify-hmac-sha256']!),
  accountId: (h) => h['x-shopify-shop-domain'],
  toOrders(o) {
    const a = o.shipping_address;
    if (!a) return []; // retiro en tienda / productos digitales
    return [{
      source: 'shopify',
      externalRef: String(o.id),
      recipientName: `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim() || a.name,
      recipientPhone: a.phone ?? o.phone ?? undefined,
      recipientEmail: o.email || undefined,
      address: [a.address1, a.address2].filter(Boolean).join(', '),
      comuna: a.city ?? '',
      region: a.province ?? 'Metropolitana',
      lat: a.latitude ?? undefined,
      lng: a.longitude ?? undefined,
      packages: 1,
      codAmount: 0,
      notes: o.note ?? undefined,
      items: (o.line_items ?? []).filter((l: any) => l.sku).map((l: any) => ({ sku: String(l.sku), name: l.title, qty: Number(l.quantity) || 1, price: Math.round(Number(l.price)) || undefined })),
    }];
  },
};

export const woocommerce: MarketplaceAdapter = {
  provider: 'woocommerce',
  verify: (raw, h, secret) => !!h['x-wc-webhook-signature'] && safeEq(hmacB64(secret, raw), h['x-wc-webhook-signature']!),
  accountId: (h) => h['x-wc-webhook-source']?.replace(/\/$/, ''),
  toOrders(o) {
    const s = o.shipping?.address_1 ? o.shipping : o.billing;
    if (!s?.address_1) return [];
    return [{
      source: 'woocommerce',
      externalRef: String(o.id),
      recipientName: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim(),
      recipientPhone: o.billing?.phone || undefined,
      recipientEmail: o.billing?.email || undefined,
      address: [s.address_1, s.address_2].filter(Boolean).join(', '),
      comuna: s.city ?? '',
      region: s.state || 'Metropolitana',
      packages: 1,
      codAmount: o.payment_method === 'cod' ? Math.round(Number(o.total)) : 0,
      notes: o.customer_note || undefined,
      items: (o.line_items ?? []).filter((l: any) => l.sku).map((l: any) => ({ sku: String(l.sku), name: l.name, qty: Number(l.quantity) || 1, price: Math.round(Number(l.price)) || undefined })),
    }];
  },
};

export const ADAPTERS: Record<string, MarketplaceAdapter> = { shopify, woocommerce };

/**
 * Mercado Libre (Flex) funciona distinto: llega una notificación con el recurso
 * (/shipments/{id}) y hay que consultarlo con el token OAuth del vendedor.
 */
export function mercadoLibreShipmentToOrder(sh: any): CreateOrderInput | undefined {
  const a = sh?.receiver_address;
  if (!a || sh.logistic_type !== 'self_service') return undefined; // solo envíos Flex
  return {
    source: 'mercadolibre',
    externalRef: String(sh.id),
    recipientName: a.receiver_name ?? 'Cliente Mercado Libre',
    recipientPhone: a.receiver_phone ?? undefined,
    address: [a.street_name, a.street_number].filter(Boolean).join(' ') + (a.comment ? `, ${a.comment}` : ''),
    comuna: a.city?.name ?? a.neighborhood?.name ?? '',
    region: a.state?.name ?? 'Metropolitana',
    lat: a.latitude ?? undefined,
    lng: a.longitude ?? undefined,
    packages: 1,
    codAmount: 0,
  };
}
