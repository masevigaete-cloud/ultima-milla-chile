import { CreateOrderInput } from '@um/shared';

/** Parser CSV simple (soporta comillas). Columnas esperadas en español; ver docs/importar-pedidos.md */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const sep = text.split('\n')[0].includes(';') ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const HEADER_MAP: Record<string, keyof CreateOrderInput> = {
  referencia: 'externalRef', nombre: 'recipientName', destinatario: 'recipientName', telefono: 'recipientPhone',
  email: 'recipientEmail', correo: 'recipientEmail', direccion: 'address', comuna: 'comuna', region: 'region',
  bultos: 'packages', peso: 'weightKg', monto_cobrar: 'codAmount', notas: 'notes', lat: 'lat', lng: 'lng',
};
const NUMERIC = new Set(['packages', 'weightKg', 'codAmount', 'lat', 'lng']);

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_');

/** "POL-M x2, GORRO" → [{sku:'POL-M',qty:2},{sku:'GORRO',qty:1}] */
export function parseItems(s: string) {
  return s.split(/[,|/]+/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^(.+?)\s*[x×*]\s*(\d+)$/i);
    return m ? { sku: m[1].trim(), qty: Number(m[2]) } : { sku: p, qty: 1 };
  });
}

export function csvToOrders(text: string): { valid: CreateOrderInput[]; errors: { row: number; error: string }[] } {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const keys = header.map((h) => HEADER_MAP[norm(h)]);
  const valid: CreateOrderInput[] = [];
  const errors: { row: number; error: string }[] = [];
  rows.forEach((r, i) => {
    const obj: Record<string, unknown> = { source: 'csv' };
    const pj = header.findIndex((h) => ['productos', 'sku'].includes(norm(h)));
    if (pj >= 0 && r[pj]?.trim()) obj.items = parseItems(r[pj]);
    keys.forEach((k, j) => {
      const v = r[j]?.trim();
      if (!k || !v) return;
      obj[k] = NUMERIC.has(k) ? Number(v.replace(',', '.')) : v;
    });
    const p = CreateOrderInput.safeParse(obj);
    if (p.success) valid.push(p.data);
    else errors.push({ row: i + 2, error: p.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') });
  });
  return { valid, errors };
}
