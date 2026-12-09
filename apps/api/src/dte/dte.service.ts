import { dtePdf } from './pdf';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { formatRutSii } from '@um/shared';
import { desc, eq, sql } from 'drizzle-orm';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { Db, DbService } from '../db/db.service';
import { cafs, dteDocuments, siiCredentials, tenants } from '../db/schema';
import { parseCaf } from './caf';
import { buildDte, DteInput, Receptor } from './dte-builder';
import { buildEnvioDte } from './envio';
import { SiiClient } from './sii-client';
import { Certificate, loadP12 } from './signer';
import type { DteLine } from './totals';

/** Facturador electrónico propio: cada empresa emite con su RUT, certificado y folios (CAF). */
@Injectable()
export class DteService {
  constructor(private readonly db: DbService) {}

  async saveCredentials(tenantId: string, p12: Buffer, password: string, data: { rutEnvia: string; fechaResolucion: string; numeroResolucion: number; environment: 'certificacion' | 'produccion' }) {
    loadP12(p12, password); // valida antes de guardar
    const row = {
      tenantId, certP12Encrypted: encryptSecret(p12), certPasswordEncrypted: encryptSecret(password),
      rutEnvia: formatRutSii(data.rutEnvia), fechaResolucion: data.fechaResolucion, numeroResolucion: data.numeroResolucion, environment: data.environment,
    };
    await this.db.system.insert(siiCredentials).values(row).onConflictDoUpdate({ target: siiCredentials.tenantId, set: row });
    return { ok: true };
  }

  async uploadCaf(tenantId: string, xml: string) {
    const caf = parseCaf(xml);
    const [t] = await this.db.system.select().from(tenants).where(eq(tenants.id, tenantId));
    if (formatRutSii(caf.rutEmisor) !== t.rut) throw new BadRequestException('El CAF no pertenece al RUT de la empresa');
    return this.db.forTenant(tenantId, async (tx) => {
      const [row] = await tx.insert(cafs).values({
        tenantId, dteType: caf.tipoDte, folioFrom: caf.folioDesde, folioTo: caf.folioHasta, nextFolio: caf.folioDesde,
        cafXmlEncrypted: encryptSecret(xml),
      }).returning({ id: cafs.id, dteType: cafs.dteType, folioFrom: cafs.folioFrom, folioTo: cafs.folioTo });
      return row;
    });
  }

  listCafs(tenantId: string) {
    return this.db.forTenant(tenantId, (tx) => tx.select({
      id: cafs.id, dteType: cafs.dteType, folioFrom: cafs.folioFrom, folioTo: cafs.folioTo, nextFolio: cafs.nextFolio,
    }).from(cafs));
  }

  list(tenantId: string) {
    return this.db.forTenant(tenantId, (tx) => tx.select({
      id: dteDocuments.id, dteType: dteDocuments.dteType, folio: dteDocuments.folio, receiverRut: dteDocuments.receiverRut,
      receiverName: dteDocuments.receiverName, total: dteDocuments.total, issuedAt: dteDocuments.issuedAt, siiStatus: dteDocuments.siiStatus,
      siiTrackId: dteDocuments.siiTrackId,
    }).from(dteDocuments).orderBy(desc(dteDocuments.createdAt)).limit(500));
  }

  async getXml(tenantId: string, id: string) {
    return this.db.forTenant(tenantId, async (tx) => {
      const [d] = await tx.select().from(dteDocuments).where(eq(dteDocuments.id, id));
      if (!d) throw new NotFoundException();
      return d.xml;
    });
  }

  /** PDF imprimible con timbre PDF417 (para enviar al cliente o imprimir). */
  async getPdf(tenantId: string, id: string) {
    const xml = await this.getXml(tenantId, id);
    const [cred] = await this.db.forTenant(tenantId, (tx) => tx.select().from(siiCredentials).limit(1));
    return dtePdf(xml, { numero: cred?.numeroResolucion ?? 0, fecha: cred?.fechaResolucion ?? String(new Date().getFullYear()) });
  }

  /** Toma el siguiente folio de forma atómica (bloqueo de fila). */
  private async nextFolio(tx: Db, dteType: number) {
    // Un solo CAF a la vez (el más antiguo con folios), bloqueado para evitar folios duplicados.
    const pick = sql`(select ${cafs.id} from ${cafs} where ${cafs.dteType} = ${dteType} and ${cafs.nextFolio} <= ${cafs.folioTo} order by ${cafs.folioFrom} limit 1 for update)`;
    const [c] = await tx.update(cafs).set({ nextFolio: sql`${cafs.nextFolio} + 1` })
      .where(sql`${cafs.id} = ${pick}`)
      .returning();
    if (!c) throw new BadRequestException(`No quedan folios para el tipo ${dteType}. Sube un nuevo CAF.`);
    return { folio: c.nextFolio - 1, caf: parseCaf(decryptSecret(c.cafXmlEncrypted).toString('utf8')) };
  }

  private async credentials(tenantId: string): Promise<{ cert: Certificate; cred: typeof siiCredentials.$inferSelect }> {
    const [cred] = await this.db.system.select().from(siiCredentials).where(eq(siiCredentials.tenantId, tenantId));
    if (!cred) throw new BadRequestException('Falta configurar el certificado digital y la resolución SII');
    const cert = loadP12(decryptSecret(cred.certP12Encrypted), decryptSecret(cred.certPasswordEncrypted).toString('utf8'));
    return { cert, cred };
  }

  /** Emite un DTE: folio + timbre + firma, lo guarda y lo envía al SII. */
  async issue(tenantId: string, tipoDte: DteInput['tipoDte'], receptor: Receptor, lineas: DteLine[], referencia?: DteInput['referencia']) {
    const [t] = await this.db.system.select().from(tenants).where(eq(tenants.id, tenantId));
    if (!t.razonSocial || !t.giro || !t.acteco || !t.direccion || !t.comuna) {
      throw new BadRequestException('Completa razón social, giro, actividad económica, dirección y comuna de la empresa');
    }
    const { cert, cred } = await this.credentials(tenantId);
    const doc = await this.db.forTenant(tenantId, async (tx) => {
      const { folio, caf } = await this.nextFolio(tx, tipoDte);
      const { xml, totals } = buildDte({
        tipoDte, folio,
        emisor: { rut: t.rut, razonSocial: t.razonSocial!, giro: t.giro!, acteco: t.acteco!, direccion: t.direccion!, comuna: t.comuna! },
        receptor: { ...receptor, rut: formatRutSii(receptor.rut) }, lineas, referencia,
      }, caf, cert);
      const [d] = await tx.insert(dteDocuments).values({
        tenantId, dteType: tipoDte, folio, receiverRut: formatRutSii(receptor.rut), receiverName: receptor.razonSocial,
        neto: totals.neto, exento: totals.exento, iva: totals.iva, total: totals.total,
        issuedAt: xml.match(/<FchEmis>([^<]+)/)![1], xml,
      }).returning();
      return d;
    });
    await this.send(tenantId, doc.id, { cert, cred, rutEmisor: t.rut }).catch(() => undefined); // se reintenta luego
    return doc;
  }

  async send(tenantId: string, id: string, ctx?: { cert: Certificate; cred: typeof siiCredentials.$inferSelect; rutEmisor: string }) {
    const c = ctx ?? { ...(await this.credentials(tenantId)), rutEmisor: (await this.db.system.select().from(tenants).where(eq(tenants.id, tenantId)))[0].rut };
    return this.db.forTenant(tenantId, async (tx) => {
      const [d] = await tx.select().from(dteDocuments).where(eq(dteDocuments.id, id));
      if (!d) throw new NotFoundException();
      const envio = buildEnvioDte([d.xml], {
        rutEmisor: c.rutEmisor, rutEnvia: c.cred.rutEnvia, fechaResolucion: c.cred.fechaResolucion, numeroResolucion: c.cred.numeroResolucion,
      }, c.cert);
      const client = new SiiClient(c.cert, c.cred.environment as 'certificacion' | 'produccion');
      try {
        const trackId = await client.upload(envio, c.cred.rutEnvia, c.rutEmisor);
        await tx.update(dteDocuments).set({ siiTrackId: trackId, siiStatus: 'sent' }).where(eq(dteDocuments.id, id));
        return { trackId };
      } catch (e) {
        await tx.update(dteDocuments).set({ siiResponse: String(e) }).where(eq(dteDocuments.id, id));
        throw e;
      }
    });
  }

  async refreshStatus(tenantId: string, id: string) {
    const { cert, cred } = await this.credentials(tenantId);
    const [t] = await this.db.system.select().from(tenants).where(eq(tenants.id, tenantId));
    return this.db.forTenant(tenantId, async (tx) => {
      const [d] = await tx.select().from(dteDocuments).where(eq(dteDocuments.id, id));
      if (!d?.siiTrackId) throw new BadRequestException('Documento aún no enviado');
      const r = await new SiiClient(cert, cred.environment as 'certificacion' | 'produccion').uploadStatus(d.siiTrackId, t.rut);
      const map: Record<string, string> = { EPR: 'accepted', RCT: 'rejected', RFR: 'rejected', RCH: 'rejected', RPR: 'accepted_with_repairs' };
      const siiStatus = map[r.estado] ?? 'sent';
      await tx.update(dteDocuments).set({ siiStatus, siiResponse: `${r.estado} ${r.glosa ?? ''}` }).where(eq(dteDocuments.id, id));
      return { siiStatus, ...r };
    });
  }
}
