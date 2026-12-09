import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { and, eq, gte, lt } from 'drizzle-orm';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Roles } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { orders, rates, shippers, statements } from '../db/schema';
import { DteService } from '../dte/dte.service';
import { buildStatement } from './pricing';

const RateInput = z.object({
  shipperId: z.string().uuid().nullable().default(null),
  comuna: z.string().nullable().default(null),
  pricePerOrder: z.number().int().nonnegative(),
  pricePerExtraPackage: z.number().int().nonnegative().default(0),
});
const Period = z.object({
  shipperId: z.string().uuid(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Panel de cobro: tarifas, estados de cuenta a tiendas y facturación (DTE 33). */
@Controller('billing')
export class BillingController {
  constructor(private readonly db: DbService, private readonly dte: DteService) {}

  @Roles(...ADMINS)
  @Get('rates')
  rates(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(rates));
  }

  @Roles(...ADMINS)
  @Post('rates')
  addRate(@CurrentUser() u: AuthUser, @Body(new ZodPipe(RateInput)) r: z.infer<typeof RateInput>) {
    return this.db.forTenant(u.tenantId, async (tx) => (await tx.insert(rates).values({ ...r, tenantId: u.tenantId }).returning())[0]);
  }

  /** Previsualiza o genera el estado de cuenta de una tienda (entregas en [from, to)). */
  @Roles(...ADMINS)
  @Post('statements')
  generate(@CurrentUser() u: AuthUser, @Body(new ZodPipe(Period)) p: z.infer<typeof Period>, @Query('preview') preview?: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const rs = await tx.select().from(rates);
      const os = await tx.select().from(orders).where(and(
        eq(orders.shipperId, p.shipperId), eq(orders.status, 'delivered'),
        gte(orders.deliveredAt, new Date(`${p.from}T00:00:00-03:00`)), lt(orders.deliveredAt, new Date(`${p.to}T00:00:00-03:00`)),
      ));
      const st = buildStatement(rs, os);
      if (preview === 'true') return st;
      if (st.missingRate.length) throw new BadRequestException(`${st.missingRate.length} pedidos sin tarifa`);
      const [row] = await tx.insert(statements).values({
        tenantId: u.tenantId, shipperId: p.shipperId, periodStart: p.from, periodEnd: p.to, ordersCount: st.ordersCount,
        neto: st.neto, iva: st.iva, total: st.total, codCollected: st.codCollected, lines: st.lines,
      }).returning();
      return row;
    });
  }

  @Get('statements')
  list(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, (tx) =>
      tx.select().from(statements).where(u.role === 'store' ? eq(statements.shipperId, u.shipperId ?? '') : undefined));
  }

  /** Emite la factura electrónica (DTE 33) del estado de cuenta a la tienda. */
  @Roles(...ADMINS)
  @Post('statements/:id/invoice')
  async invoice(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const { st, shipper } = await this.db.forTenant(u.tenantId, async (tx) => {
      const [st] = await tx.select().from(statements).where(eq(statements.id, id));
      if (!st) throw new NotFoundException();
      if (st.status !== 'draft') throw new BadRequestException('Estado de cuenta ya facturado');
      const [shipper] = await tx.select().from(shippers).where(eq(shippers.id, st.shipperId));
      if (!shipper.rut || !shipper.razonSocial) throw new BadRequestException('La tienda no tiene RUT o razón social');
      return { st, shipper };
    });
    const lines = (st.lines as { comuna: string; orders: number; unitPrice: number; extraPackages: number; extraPrice: number }[])
      .flatMap((l) => [
        { nombre: `Despachos ${l.comuna} ${st.periodStart} a ${st.periodEnd}`, cantidad: l.orders, precioUnitario: l.unitPrice },
        ...(l.extraPackages ? [{ nombre: `Bultos adicionales ${l.comuna}`, cantidad: l.extraPackages, precioUnitario: l.extraPrice }] : []),
      ]);
    const doc = await this.dte.issue(u.tenantId, 33, {
      rut: shipper.rut!, razonSocial: shipper.razonSocial!, giro: shipper.giro ?? undefined,
      direccion: shipper.pickupAddress ?? undefined, comuna: shipper.pickupComuna ?? undefined,
    }, lines);
    await this.db.forTenant(u.tenantId, (tx) => tx.update(statements).set({ status: 'invoiced', dteId: doc.id }).where(eq(statements.id, id)));
    return { statementId: id, dteId: doc.id, folio: doc.folio, total: doc.total };
  }

  @Roles(...ADMINS)
  @Post('statements/:id/paid')
  paid(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.forTenant(u.tenantId, (tx) => tx.update(statements).set({ status: 'paid' }).where(eq(statements.id, id)).returning());
  }
}
