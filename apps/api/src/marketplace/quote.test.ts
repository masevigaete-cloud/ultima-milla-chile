import { describe, expect, it } from 'vitest';
import { quoteCarrier, rankQuotes } from './quote';

const orders = [
  { id: 'a', comuna: 'Ñuñoa', packages: 1 },
  { id: 'b', comuna: 'Puente Alto', packages: 2 },
];

describe('cotización marketplace', () => {
  it('usa tarifa negociada si la tienda está conectada', () => {
    const rates = [
      { shipperId: null, comuna: 'Ñuñoa', pricePerOrder: 3000, pricePerExtraPackage: 500 },
      { shipperId: 's1', comuna: null, pricePerOrder: 2000, pricePerExtraPackage: 0 },
    ];
    expect(quoteCarrier('c', rates, orders, 's1').total).toBe(4000);
    const pub = quoteCarrier('c', rates, orders, null);
    expect(pub.total).toBe(3000);
    expect(pub.uncovered).toEqual(['b']);
  });
  it('prioriza cobertura completa y luego precio', () => {
    const r = rankQuotes([
      { carrierTenantId: 'barato-incompleto', total: 1000, perOrder: {}, uncovered: ['b'] },
      { carrierTenantId: 'caro', total: 9000, perOrder: {}, uncovered: [] },
      { carrierTenantId: 'medio', total: 5000, perOrder: {}, uncovered: [] },
    ]);
    expect(r.map((x) => x.carrierTenantId)).toEqual(['medio', 'caro', 'barato-incompleto']);
  });
});
