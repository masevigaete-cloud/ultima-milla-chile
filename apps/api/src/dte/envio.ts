import type { Certificate } from './signer';
import { signXml } from './signer';
import { el, siiTimestamp } from './xml';

export const RUT_SII = '60803000-K';

export interface Caratula {
  rutEmisor: string;
  rutEnvia: string;
  fechaResolucion: string;
  numeroResolucion: number;
}

/** Sobre EnvioDTE: agrupa DTE firmados para enviarlos al SII. */
export function buildEnvioDte(dteXmls: string[], caratula: Caratula, cert: Certificate, now = new Date()): string {
  const counts = new Map<number, number>();
  for (const x of dteXmls) {
    const t = Number(x.match(/<TipoDTE>(\d+)<\/TipoDTE>/)?.[1]);
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const subtot = [...counts].map(([t, n]) => `<SubTotDTE>${el('TpoDTE', t)}${el('NroDTE', n)}</SubTotDTE>`).join('');
  const body = dteXmls.map((x) => x.replace(/^<\?xml[^>]*>\s*/, '')).join('');
  const xml =
    '<EnvioDTE xmlns="http://www.sii.cl/SiiDte" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
    'xsi:schemaLocation="http://www.sii.cl/SiiDte EnvioDTE_v10.xsd" version="1.0">' +
    '<SetDTE ID="SetDoc">' +
    '<Caratula version="1.0">' +
    el('RutEmisor', caratula.rutEmisor) + el('RutEnvia', caratula.rutEnvia) + el('RutReceptor', RUT_SII) +
    el('FchResol', caratula.fechaResolucion) + el('NroResol', caratula.numeroResolucion) +
    el('TmstFirmaEnv', siiTimestamp(now)) + subtot +
    '</Caratula>' + body +
    '</SetDTE></EnvioDTE>';
  return '<?xml version="1.0" encoding="ISO-8859-1"?>\n' + signXml(xml, 'SetDoc', '/*', cert);
}
