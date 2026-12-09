import { createVerify, generateKeyPairSync } from 'crypto';
import forge from 'node-forge';
import { describe, expect, it } from 'vitest';
import { SignedXml } from 'xml-crypto';
import { parseCaf } from './caf';
import { buildDte } from './dte-builder';
import { buildEnvioDte } from './envio';
import { dtePdf, parseDte, tedFromXml } from './pdf';
import { extractDd } from './ted';
import { computeTotals } from './totals';

// CAF de prueba (las llaves reales las entrega el SII al solicitar folios)
const cafKeys = generateKeyPairSync('rsa', { modulusLength: 1024 });
const cafXml = `<?xml version="1.0"?>
<AUTORIZACION>
<CAF version="1.0">
<DA><RE>76086428-5</RE><RS>EMPRESA DE PRUEBA</RS><TD>33</TD><RNG><D>1</D><H>50</H></RNG><FA>2026-12-01</FA>
<RSAPK><M>xx</M><E>Aw==</E></RSAPK><IDK>100</IDK></DA>
<FRMA algoritmo="SHA1withRSA">firma</FRMA>
</CAF>
<RSASK>${cafKeys.privateKey.export({ type: 'pkcs1', format: 'pem' })}</RSASK>
<RSAPUBK>${cafKeys.publicKey.export({ type: 'spki', format: 'pem' })}</RSAPUBK>
</AUTORIZACION>`;

function selfSignedCert() {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86400000);
  cert.setSubject([{ name: 'commonName', value: 'Prueba' }]);
  cert.setIssuer([{ name: 'commonName', value: 'Prueba' }]);
  cert.sign(keys.privateKey);
  return { privateKeyPem: forge.pki.privateKeyToPem(keys.privateKey), certPem: forge.pki.certificateToPem(cert) };
}

const cert = selfSignedCert();
const caf = parseCaf(cafXml);
const input = {
  tipoDte: 33 as const, folio: 7, fechaEmision: '2026-12-09',
  emisor: { rut: '76086428-5', razonSocial: 'EMPRESA DE PRUEBA', giro: 'Transporte', acteco: 492300, direccion: 'Calle 1', comuna: 'Santiago' },
  receptor: { rut: '11111111-1', razonSocial: 'Tienda & Cía', giro: 'Comercio', direccion: 'Calle 2', comuna: 'Ñuñoa' },
  lineas: [{ nombre: 'Despachos Ñuñoa', cantidad: 10, precioUnitario: 2500 }, { nombre: 'Bultos adicionales', cantidad: 3, precioUnitario: 500 }],
};

describe('totales', () => {
  it('IVA 19% redondeado', () => {
    expect(computeTotals(input.lineas)).toMatchObject({ neto: 26500, iva: 5035, total: 31535 });
  });
});

describe('DTE', () => {
  const { xml, id } = buildDte(input, caf, cert, new Date('2026-12-09T15:00:00Z'));

  it('lee el CAF', () => {
    expect(caf).toMatchObject({ tipoDte: 33, folioDesde: 1, folioHasta: 50, rutEmisor: '76086428-5' });
  });

  it('arma encabezado, totales y escapa caracteres', () => {
    expect(id).toBe('T33F7');
    expect(xml).toContain('<MntNeto>26500</MntNeto><TasaIVA>19</TasaIVA><IVA>5035</IVA><MntTotal>31535</MntTotal>');
    expect(xml).toContain('Tienda &amp; Cía');
    expect(xml).toContain('<TmstFirma>2026-12-09T12:00:00</TmstFirma>');
  });

  it('timbre TED verificable con la llave pública del CAF', () => {
    const ted = xml.match(/<TED[\s\S]*<\/TED>/)![0];
    const dd = extractDd(ted);
    const frmt = ted.match(/<FRMT[^>]*>([^<]+)</)![1];
    const v = createVerify('RSA-SHA1');
    v.update(Buffer.from(dd, 'latin1'));
    expect(v.verify(cafKeys.publicKey, frmt, 'base64')).toBe(true);
  });

  it('firma XMLDSig válida', () => {
    const sig = new SignedXml({ publicCert: cert.certPem });
    const node = xml.match(/<Signature[\s\S]*<\/Signature>/)![0];
    sig.loadSignature(node);
    expect(sig.checkSignature(xml)).toBe(true);
  });

  it('genera el PDF con timbre PDF417', async () => {
    const d = parseDte(xml);
    expect(d).toMatchObject({ tipo: 33, folio: input.folio });
    expect(tedFromXml(xml)).toMatch(/^<TED version="1.0"><DD>/);
    const pdf = await dtePdf(xml, { numero: 80, fecha: '2014-08-22' });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    if (process.env.DTE_PDF_OUT) (await import('fs')).writeFileSync(process.env.DTE_PDF_OUT, pdf);
  });

  it('rechaza folio fuera de rango', () => {
    expect(() => buildDte({ ...input, folio: 51 }, caf, cert)).toThrow(/rango/);
  });

  it('arma el EnvioDTE firmado', () => {
    const envio = buildEnvioDte([xml], { rutEmisor: '76086428-5', rutEnvia: '11111111-1', fechaResolucion: '2026-01-01', numeroResolucion: 0 }, cert);
    expect(envio).toContain('<SubTotDTE><TpoDTE>33</TpoDTE><NroDTE>1</NroDTE></SubTotDTE>');
    expect(envio).toContain('<RutReceptor>60803000-K</RutReceptor>');
    expect((envio.match(/<Signature[\s>]/g) ?? []).length).toBe(2);
    // firma del sobre (SetDoc) válida
    const sigs = envio.match(/<Signature[\s>][\s\S]*?<\/Signature>/g)!;
    const env = new SignedXml({ publicCert: cert.certPem });
    env.loadSignature(sigs[1]);
    expect(env.checkSignature(envio)).toBe(true);
  });
});
