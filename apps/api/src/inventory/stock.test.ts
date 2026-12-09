import { describe, expect, it } from 'vitest';
import { planStock, publishableStock } from './stock';

const products = [
  { id: 'p1', sku: 'POL-M', name: 'Polera M', stock: 5, lowStockAt: 3 },
  { id: 'p2', sku: 'GOR-1', name: 'Gorro', stock: 10, lowStockAt: 2 },
];

describe('inventario', () => {
  it('descuenta por SKU, agrupa repetidos y avisa stock bajo', () => {
    const p = planStock(products, [{ sku: 'pol-m', qty: 1 }, { sku: 'POL-M ', qty: 1 }, { sku: 'GOR-1', qty: 1 }, { sku: 'NO-EXISTE', qty: 2 }], -1);
    expect(p.moves).toEqual([{ productId: 'p1', delta: -2, newStock: 3 }, { productId: 'p2', delta: -1, newStock: 9 }]);
    expect(p.unknown).toEqual(['NO-EXISTE']);
    expect(p.low).toEqual([{ productId: 'p1', name: 'Polera M', stock: 3 }]);
  });
  it('repone al cancelar y nunca publica negativos', () => {
    expect(planStock(products, [{ sku: 'GOR-1', qty: 4 }], 1).moves[0]).toEqual({ productId: 'p2', delta: 4, newStock: 14 });
    expect(publishableStock(-2)).toBe(0);
  });
});
