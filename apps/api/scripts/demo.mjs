// Datos de demostración para revisar la plataforma (API_URL, por defecto http://localhost:3001).
// Crea 2 transportistas publicados con precios distintos, choferes y una tienda con pedidos.
// Se puede correr varias veces: si las cuentas ya existen, no las duplica.
const API = process.env.API_URL ?? 'http://localhost:3001';
const CLAVE = 'demo1234';

async function call(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
  return data;
}
function rut(n) { let s = 0, m = 2; for (const d of String(n).split('').reverse()) { s += +d * m; m = m === 7 ? 2 : m + 1; } const r = 11 - (s % 11); return `${n}-${r === 11 ? 0 : r === 10 ? 'K' : r}`; }

async function cuenta(kind, companyName, rutNum, email, name) {
  try {
    return (await call('POST', '/auth/login', null, { email, password: CLAVE })).token;
  } catch {
    return (await call('POST', '/auth/register', null, { companyName, companyRut: rut(rutNum), kind, name, email, password: CLAVE })).token;
  }
}

async function transportista(nombre, rutNum, email, tarifaBase, comunas, choferes) {
  const t = await cuenta('courier', nombre, rutNum, email, `Admin ${nombre}`);
  const existentes = await call('GET', '/billing/rates', t);
  if (!existentes.length) {
    await call('POST', '/billing/rates', t, { pricePerOrder: tarifaBase, pricePerExtraPackage: 600 });
    for (const [comuna, precio] of comunas) await call('POST', '/billing/rates', t, { comuna, pricePerOrder: precio, pricePerExtraPackage: 600 });
  }
  await call('PATCH', '/marketplace/listing', t, { listed: true, description: `Despachos en Santiago desde ${tarifaBase.toLocaleString('es-CL')} + IVA` });
  await call('PATCH', '/company', t, { razonSocial: `${nombre} SpA`, giro: 'Transporte de carga por carretera', acteco: 492300, direccion: 'Av. Matta 500', comuna: 'Santiago' });
  const ds = await call('GET', '/drivers', t);
  for (const [i, c] of choferes.entries()) {
    if (ds.some((d) => d.name === c)) continue;
    await call('POST', '/drivers', t, { name: c, phone: `+5699000000${i}`, vehicle: 'Furgón', capacity: 40, email: `${email.split('@')[0]}.chofer${i + 1}@demo.cl`, password: CLAVE });
  }
  return t;
}

const PEDIDOS = [
  ['Camila Rojas', 'Av. Irarrázaval 2401', 'Ñuñoa', -33.4545, -70.5986],
  ['Diego Muñoz', 'Los Leones 1200', 'Providencia', -33.4300, -70.6040],
  ['Valentina Soto', 'Av. Pajaritos 2300', 'Maipú', -33.5040, -70.7570],
  ['Matías Fuentes', 'Gran Avenida 5500', 'San Miguel', -33.5010, -70.6520],
  ['Javiera Díaz', 'Av. Apoquindo 4500', 'Las Condes', -33.4150, -70.5850],
  ['Benjamín Vera', 'Av. Vicuña Mackenna 7110', 'La Florida', -33.5200, -70.5990],
  ['Antonia Pérez', 'Av. Los Pajaritos 4000', 'Maipú', -33.4980, -70.7400],
  ['Tomás Herrera', 'Manuel Montt 1500', 'Providencia', -33.4410, -70.6200],
];

(async () => {
  await transportista('Transportes Andes', 76111222, 'demo.transportista@demo.cl', 2900, [['Maipú', 3500], ['La Florida', 3300]], ['Pedro Lagos', 'Rosa Medina']);
  await transportista('Rápido Express', 76333444, 'demo.rapido@demo.cl', 2600, [['Las Condes', 3400]], ['Luis Tapia']);

  const tienda = await cuenta('store', 'Tienda Demo', 77555666, 'demo.tienda@demo.cl', 'Dueña Tienda Demo');
  await call('PATCH', '/company', tienda, { razonSocial: 'Tienda Demo SpA', giro: 'Venta al por menor por internet', acteco: 479100, direccion: 'Av. Italia 1000', comuna: 'Providencia' });
  // Inventario de ejemplo (la carga masiva es idempotente: deja el stock indicado)
  const PRODUCTOS = [['POL-M', 'Polera algodón talla M', 12990, 18], ['POL-L', 'Polera algodón talla L', 12990, 2], ['POL-S', 'Polera algodón talla S', 12990, 9],
    ['GOR-01', 'Gorro de lana', 8990, 25], ['TAZ-01', 'Taza cerámica 350 ml', 6990, 40], ['BOL-01', 'Bolso de tela', 9990, 1]];
  await call('POST', '/inventory/import', tienda, { rows: PRODUCTOS.map(([sku, name, price, stock]) => ({ sku, name, price, stock, lowStockAt: 3 })) });
  const actuales = await call('GET', '/orders', tienda);
  if (actuales.length < PEDIDOS.length) {
    for (const [i, [n, dir, comuna, lat, lng]] of PEDIDOS.entries()) {
      await call('POST', '/orders', tienda, { externalRef: `DEMO-${i + 1}`, recipientName: n, address: dir, comuna, lat, lng, recipientPhone: `+5698765432${i}`, packages: i % 3 === 0 ? 2 : 1, codAmount: i === 2 ? 15990 : 0, items: [{ sku: ['POL-M', 'GOR-01', 'TAZ-01'][i % 3], qty: 1 }] });
    }
  }
  console.log(`
Listo. Cuentas de demostración (clave: ${CLAVE}):
  Tienda:            demo.tienda@demo.cl          -> cotiza y envía sus 8 pedidos
  Transportista 1:   demo.transportista@demo.cl   (Transportes Andes)
  Transportista 2:   demo.rapido@demo.cl          (Rápido Express)
  Choferes (app):    demo.transportista.chofer1@demo.cl, demo.transportista.chofer2@demo.cl, demo.rapido.chofer1@demo.cl
`);
})().catch((e) => { console.error(e.message); process.exit(1); });
