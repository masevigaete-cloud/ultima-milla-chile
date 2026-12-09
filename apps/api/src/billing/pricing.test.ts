import { describe, expect, it } from 'vitest';
import { buildStatement, findRate } from './pricing';

const rates = [
  { shipperId: null, comuna: null, pricePerOrder: 2500, pricePerExtraPackage: 500 },
  { shipperId: null, comuna: 'Maipú', pricePerOrder: 3000, pricePerExtraPackage: 500 },
  { shipperId: 's1', comuna: null, pricePerOrder: 2000, pricePerExtraPackage: 300 },
  { shipperId: 's1', comuna: 'Maipu', pricePerOrder: 2200, pricePerExtraPackage: 300 },
];

describe('tarifas', () => {
  it('elige la tarifa más específica', () => {
    expect(findRate(rates, { id: '1', comuna: 'maipu', packages: 1, codAmount: 0, shipperId: 's1' })!.pricePerOrder).toBe(2200);
    expect(findRate(rates, { id: '1', comuna: 'Ñuñoa', packages: 1, codAmount: 0, shipperId: 's1' })!.pricePerOrder).toBe(2000);
    expect(findRate(rates, { id: '1', comuna: 'Maipú', packages: 1, codAmount: 0, shipperId: 's2' })!.pricePerOrder).toBe(3000);
    expect(findRate(rates, { id: '1', comuna: 'Ñuñoa', packages: 1, codAmount: 0, shipperId: 's2' })!.pricePerOrder).toBe(2500);
  });
  it('calcula neto, IVA y recaudación', () => {
    const st = buildStatement(rates, [
      { id: '1', comuna: 'Ñuñoa', packages: 3, codAmount: 10000, shipperId: 's2' },
      { id: '2', comuna: 'Ñuñoa', packages: 1, codAmount: 0, shipperId: 's2' },
    ]);
    expect(st.neto).toBe(2500 + 1000 + 2500);
    expect(st.iva).toBe(1140);
    expect(st.total).toBe(7140);
    expect(st.codCollected).toBe(10000);
  });
});
