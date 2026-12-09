import { IVA_RATE } from '@um/shared';

export interface Rate { shipperId: string | null; comuna: string | null; pricePerOrder: number; pricePerExtraPackage: number }
export interface BillableOrder { id: string; comuna: string; packages: number; codAmount: number; shipperId: string | null }

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Prioridad: tarifa de la tienda + comuna > tarifa de la tienda > tarifa de la comuna > tarifa base. */
export function findRate(rates: Rate[], o: BillableOrder): Rate | undefined {
  const c = norm(o.comuna);
  const score = (r: Rate) => {
    if (r.shipperId && r.shipperId !== o.shipperId) return -1;
    if (r.comuna && norm(r.comuna) !== c) return -1;
    return (r.shipperId ? 2 : 0) + (r.comuna ? 1 : 0);
  };
  return rates.map((r) => [score(r), r] as const).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0])[0]?.[1];
}

export interface StatementLine { comuna: string; orders: number; extraPackages: number; unitPrice: number; extraPrice: number; amount: number }

/** Estado de cuenta: agrupa entregas por comuna/tarifa. Montos netos en CLP. */
export function buildStatement(rates: Rate[], orders: BillableOrder[]) {
  const lines = new Map<string, StatementLine>();
  const missing: string[] = [];
  let codCollected = 0;
  for (const o of orders) {
    codCollected += o.codAmount;
    const r = findRate(rates, o);
    if (!r) { missing.push(o.id); continue; }
    const key = `${r.comuna ?? 'General'}|${r.pricePerOrder}|${r.pricePerExtraPackage}`;
    const l = lines.get(key) ?? { comuna: r.comuna ?? 'General', orders: 0, extraPackages: 0, unitPrice: r.pricePerOrder, extraPrice: r.pricePerExtraPackage, amount: 0 };
    const extra = Math.max(0, o.packages - 1);
    l.orders += 1;
    l.extraPackages += extra;
    l.amount += r.pricePerOrder + extra * r.pricePerExtraPackage;
    lines.set(key, l);
  }
  const neto = [...lines.values()].reduce((a, l) => a + l.amount, 0);
  const iva = Math.round(neto * IVA_RATE);
  return { lines: [...lines.values()], neto, iva, total: neto + iva, codCollected, ordersCount: orders.length - missing.length, missingRate: missing };
}
