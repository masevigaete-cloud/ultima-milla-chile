import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';
import { mercadoLibreShipmentToOrder, shopify } from './adapters';

describe('Shopify', () => {
  const body = { id: 99, email: 'a@b.cl', shipping_address: { first_name: 'Ana', last_name: 'Soto', address1: 'Los Leones 100', city: 'Providencia', province: 'Santiago' } };
  const raw = Buffer.from(JSON.stringify(body));
  it('verifica la firma HMAC', () => {
    const sig = createHmac('sha256', 'secreto').update(raw).digest('base64');
    expect(shopify.verify(raw, { 'x-shopify-hmac-sha256': sig }, 'secreto')).toBe(true);
    expect(shopify.verify(raw, { 'x-shopify-hmac-sha256': sig }, 'otro')).toBe(false);
  });
  it('convierte el pedido', () => {
    expect(shopify.toOrders(body)[0]).toMatchObject({ externalRef: '99', recipientName: 'Ana Soto', comuna: 'Providencia' });
  });
});

describe('Mercado Libre Flex', () => {
  it('solo toma envíos self_service', () => {
    const sh = { id: 1, logistic_type: 'self_service', receiver_address: { street_name: 'Irarrázaval', street_number: '2000', city: { name: 'Ñuñoa' } } };
    expect(mercadoLibreShipmentToOrder(sh)?.address).toBe('Irarrázaval 2000');
    expect(mercadoLibreShipmentToOrder({ ...sh, logistic_type: 'fulfillment' })).toBeUndefined();
  });
});
