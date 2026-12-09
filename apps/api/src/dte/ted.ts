import { createSign } from 'crypto';
import type { Caf } from './caf';
import { el, siiTimestamp, trunc } from './xml';

export interface TedInput {
  rutEmisor: string;
  tipoDte: number;
  folio: number;
  fechaEmision: string;
  rutReceptor: string;
  razonSocialReceptor: string;
  montoTotal: number;
  primerItem: string;
  timestamp?: string;
}

/**
 * Timbre Electrónico (TED): firma RSA-SHA1 del nodo DD con la llave del CAF.
 * Es lo que se imprime como código PDF417 en la representación impresa.
 */
export function buildTed(input: TedInput, caf: Caf): string {
  if (input.folio < caf.folioDesde || input.folio > caf.folioHasta) throw new Error('Folio fuera del rango del CAF');
  if (input.tipoDte !== caf.tipoDte) throw new Error('El CAF no corresponde al tipo de documento');
  const dd =
    '<DD>' +
    el('RE', input.rutEmisor) +
    el('TD', input.tipoDte) +
    el('F', input.folio) +
    el('FE', input.fechaEmision) +
    el('RR', input.rutReceptor) +
    el('RSR', trunc(input.razonSocialReceptor, 40)) +
    el('MNT', input.montoTotal) +
    el('IT1', trunc(input.primerItem, 40)) +
    caf.cafNodeXml +
    el('TSTED', input.timestamp ?? siiTimestamp()) +
    '</DD>';
  const signer = createSign('RSA-SHA1');
  signer.update(Buffer.from(dd, 'latin1'));
  const frmt = signer.sign(caf.privateKeyPem, 'base64');
  return `<TED version="1.0">${dd}<FRMT algoritmo="SHA1withRSA">${frmt}</FRMT></TED>`;
}

export function extractDd(ted: string): string {
  return ted.match(/<DD>[\s\S]*<\/DD>/)![0];
}
