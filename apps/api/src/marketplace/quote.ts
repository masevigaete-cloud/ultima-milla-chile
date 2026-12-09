import { findRate, Rate } from '../billing/pricing';

export interface QuoteOrder { id: string; comuna: string; packages: number }
export interface CarrierQuote {
  carrierTenantId: string;
  total: number;           // neto
  perOrder: Record<string, number>;
  uncovered: string[];     // pedidos en comunas sin tarifa (sin cobertura)
}

/** Cotiza un grupo de pedidos con las tarifas de un transportista (negociadas si existen, si no las públicas). */
export function quoteCarrier(carrierTenantId: string, rates: Rate[], orders: QuoteOrder[], shipperId: string | null): CarrierQuote {
  const perOrder: Record<string, number> = {};
  const uncovered: string[] = [];
  let total = 0;
  for (const o of orders) {
    const r = findRate(rates, { ...o, codAmount: 0, shipperId });
    if (!r) { uncovered.push(o.id); continue; }
    const price = r.pricePerOrder + Math.max(0, o.packages - 1) * r.pricePerExtraPackage;
    perOrder[o.id] = price;
    total += price;
  }
  return { carrierTenantId, total, perOrder, uncovered };
}

/** Ordena: primero los que cubren todo, luego por precio. */
export function rankQuotes<T extends CarrierQuote>(quotes: T[]): T[] {
  return [...quotes].sort((a, b) => a.uncovered.length - b.uncovered.length || a.total - b.total);
}
