import type { Caf } from './caf';
import type { Certificate } from './signer';
import { signXml } from './signer';
import { buildTed } from './ted';
import { computeTotals, DteLine } from './totals';
import { el, siiDate, siiTimestamp, trunc } from './xml';

export interface Emisor {
  rut: string; razonSocial: string; giro: string; acteco: number; direccion: string; comuna: string;
}
export interface Receptor {
  rut: string; razonSocial: string; giro?: string; direccion?: string; comuna?: string;
}
export interface DteInput {
  tipoDte: 33 | 34 | 52 | 56 | 61;
  folio: number;
  fechaEmision?: string;
  emisor: Emisor;
  receptor: Receptor;
  lineas: DteLine[];
  /** Para notas de crédito/débito: documento referenciado. */
  referencia?: { tipoDoc: number; folio: number; fecha: string; codRef?: 1 | 2 | 3; razon: string };
}

/** Arma y firma un DTE (factura, nota de crédito, etc.) con su timbre TED. */
export function buildDte(input: DteInput, caf: Caf, cert: Certificate, now = new Date()): { xml: string; totals: ReturnType<typeof computeTotals>; id: string } {
  const fecha = input.fechaEmision ?? siiDate(now);
  const totals = computeTotals(input.lineas);
  const id = `T${input.tipoDte}F${input.folio}`;
  const exentoDoc = input.tipoDte === 34;

  const detalle = input.lineas.map((l, i) =>
    '<Detalle>' +
    el('NroLinDet', i + 1) +
    (l.exento && !exentoDoc ? el('IndExe', 1) : '') +
    el('NmbItem', trunc(l.nombre, 80)) +
    el('QtyItem', l.cantidad) +
    el('UnmdItem', l.unidad) +
    el('PrcItem', l.precioUnitario) +
    el('MontoItem', totals.lineTotals[i]) +
    '</Detalle>').join('');

  const totales = exentoDoc
    ? el('MntExe', totals.exento + totals.neto) + el('MntTotal', totals.exento + totals.neto)
    : el('MntNeto', totals.neto) + el('MntExe', totals.exento || undefined) + el('TasaIVA', 19) + el('IVA', totals.iva) + el('MntTotal', totals.total);

  const ref = input.referencia
    ? '<Referencia>' + el('NroLinRef', 1) + el('TpoDocRef', input.referencia.tipoDoc) + el('FolioRef', input.referencia.folio) +
      el('FchRef', input.referencia.fecha) + el('CodRef', input.referencia.codRef) + el('RazonRef', trunc(input.referencia.razon, 90)) + '</Referencia>'
    : '';

  const ted = buildTed({
    rutEmisor: input.emisor.rut, tipoDte: input.tipoDte, folio: input.folio, fechaEmision: fecha,
    rutReceptor: input.receptor.rut, razonSocialReceptor: input.receptor.razonSocial,
    montoTotal: exentoDoc ? totals.exento + totals.neto : totals.total, primerItem: input.lineas[0]?.nombre ?? '',
    timestamp: siiTimestamp(now),
  }, caf);

  const documento =
    `<Documento ID="${id}">` +
    '<Encabezado>' +
    '<IdDoc>' + el('TipoDTE', input.tipoDte) + el('Folio', input.folio) + el('FchEmis', fecha) + '</IdDoc>' +
    '<Emisor>' + el('RUTEmisor', input.emisor.rut) + el('RznSoc', trunc(input.emisor.razonSocial, 100)) +
    el('GiroEmis', trunc(input.emisor.giro, 80)) + el('Acteco', input.emisor.acteco) +
    el('DirOrigen', trunc(input.emisor.direccion, 70)) + el('CmnaOrigen', input.emisor.comuna) + '</Emisor>' +
    '<Receptor>' + el('RUTRecep', input.receptor.rut) + el('RznSocRecep', trunc(input.receptor.razonSocial, 100)) +
    el('GiroRecep', trunc(input.receptor.giro, 40)) + el('DirRecep', trunc(input.receptor.direccion, 70)) +
    el('CmnaRecep', input.receptor.comuna) + '</Receptor>' +
    '<Totales>' + totales + '</Totales>' +
    '</Encabezado>' +
    detalle + ref + ted +
    el('TmstFirma', siiTimestamp(now)) +
    '</Documento>';

  const unsigned = `<DTE xmlns="http://www.sii.cl/SiiDte" version="1.0">${documento}</DTE>`;
  const xml = signXml(unsigned, id, '/*', cert);
  return { xml, totals, id };
}
