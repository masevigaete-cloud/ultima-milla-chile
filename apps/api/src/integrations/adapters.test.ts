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

describe('jumpseller', () => {
  it('verifica la firma y convierte el pedido con productos', async () => {
    const { jumpseller } = await import('./adapters');
    const { createHmac } = await import('crypto');
    const body = { order: { id: 501, status: 'Paid', customer: { email: 'a@b.cl', phone: '+56911111111' },
      shipping_address: { name: 'Ana', surname: 'Soto', address: 'Los Leones 100', municipality: 'Providencia', region: 'Región Metropolitana' },
      products: [{ sku: 'POL-M', name: 'Polera', qty: 2, price: 12990 }] } };
    const raw = Buffer.from(JSON.stringify(body));
    const sig = createHmac('sha256', 'hooks').update(raw).digest('base64');
    expect(jumpseller.verify(raw, { 'jumpseller-hmac-sha256': sig }, 'hooks')).toBe(true);
    expect(jumpseller.verify(raw, { 'jumpseller-hmac-sha256': sig }, 'otro')).toBe(false);
    expect(jumpseller.accountId({ 'jumpseller-store-code': 'mitienda' }, body)).toBe('mitienda');
    expect(jumpseller.toOrders(body)[0]).toMatchObject({ externalRef: '501', recipientName: 'Ana Soto', comuna: 'Providencia', items: [{ sku: 'POL-M', qty: 2 }] });
    expect(jumpseller.toOrders({ order: { ...body.order, status: 'Canceled' } })).toEqual([]);
  });
});

describe('mercado libre', () => {
  it('state firmado no se puede falsificar ni reutilizar vencido', async () => {
    process.env.SECRETS_KEY = 'a'.repeat(64);
    const { signState, readState } = await import('./mercadolibre');
    const st = signState('t1', null, 1000);
    expect(readState(st, 2000)).toMatchObject({ t: 't1' });
    expect(readState(st, 1000 + 16 * 60_000)).toBeNull();
    expect(readState(st.replace(/^./, 'x'), 2000)).toBeNull();
  });
  it('lee SKU de la orden', async () => {
    const { mercadoLibreOrderItems } = await import('./adapters');
    expect(mercadoLibreOrderItems({ order_items: [{ item: { seller_sku: 'TAZ-01', title: 'Taza' }, quantity: 3, unit_price: 6990 }] }))
      .toEqual([{ sku: 'TAZ-01', name: 'Taza', qty: 3, price: 6990 }]);
  });
});
