import { BadRequestException, Body, Controller, ForbiddenException, Get, Patch, Post, Query } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Roles, STAFF } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { connections, orderEvents, orders, rates, shippers, tenants } from '../db/schema';
import { GeocodingService } from '../geo/geocoder';
import { NotificationsService } from '../notifications/notifications';
import { newTrackingCode } from '../orders/orders.service';
import { quoteCarrier, QuoteOrder, rankQuotes } from './quote';

const QuoteInput = z.object({ orderIds: z.array(z.string().uuid()).min(1).max(500) });
const DispatchInput = QuoteInput.extend({ carrierTenantId: z.string().uuid() });
const ListingInput = z.object({
  listed: z.boolean(), description: z.string().max(300).optional(),
  contactEmail: z.string().email().optional(), contactPhone: z.string().max(30).optional(),
});

/**
 * Marketplace de dos lados: las tiendas cotizan y envían con cualquier transportista publicado;
 * el pedido se replica en el transportista y su avance vuelve a la tienda.
 */
@Controller('marketplace')
export class MarketplaceController {
  constructor(private readonly db: DbService, private readonly notify: NotificationsService, private readonly geo: GeocodingService) {}

  private async kind(tenantId: string) {
    const [t] = await this.db.system.select().from(tenants).where(eq(tenants.id, tenantId));
    return t;
  }

  /** El transportista se publica (o se oculta) en el marketplace. Sus tarifas generales son las públicas. */
  @Roles(...ADMINS)
  @Patch('listing')
  async listing(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ListingInput)) i: z.infer<typeof ListingInput>) {
    const t = await this.kind(u.tenantId);
    if (t.kind !== 'courier') throw new ForbiddenException('Solo transportistas se publican');
    const [r] = await this.db.system.update(tenants).set(i).where(eq(tenants.id, u.tenantId))
      .returning({ listed: tenants.listed, description: tenants.description });
    return r;
  }

  /** Transportistas publicados, con las comunas que cubren y su precio desde. */
  @Get('carriers')
  async carriers(@Query('comuna') comuna?: string) {
    const cs = await this.db.system.select({
      id: tenants.id, name: tenants.name, description: tenants.description, contactEmail: tenants.contactEmail, contactPhone: tenants.contactPhone,
    }).from(tenants).where(and(eq(tenants.kind, 'courier'), eq(tenants.listed, true), eq(tenants.active, true)));
    if (!cs.length) return [];
    const rs = await this.db.system.select().from(rates).where(and(inArray(rates.tenantId, cs.map((c) => c.id)), isNull(rates.shipperId)));
    return cs.map((c) => {
      const mine = rs.filter((r) => r.tenantId === c.id);
      const q = comuna ? quoteCarrier(c.id, mine, [{ id: 'x', comuna, packages: 1 }], null) : null;
      return {
        ...c,
        comunas: [...new Set(mine.map((r) => r.comuna ?? 'Todas'))],
        priceFrom: mine.length ? Math.min(...mine.map((r) => r.pricePerOrder)) : null,
        priceForComuna: q && !q.uncovered.length ? q.total : null,
      };
    }).filter((c) => c.priceFrom !== null && (!comuna || c.priceForComuna !== null));
  }

  private async storeOrders(u: AuthUser, ids: string[]) {
    const t = await this.kind(u.tenantId);
    if (t.kind !== 'store') throw new ForbiddenException('Disponible para cuentas de tienda');
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(orders).where(inArray(orders.id, ids)));
  }

  /** Compara transportistas para los pedidos elegidos (más conveniente primero). */
  @Roles(...STAFF)
  @Post('quote')
  async quote(@CurrentUser() u: AuthUser, @Body(new ZodPipe(QuoteInput)) i: z.infer<typeof QuoteInput>) {
    const os: QuoteOrder[] = await this.storeOrders(u, i.orderIds);
    const cs = await this.db.system.select({ id: tenants.id, name: tenants.name }).from(tenants)
      .where(and(eq(tenants.kind, 'courier'), eq(tenants.listed, true), eq(tenants.active, true)));
    if (!cs.length) return [];
    const conns = await this.db.system.select().from(connections).where(eq(connections.storeTenantId, u.tenantId));
    const rs = await this.db.system.select().from(rates).where(inArray(rates.tenantId, cs.map((c) => c.id)));
    const quotes = cs.map((c) => {
      const shipperId = conns.find((x) => x.courierTenantId === c.id)?.shipperId ?? null;
      return { ...quoteCarrier(c.id, rs.filter((r) => r.tenantId === c.id), os, shipperId), name: c.name, connected: !!shipperId };
    }).filter((q) => q.uncovered.length < os.length);
    return rankQuotes(quotes);
  }

  /** Envía los pedidos con el transportista elegido (conecta la tienda automáticamente la primera vez). */
  @Roles(...STAFF)
  @Post('dispatch')
  async dispatch(@CurrentUser() u: AuthUser, @Body(new ZodPipe(DispatchInput)) i: z.infer<typeof DispatchInput>) {
    const os = (await this.storeOrders(u, i.orderIds)).filter((o) => ['created', 'ready'].includes(o.status) && !o.linkedOrderId);
    if (!os.length) throw new BadRequestException('No hay pedidos pendientes de envío');
    const [carrier] = await this.db.system.select().from(tenants)
      .where(and(eq(tenants.id, i.carrierTenantId), eq(tenants.kind, 'courier'), eq(tenants.listed, true)));
    if (!carrier) throw new BadRequestException('Transportista no disponible');
    const store = await this.kind(u.tenantId);

    // Conexión tienda <-> transportista
    let [conn] = await this.db.system.select().from(connections)
      .where(and(eq(connections.storeTenantId, u.tenantId), eq(connections.courierTenantId, carrier.id)));
    if (!conn) {
      const shipper = await this.db.forTenant(carrier.id, async (tx) => (await tx.insert(shippers).values({
        tenantId: carrier.id, name: store.name, rut: store.rut, razonSocial: store.razonSocial, giro: store.giro,
        pickupAddress: store.direccion, pickupComuna: store.comuna,
      }).returning())[0]);
      [conn] = await this.db.system.insert(connections).values({ storeTenantId: u.tenantId, courierTenantId: carrier.id, shipperId: shipper.id }).returning();
    }

    const carrierRates = await this.db.forTenant(carrier.id, (tx) => tx.select().from(rates));
    const q = quoteCarrier(carrier.id, carrierRates, os, conn.shipperId);
    const sendable = os.filter((o) => !q.uncovered.includes(o.id));
    if (!sendable.length) throw new BadRequestException('El transportista no cubre esas comunas');

    // Pedido espejo en el transportista
    const mirrors = await this.db.forTenant(carrier.id, async (tx) => {
      const rows = await tx.insert(orders).values(sendable.map((o) => ({
        tenantId: carrier.id, shipperId: conn.shipperId, trackingCode: newTrackingCode(), externalRef: o.trackingCode, source: 'marketplace',
        status: 'ready' as const, recipientName: o.recipientName, recipientPhone: o.recipientPhone, recipientEmail: o.recipientEmail,
        address: o.address, comuna: o.comuna, region: o.region, lat: o.lat, lng: o.lng, packages: o.packages, weightKg: o.weightKg,
        codAmount: o.codAmount, notes: o.notes, linkedTenantId: u.tenantId, linkedOrderId: o.id,
      }))).returning();
      await tx.insert(orderEvents).values(rows.map((r) => ({ tenantId: carrier.id, orderId: r.id, status: 'ready' as const, note: `Recibido de ${store.name}` })));
      return rows;
    });

    await this.db.forTenant(u.tenantId, async (tx) => {
      for (const m of mirrors) {
        await tx.update(orders).set({
          status: 'ready', carrierTenantId: carrier.id, quotedPrice: q.perOrder[m.linkedOrderId!],
          linkedTenantId: carrier.id, linkedOrderId: m.id,
        }).where(eq(orders.id, m.linkedOrderId!));
      }
      await tx.insert(orderEvents).values(mirrors.map((m) => ({
        tenantId: u.tenantId, orderId: m.linkedOrderId!, status: 'ready' as const, note: `Enviado con ${carrier.name}`, byUserId: u.userId,
      })));
    });
    this.geo.enqueue(carrier.id, mirrors.filter((m) => m.lat === null).map((m) => m.id));
    const comunas = [...new Set(mirrors.map((m) => m.comuna))].slice(0, 3).join(', ');
    await this.notify.notifyTenant(carrier.id, {
      type: 'marketplace.dispatch',
      title: `${store.name} te eligió`,
      body: `${mirrors.length} envío(s) nuevo(s) para ${comunas}${conn.createdAt > new Date(Date.now() - 60_000) ? ' · cliente nuevo' : ''}`,
      data: { screen: 'pedidos', storeTenantId: u.tenantId, orderIds: mirrors.map((m) => m.id) },
    });
    return { carrier: carrier.name, sent: mirrors.length, notCovered: q.uncovered, total: sendable.reduce((a, o) => a + q.perOrder[o.id], 0) };
  }
}
