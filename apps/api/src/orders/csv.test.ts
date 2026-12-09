import { describe, expect, it } from 'vitest';
import { csvToOrders, parseItems } from './csv';

describe('importación CSV', () => {
  it('lee columnas en español con ; y comillas', () => {
    const csv = 'Referencia;Nombre;Dirección;Comuna;Bultos;Monto cobrar\n' +
      'A1;"Pérez, Juan";Av. Siempre Viva 123;Providencia;2;15000\n' +
      'A2;Ana;;Ñuñoa;1;0\n';
    const r = csvToOrders(csv);
    expect(r.valid).toHaveLength(1);
    expect(r.valid[0]).toMatchObject({ externalRef: 'A1', recipientName: 'Pérez, Juan', packages: 2, codAmount: 15000, source: 'csv' });
    expect(r.errors[0].row).toBe(3);
  });
  it('acepta la plantilla con BOM de Excel', () => {
    const r = csvToOrders('\uFEFFReferencia;Nombre;Direccion;Comuna\nX1;Ana;Calle 1;Maipú\n');
    expect(r.valid[0]).toMatchObject({ externalRef: 'X1', comuna: 'Maipú' });
  });
});

describe('productos en la planilla', () => {
  it('lee SKU y cantidad', () => {
    expect(parseItems('POL-M x2, GORRO')).toEqual([{ sku: 'POL-M', qty: 2 }, { sku: 'GORRO', qty: 1 }]);
    const r = csvToOrders('Nombre;Direccion;Comuna;Productos\nAna;Calle 1;Maipú;TAZA x3\n');
    expect(r.valid[0].items).toEqual([{ sku: 'TAZA', qty: 3 }]);
  });
});
