import { XMLParser } from 'fast-xml-parser';

export interface Caf {
  rutEmisor: string;
  razonSocial: string;
  tipoDte: number;
  folioDesde: number;
  folioHasta: number;
  fechaAutorizacion: string;
  /** Nodo <CAF>…</CAF> tal cual vino del SII; se incrusta textual dentro del TED. */
  cafNodeXml: string;
  /** Llave privada RSA (PEM) para firmar el timbre (TED). */
  privateKeyPem: string;
}

/** Lee el archivo CAF (XML de folios autorizados) descargado desde el sitio del SII. */
export function parseCaf(xml: string): Caf {
  const cafNode = xml.match(/<CAF\b[\s\S]*?<\/CAF>/)?.[0];
  const rsask = xml.match(/<RSASK>([\s\S]*?)<\/RSASK>/)?.[1]?.trim();
  if (!cafNode || !rsask) throw new Error('CAF inválido: falta nodo CAF o RSASK');
  const p = new XMLParser({ ignoreAttributes: false, parseTagValue: false }).parse(xml);
  const da = p.AUTORIZACION?.CAF?.DA;
  if (!da) throw new Error('CAF inválido: falta DA');
  return {
    rutEmisor: String(da.RE),
    razonSocial: String(da.RS),
    tipoDte: Number(da.TD),
    folioDesde: Number(da.RNG.D),
    folioHasta: Number(da.RNG.H),
    fechaAutorizacion: String(da.FA),
    cafNodeXml: cafNode.replace(/>\s+</g, '><'),
    privateKeyPem: rsask,
  };
}
