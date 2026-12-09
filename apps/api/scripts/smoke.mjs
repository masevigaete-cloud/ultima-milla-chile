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
const ok = await call('PATCH', `/orders/${first.id}/status`, td, { status: 'delivered', proofReceiverName: 'Juan', lat: -33.45, lng: -70.6 });
check('chofer marca entregado', ok.data.status === 'delivered', ok.data);

const tr = await call('GET', `/tracking/${ok.data.trackingCode}`);
check('seguimiento público', tr.data.status === 'delivered' && !('recipientName' in tr.data), tr.data);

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

console.log(failures ? `\n${failures} fallas` : '\nTodo OK');
process.exit(failures ? 1 : 0);
