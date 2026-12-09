import { IVA_RATE } from '@um/shared';

export interface DteLine {
  nombre: string;
  cantidad: number;
  precioUnitario: number; // neto (sin IVA) para factura afecta
  exento?: boolean;
  unidad?: string;
}

export interface DteTotals { neto: number; exento: number; iva: number; total: number; lineTotals: number[] }

/** Totales según SII: montos enteros en CLP, IVA redondeado sobre el neto total. */
export function computeTotals(lines: DteLine[]): DteTotals {
  const lineTotals = lines.map((l) => Math.round(l.cantidad * l.precioUnitario));
  const neto = lineTotals.reduce((a, t, i) => a + (lines[i].exento ? 0 : t), 0);
  const exento = lineTotals.reduce((a, t, i) => a + (lines[i].exento ? t : 0), 0);
  const iva = Math.round(neto * IVA_RATE);
  return { neto, exento, iva, total: neto + exento + iva, lineTotals };
}
