/** Lógica pura de inventario (probada sin base de datos). */

export interface StockLine { sku: string; qty: number }
export interface ProductStock { id: string; sku: string; stock: number; lowStockAt: number; name: string }

const normSku = (s: string) => s.trim().toUpperCase();

/** Agrupa líneas por SKU (un pedido puede repetir el mismo producto). */
export function groupLines(lines: StockLine[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lines) m.set(normSku(l.sku), (m.get(normSku(l.sku)) ?? 0) + l.qty);
  return m;
}

export interface StockPlan {
  moves: { productId: string; delta: number; newStock: number }[];
  /** SKU del pedido que no existen en el inventario (el pedido se crea igual). */
  unknown: string[];
  /** Productos que quedan en o bajo su mínimo después del movimiento. */
  low: { productId: string; name: string; stock: number }[];
}

/**
 * Calcula el movimiento de stock de un pedido. sign = -1 descuenta (venta), +1 repone (cancelación).
 * Se permite quedar en negativo: la venta ya ocurrió en el canal; el negativo avisa que falta reponer.
 */
export function planStock(products: ProductStock[], lines: StockLine[], sign: -1 | 1): StockPlan {
  const bySku = new Map(products.map((p) => [normSku(p.sku), p]));
  const plan: StockPlan = { moves: [], unknown: [], low: [] };
  for (const [sku, qty] of groupLines(lines)) {
    const p = bySku.get(sku);
    if (!p) { plan.unknown.push(sku); continue; }
    const newStock = p.stock + sign * qty;
    plan.moves.push({ productId: p.id, delta: sign * qty, newStock });
    if (sign < 0 && newStock <= p.lowStockAt) plan.low.push({ productId: p.id, name: p.name, stock: newStock });
  }
  return plan;
}

/** Stock que se publica en los canales: nunca negativo. */
export const publishableStock = (stock: number) => Math.max(0, stock);
