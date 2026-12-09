import bwipjs from 'bwip-js';
import { XMLParser } from 'fast-xml-parser';
import PDFDocument from 'pdfkit';

/**
 * Representación impresa del DTE (formato carta), según el instructivo del SII:
 * recuadro rojo con RUT, tipo y folio arriba a la derecha, y el Timbre Electrónico
 * como código PDF417 (nivel de seguridad 5) con la leyenda de la resolución.
 */
export const TIPO_NOMBRE: Record<number, string> = {
  33: 'FACTURA ELECTRÓNICA', 34: 'FACTURA NO AFECTA O EXENTA ELECTRÓNICA', 39: 'BOLETA ELECTRÓNICA',
  41: 'BOLETA EXENTA ELECTRÓNICA', 52: 'GUÍA DE DESPACHO ELECTRÓNICA', 56: 'NOTA DE DÉBITO ELECTRÓNICA', 61: 'NOTA DE CRÉDITO ELECTRÓNICA',
};

const arr = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const clp = (n: unknown) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');
const fecha = (iso: string) => iso?.split('-').reverse().join('-');

/** Saca el nodo TED tal como fue firmado: es lo que va dentro del código de barras. */
export function tedFromXml(xml: string): string | null {
  const m = xml.match(/<TED[\s\S]*?<\/TED>/);
  return m ? m[0].replace(/>\s+</g, '><') : null;
}

export function parseDte(xml: string) {
  const p = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true });
  const doc = p.parse(xml);
  const d = doc?.DTE?.Documento ?? doc?.EnvioDTE?.SetDTE?.DTE?.Documento ?? doc?.EnvioBOLETA?.SetDTE?.DTE?.Documento;
  if (!d) throw new Error('XML sin Documento');
  const e = d.Encabezado;
  return {
    tipo: Number(e.IdDoc.TipoDTE), folio: Number(e.IdDoc.Folio), fecha: String(e.IdDoc.FchEmis),
    emisor: {
      rut: e.Emisor.RUTEmisor, razon: e.Emisor.RznSoc ?? e.Emisor.RznSocEmisor, giro: e.Emisor.GiroEmis ?? e.Emisor.GiroEmisor,
      dir: e.Emisor.DirOrigen, comuna: e.Emisor.CmnaOrigen,
    },
    receptor: { rut: e.Receptor?.RUTRecep, razon: e.Receptor?.RznSocRecep, giro: e.Receptor?.GiroRecep, dir: e.Receptor?.DirRecep, comuna: e.Receptor?.CmnaRecep },
    totales: { neto: e.Totales?.MntNeto, exento: e.Totales?.MntExe, iva: e.Totales?.IVA, total: e.Totales?.MntTotal },
    lineas: arr<any>(d.Detalle).map((l) => ({ nombre: l.NmbItem, cantidad: l.QtyItem ?? 1, precio: l.PrcItem, monto: l.MontoItem })),
    referencias: arr<any>(d.Referencia).map((r) => ({ tipo: r.TpoDocRef, folio: r.FolioRef, razon: r.RazonRef })),
  };
}

export async function dtePdf(xml: string, res: { numero: number; fecha: string }): Promise<Buffer> {
  const d = parseDte(xml);
  const ted = tedFromXml(xml);
  const barcode = ted
    ? await bwipjs.toBuffer({ bcid: 'pdf417', text: ted, eclevel: 5, columns: 12, scale: 2, height: 2 } as any)
    : null;

  const pdf = new PDFDocument({ size: 'LETTER', margin: 40 });
  const chunks: Buffer[] = [];
  pdf.on('data', (c) => chunks.push(c));
  const done = new Promise<Buffer>((ok) => pdf.on('end', () => ok(Buffer.concat(chunks))));
  const W = pdf.page.width - 80;
  const ink = '#101828';
  const muted = '#5B6472';

  // Emisor
  pdf.fillColor(ink).font('Helvetica-Bold').fontSize(14).text(d.emisor.razon ?? '', 40, 44, { width: W - 220 });
  pdf.font('Helvetica').fontSize(9).fillColor(muted)
    .text(d.emisor.giro ?? '', { width: W - 220 })
    .text([d.emisor.dir, d.emisor.comuna].filter(Boolean).join(', '), { width: W - 220 });

  // Recuadro rojo SII
  const bx = 40 + W - 200;
  pdf.lineWidth(2).strokeColor('#D0021B').rect(bx, 40, 200, 86).stroke();
  pdf.fillColor('#D0021B').font('Helvetica-Bold').fontSize(12)
    .text(`R.U.T.: ${d.emisor.rut}`, bx, 52, { width: 200, align: 'center' })
    .fontSize(11).text(TIPO_NOMBRE[d.tipo] ?? `DTE ${d.tipo}`, bx + 8, 72, { width: 184, align: 'center' })
    .fontSize(12).text(`N° ${d.folio}`, bx, 104, { width: 200, align: 'center' });
  pdf.fontSize(9).text(`S.I.I. - ${(d.emisor.comuna ?? '').toUpperCase()}`, bx, 132, { width: 200, align: 'center' });

  // Receptor
  let y = 160;
  pdf.lineWidth(0.5).strokeColor('#E4E5E0').roundedRect(40, y, W, 74, 6).stroke();
  const fila = (k: string, v: string | undefined, x: number, yy: number) => {
    pdf.font('Helvetica-Bold').fontSize(9).fillColor(muted).text(k, x, yy);
    pdf.font('Helvetica').fillColor(ink).text(v ?? '—', x + 62, yy, { width: W / 2 - 70 });
  };
  fila('Señor(es)', d.receptor.razon, 50, y + 10);
  fila('R.U.T.', d.receptor.rut, 50 + W / 2, y + 10);
  fila('Giro', d.receptor.giro, 50, y + 28);
  fila('Fecha', fecha(d.fecha), 50 + W / 2, y + 28);
  fila('Dirección', [d.receptor.dir, d.receptor.comuna].filter(Boolean).join(', '), 50, y + 46);

  // Detalle
  y += 92;
  const cols = [{ t: 'Descripción', x: 40, w: W - 250 }, { t: 'Cant.', x: 40 + W - 250, w: 60 }, { t: 'Precio', x: 40 + W - 190, w: 90 }, { t: 'Total', x: 40 + W - 100, w: 100 }];
  pdf.rect(40, y, W, 20).fill('#3538CD');
  pdf.fillColor('#fff').font('Helvetica-Bold').fontSize(9);
  cols.forEach((c, i) => pdf.text(c.t, c.x + 6, y + 6, { width: c.w - 12, align: i ? 'right' : 'left' }));
  y += 26;
  pdf.font('Helvetica').fillColor(ink);
  for (const l of d.lineas) {
    const h = Math.max(14, pdf.heightOfString(String(l.nombre), { width: cols[0].w - 12 }));
    pdf.text(String(l.nombre), cols[0].x + 6, y, { width: cols[0].w - 12 });
    pdf.text(String(l.cantidad), cols[1].x + 6, y, { width: cols[1].w - 12, align: 'right' });
    pdf.text(l.precio ? clp(l.precio) : '', cols[2].x + 6, y, { width: cols[2].w - 12, align: 'right' });
    pdf.text(clp(l.monto), cols[3].x + 6, y, { width: cols[3].w - 12, align: 'right' });
    y += h + 6;
    pdf.moveTo(40, y - 3).lineTo(40 + W, y - 3).lineWidth(0.5).strokeColor('#E4E5E0').stroke();
  }
  if (d.referencias.length) {
    y += 6;
    pdf.fontSize(8).fillColor(muted).text('Referencias: ' + d.referencias.map((r) => `${r.tipo} N° ${r.folio}${r.razon ? ` (${r.razon})` : ''}`).join(' · '), 40, y, { width: W });
    y += 16;
  }

  // Totales
  y = Math.max(y + 12, 470);
  const tx = 40 + W - 200;
  const tot = [['Monto neto', d.totales.neto], ['Monto exento', d.totales.exento], ['IVA 19%', d.totales.iva]].filter(([, v]) => v !== undefined && v !== '');
  pdf.fontSize(10);
  for (const [k, v] of tot) {
    pdf.fillColor(muted).font('Helvetica').text(String(k), tx, y, { width: 100 });
    pdf.fillColor(ink).text(clp(v), tx + 100, y, { width: 100, align: 'right' });
    y += 16;
  }
  pdf.rect(tx, y + 2, 200, 24).fill('#101828');
  pdf.fillColor('#C6F432').font('Helvetica-Bold').fontSize(12).text('TOTAL', tx + 8, y + 9).text(clp(d.totales.total), tx + 92, y + 9, { width: 100, align: 'right' });

  // Timbre electrónico
  const ty = Math.max(y - 70, 470);
  if (barcode) {
    const bw = barcode.readUInt32BE(16);
    const bh = barcode.readUInt32BE(20);
    const h = Math.min(90, (230 * bh) / bw);
    pdf.image(barcode, 40, ty, { width: (h * bw) / bh, height: h });
    pdf.fillColor(ink).font('Helvetica-Bold').fontSize(8).text('Timbre Electrónico SII', 40, ty + h + 4, { width: 230, align: 'center' });
    pdf.font('Helvetica').text(`Res. ${res.numero} de ${String(res.fecha).slice(0, 4)} · Verifique documento: www.sii.cl`, 40, ty + h + 15, { width: 230, align: 'center' });
  }
  pdf.end();
  return done;
}
