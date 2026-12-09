// Prueba de humo end-to-end contra una API corriendo (API_URL, por defecto http://localhost:3001).
import { createHmac } from 'node:crypto';

const API = process.env.API_URL ?? 'http://localhost:3001';
const rnd = Math.floor(Math.random() * 1e6);
let failures = 0;

async function call(method, path, token, body, headers = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
function check(name, cond, extra) {
  console.log(`${cond ? 'OK ' : 'ERR'} ${name}`);
  if (!cond) { failures++; if (extra !== undefined) console.log('   ', JSON.stringify(extra).slice(0, 400)); }
}
// RUT válido aleatorio
function rut(n) { let s = 0, m = 2; for (const d of String(n).split('').reverse()) { s += +d * m; m = m === 7 ? 2 : m + 1; } const r = 11 - (s % 11); return `${n}-${r === 11 ? 0 : r === 10 ? 'K' : r}`; }

const A = await call('POST', '/auth/register', null, { companyName: 'Courier A', companyRut: rut(76000000 + rnd), kind: 'courier', name: 'Admin A', email: `a${rnd}@test.cl`, password: 'password123' });
check('registro courier A', A.status === 201, A.data);
const B = await call('POST', '/auth/register', null, { companyName: 'Courier B', companyRut: rut(77000000 + rnd), kind: 'courier', name: 'Admin B', email: `b${rnd}@test.cl`, password: 'password123' });
const ta = A.data.token, tb = B.data.token;

// Multiadministrador: el admin A también administra B
await call('POST', '/company/members', tb, { email: `a${rnd}@test.cl`, name: 'Admin A', password: 'password123', role: 'admin' });
const login = await call('POST', '/auth/login', null, { email: `a${rnd}@test.cl`, password: 'password123' });
check('login multiempresa pide elegir', login.data.chooseCompany?.length === 2, login.data);

const shipper = await call('POST', '/company/shippers', ta, { name: 'Tienda Uno', rut: '11111111-1', razonSocial: 'Tienda Uno SpA', giro: 'Comercio' });
check('crear tienda cliente', shipper.status === 201, shipper.data);
await call('POST', '/billing/rates', ta, { pricePerOrder: 2500, pricePerExtraPackage: 500 });

const drv = await call('POST', '/drivers', ta, { name: 'Chofer Uno', rut: '12345678-5', capacity: 40, email: `d${rnd}@test.cl`, password: 'password123' });
check('crear chofer con acceso', drv.status === 201, drv.data);

const ids = [];
for (let i = 0; i < 5; i++) {
  const o = await call('POST', '/orders', ta, { shipperId: shipper.data.id, recipientName: `Cliente ${i}`, address: `Calle ${i}`, comuna: 'Ñuñoa', lat: -33.45 - i * 0.01, lng: -70.6 + i * 0.01, packages: i === 0 ? 3 : 1, codAmount: i === 0 ? 10000 : 0 });
  ids.push(o.data.id);
}
check('crear 5 pedidos', ids.every(Boolean));

// Aislamiento entre empresas (RLS)
const bList = await call('GET', '/orders', tb);
check('empresa B no ve pedidos de A', Array.isArray(bList.data) && bList.data.length === 0, bList.data);
const bGet = await call('GET', `/orders/${ids[0]}`, tb);
check('empresa B recibe 404 al pedido de A', bGet.status === 404, bGet);

const today = new Date().toISOString().slice(0, 10);
const plan = await call('POST', '/routes/plan', ta, { date: today, depot: { lat: -33.44, lng: -70.65 }, driverIds: [drv.data.id] });
check('planificar ruta', plan.data.routes?.[0]?.stopOrder?.length === 5, plan.data);

const dl = await call('POST', '/auth/login', null, { email: `d${rnd}@test.cl`, password: 'password123' });
const td = dl.data.token;
const mine = await call('GET', `/routes/mine?date=${today}`, td);
check('chofer ve su ruta con 5 paradas', mine.data[0]?.stops?.length === 5, mine.data);
const drvOrders = await call('GET', '/drivers', td);
check('chofer no accede a lista de choferes', drvOrders.status === 403);
await call('POST', `/routes/${mine.data[0].id}/start`, td);
const first = mine.data[0].stops.find((s) => s.id === ids[0]);
const bad = await call('PATCH', `/orders/${first.id}/status`, td, { status: 'delivered' });
check('entrega exige prueba', bad.status === 400);
// Foto de entrega: el chofer sube un JPG y queda en el pedido y en el seguimiento
const fd = new FormData();
fd.append('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0])], { type: 'image/jpeg' }), 'entrega.jpg');
const up = await (await fetch(`${API}/orders/${first.id}/photo`, { method: 'POST', headers: { Authorization: `Bearer ${td}` }, body: fd })).json();
check('chofer sube foto de entrega', typeof up.url === 'string' && (await fetch(up.url)).status === 200, up);
const ok = await call('PATCH', `/orders/${first.id}/status`, td, { status: 'delivered', proofReceiverName: 'Juan Pérez', proofPhotoUrl: up.url, lat: -33.45, lng: -70.6 });
check('chofer marca entregado', ok.data.status === 'delivered', ok.data);

const tr = await call('GET', `/tracking/${ok.data.trackingCode}`);
check('seguimiento público', tr.data.status === 'delivered' && !('recipientName' in tr.data) && tr.data.receivedBy === 'Juan' && !!tr.data.proofPhotoUrl, tr.data);

const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const prev = await call('POST', '/billing/statements?preview=true', ta, { shipperId: shipper.data.id, from: '2026-01-01', to: tomorrow });
check('estado de cuenta (1 entrega, 2 bultos extra)', prev.data.neto === 3500 && prev.data.iva === 665 && prev.data.codCollected === 10000, prev.data);

const inv = await call('POST', '/billing/statements', ta, { shipperId: shipper.data.id, from: '2026-01-01', to: tomorrow });
const fac = await call('POST', `/billing/statements/${inv.data.id}/invoice`, ta);
check('facturar sin certificado avisa qué falta', fac.status === 400, fac.data);

// Webhook Shopify
await call('POST', '/integrations', ta, { provider: 'shopify', externalAccountId: `tienda${rnd}.myshopify.com`, shipperId: shipper.data.id, webhookSecret: 'shh' });
const order = JSON.stringify({ id: rnd, shipping_address: { first_name: 'Ana', last_name: 'Soto', address1: 'Los Leones 1', city: 'Providencia' } });
const hdr = { 'X-Shopify-Shop-Domain': `tienda${rnd}.myshopify.com`, 'X-Shopify-Hmac-Sha256': createHmac('sha256', 'shh').update(order).digest('base64') };
const wh = await call('POST', '/integrations/shopify/webhook', null, order, hdr);
check('webhook Shopify crea pedido', wh.data.created === 1, wh.data);
const wh2 = await call('POST', '/integrations/shopify/webhook', null, order, hdr);
check('webhook Shopify idempotente', wh2.data.created === 0, wh2.data);
const whBad = await call('POST', '/integrations/shopify/webhook', null, order, { ...hdr, 'X-Shopify-Hmac-Sha256': 'x' });
check('webhook con firma inválida rechazado', whBad.status === 401);
await call('POST', '/integrations', ta, { provider: 'jumpseller', externalAccountId: `js${rnd}`, shipperId: shipper.data.id, webhookSecret: 'hooks' });
const jsOrder = JSON.stringify({ order: { id: 77, status: 'Paid', customer: { email: 'c@d.cl' }, shipping_address: { name: 'Pía', surname: 'Rojas', address: 'Irarrázaval 2000', municipality: 'Ñuñoa', region: 'RM' }, products: [] } });
const js = await call('POST', '/integrations/jumpseller/webhook', null, jsOrder, { 'Jumpseller-Store-Code': `js${rnd}`, 'Jumpseller-Hmac-Sha256': createHmac('sha256', 'hooks').update(jsOrder).digest('base64') });
check('webhook Jumpseller crea pedido', js.data.created === 1, js.data);
const mlNote = await call('POST', '/integrations/mercadolibre/notifications', null, { topic: 'shipments', resource: '/shipments/1', user_id: 1 });
check('notificación Mercado Libre responde 200', mlNote.status === 200);

// Marketplace: una tienda compara y envía con el transportista A
const pub = await call('PATCH', '/marketplace/listing', ta, { listed: true, description: 'Despacho mismo día en Santiago' });
check('transportista se publica', pub.data.listed === true, pub.data);
const carriers = await call('GET', '/marketplace/carriers?comuna=Ñuñoa', ta);
check('aparece en el listado de transportistas', carriers.data.some((c) => c.name === 'Courier A'), carriers.data);
const S = await call('POST', '/auth/register', null, { companyName: 'Tienda Sola', companyRut: rut(78000000 + rnd), kind: 'store', name: 'Dueña tienda', email: `s${rnd}@test.cl`, password: 'password123' });
const ts = S.data.token;
const so = await call('POST', '/orders', ts, { recipientName: 'Cliente tienda', address: 'Calle 9', comuna: 'Ñuñoa', lat: -33.46, lng: -70.6, packages: 2 });
// Inventario multicanal de la tienda
const prod = await call('POST', '/inventory/products', ts, { sku: 'POL-M', name: 'Polera M', price: 12990, stock: 4, lowStockAt: 2 });
check('crear producto', prod.status === 201, prod.data);
const so2 = await call('POST', '/orders', ts, { recipientName: 'Cliente inventario', address: 'Calle 10', comuna: 'Ñuñoa', items: [{ sku: 'pol-m', qty: 2 }] });
const afterSale = (await call('GET', '/inventory/products', ts)).data.find((p) => p.sku === 'POL-M');
check('la venta descuenta stock', afterSale?.stock === 2, afterSale);
const lowN = await call('GET', '/notifications', ts);
check('aviso de stock bajo', lowN.data.items.some((n) => n.title === 'Stock bajo'), lowN.data);
await call('PATCH', `/orders/${so2.data.id}/status`, ts, { status: 'cancelled' });
const afterCancel = (await call('GET', '/inventory/products', ts)).data.find((p) => p.sku === 'POL-M');
check('cancelar repone stock', afterCancel?.stock === 4, afterCancel);
const q = await call('POST', '/marketplace/quote', ts, { orderIds: [so.data.id] });
const qa = q.data.find?.((x) => x.carrierTenantId === A.data.user.tenantId);
check('tienda cotiza (2500 + 500 bulto extra)', qa?.total === 3000, q.data);
const disp = await call('POST', '/marketplace/dispatch', ts, { orderIds: [so.data.id], carrierTenantId: A.data.user.tenantId });
check('tienda envía con un clic', disp.data.sent === 1, disp.data);
const notif = await call('GET', '/notifications', ta);
check('el transportista recibe el aviso', notif.data.unread >= 1 && notif.data.items[0].title === 'Tienda Sola te eligió', notif.data);
const sNotif = await call('GET', '/notifications', ts);
check('la tienda no ve avisos del transportista', !sNotif.data.items.some((n) => n.type === 'marketplace.dispatch'), sNotif.data);
const inA = (await call('GET', '/orders?status=ready', ta)).data.find((o) => o.source === 'marketplace' && o.externalRef === so.data.trackingCode);
check('el transportista recibe el pedido', !!inA, inA);
const plan2 = await call('POST', '/routes/plan', ta, { date: today, depot: { lat: -33.44, lng: -70.65 }, driverIds: [drv.data.id], orderIds: [inA.id] });
const r2 = plan2.data.routes[0];
await call('POST', `/routes/${r2.id}/start`, td);
const sView = await call('GET', `/orders/${so.data.id}`, ts);
check('la tienda ve su pedido en ruta', sView.data.status === 'in_route', sView.data.status);
const sBad = await call('PATCH', `/orders/${so.data.id}/status`, ts, { status: 'delivered', proofReceiverName: 'x' });
check('la tienda no puede marcar entregado', sBad.status === 403, sBad);
await call('PATCH', `/orders/${inA.id}/status`, td, { status: 'delivered', proofReceiverName: 'Pedro' });
const sDone = await call('GET', `/orders/${so.data.id}`, ts);
check('la entrega llega a la tienda', sDone.data.status === 'delivered' && sDone.data.carrierTenantId === A.data.user.tenantId, sDone.data);
const shippersA = await call('GET', '/company/shippers', ta);
check('la tienda queda como cliente del transportista', shippersA.data.some((x) => x.name === 'Tienda Sola'), shippersA.data);

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
process.exit(failures ? 1 : 0);
