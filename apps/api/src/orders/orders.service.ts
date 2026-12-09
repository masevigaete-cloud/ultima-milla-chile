import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { canTransition, CreateOrderInput, OrderStatus } from '@um/shared';
import { randomBytes } from 'crypto';
import { and, desc, eq, inArray, SQL } from 'drizzle-orm';
import { AuthUser } from '../common/auth';
import { Db, DbService } from '../db/db.service';
import { orderEvents, orderItems, orders } from '../db/schema';
import { GeocodingService } from '../geo/geocoder';
import { InventoryService } from '../inventory/inventory';
import { MailService } from '../notifications/mail';

export function newTrackingCode(): string {
  // 10 caracteres sin ambigüedades (sin 0/O/1/I)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join('');
}

export interface StatusChange {
  status: OrderStatus;
  note?: string;
  lat?: number;
  lng?: number;
  proofPhotoUrl?: string;
  proofReceiverName?: string;
  proofReceiverRut?: string;
  failureReason?: string;
}

@Injectable()
export class OrdersService {
  constructor(private readonly db: DbService, private readonly geo: GeocodingService, private readonly inv: InventoryService, private readonly mail: MailService) {}

  /** Inserta pedidos (idempotente por tenant+source+externalRef). */
  async createMany(tenantId: string, inputs: CreateOrderInput[], byUserId?: string, tx?: Db) {
    const run = async (t: Db) => {
      if (!inputs.length) return [];
      const values = inputs.map(({ items, ...i }) => ({ ...i, tenantId, trackingCode: newTrackingCode() }));
      const itemsByCode = new Map(values.map((v, n) => [v.trackingCode, inputs[n].items]));
      const rows = await t.insert(orders).values(values).onConflictDoNothing().returning();
      // Inventario: descuenta los productos de los pedidos nuevos (los repetidos no se descuentan dos veces)
      for (const r of rows) await this.inv.applyOrder(t, tenantId, r.id, itemsByCode.get(r.trackingCode), -1);
      // Ubicación automática: la tienda solo escribe dirección y comuna
      this.geo.enqueue(tenantId, rows.filter((r) => r.lat === null).map((r) => r.id));
      if (rows.length) {
        await t.insert(orderEvents).values(rows.map((o) => ({ tenantId, orderId: o.id, status: o.status, byUserId })));
      }
      return rows;
    };
    return tx ? run(tx) : this.db.forTenant(tenantId, run);
  }

  list(u: AuthUser, filter: { status?: OrderStatus; routeId?: string; limit?: number }) {
    return this.db.forTenant(u.tenantId, (tx) => {
      const conds: SQL[] = [];
      if (u.role === 'store') conds.push(eq(orders.shipperId, u.shipperId ?? '00000000-0000-0000-0000-000000000000'));
      if (u.role === 'driver') conds.push(eq(orders.driverId, u.driverId ?? '00000000-0000-0000-0000-000000000000'));
      if (filter.status) conds.push(eq(orders.status, filter.status));
      if (filter.routeId) conds.push(eq(orders.routeId, filter.routeId));
      return tx.select().from(orders).where(and(...conds)).orderBy(desc(orders.createdAt)).limit(Math.min(filter.limit ?? 200, 1000));
    });
  }

  async get(u: AuthUser, id: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [o] = await tx.select().from(orders).where(eq(orders.id, id));
      if (!o) throw new NotFoundException();
      this.assertVisible(u, o);
      const events = await tx.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(orderEvents.createdAt);
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
      return { ...o, events, items };
    });
  }

  async changeStatus(u: AuthUser, id: string, change: StatusChange) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [o] = await tx.select().from(orders).where(eq(orders.id, id));
      if (!o) throw new NotFoundException();
      this.assertVisible(u, o);
      if (u.role === 'store' && change.status !== 'cancelled') throw new ForbiddenException();
      // Pedido de tienda ya entregado a un transportista: su avance lo informa el transportista.
      if (o.carrierTenantId && change.status !== 'cancelled') throw new ForbiddenException('Este pedido lo actualiza el transportista');
      if (!canTransition(o.status, change.status)) {
        throw new BadRequestException(`No se puede pasar de ${o.status} a ${change.status}`);
      }
      if (change.status === 'delivered' && !change.proofReceiverName && !change.proofPhotoUrl) {
        throw new BadRequestException('La entrega requiere nombre de quien recibe o foto');
      }
      const [updated] = await tx.update(orders).set({
        status: change.status,
        deliveredAt: change.status === 'delivered' ? new Date() : undefined,
        proofPhotoUrl: change.proofPhotoUrl,
        proofReceiverName: change.proofReceiverName,
        proofReceiverRut: change.proofReceiverRut,
        failureReason: change.status === 'failed' ? change.failureReason : undefined,
        ...(change.status === 'cancelled' || change.status === 'ready' ? { routeId: null, driverId: null } : {}),
      }).where(eq(orders.id, id)).returning();
      await tx.insert(orderEvents).values({
        tenantId: u.tenantId, orderId: id, status: change.status, note: change.note ?? change.failureReason,
        lat: change.lat, lng: change.lng, byUserId: u.userId,
      });
      if (change.status === 'cancelled' || change.status === 'returned') await this.inv.applyOrder(tx, u.tenantId, id, undefined, 1);
      await this.syncLinked([updated], change.status, change.note ?? change.failureReason, updated);
      this.mail.notifyRecipients(u.tenantId, [id], change.status);
      return updated;
    });
  }

  async assign(tx: Db, tenantId: string, orderIds: string[], routeId: string, driverId: string | null, byUserId: string) {
    if (!orderIds.length) return;
    await tx.update(orders).set({ routeId, driverId, status: 'assigned' }).where(inArray(orders.id, orderIds));
    await tx.insert(orderEvents).values(orderIds.map((orderId) => ({ tenantId, orderId, status: 'assigned' as const, byUserId })));
    const rows = await tx.select({ id: orders.id, linkedTenantId: orders.linkedTenantId, linkedOrderId: orders.linkedOrderId })
      .from(orders).where(inArray(orders.id, orderIds));
    await this.syncLinked(rows, 'assigned');
  }

  /**
   * Marketplace: replica el estado en el pedido espejo de la otra empresa
   * (del transportista hacia la tienda, o la cancelación de la tienda hacia el transportista).
   */
  async syncLinked(rows: { linkedTenantId: string | null; linkedOrderId: string | null }[], status: OrderStatus, note?: string, proof?: { proofPhotoUrl?: string | null; proofReceiverName?: string | null }) {
    const linked = rows.filter((r) => r.linkedTenantId && r.linkedOrderId);
    for (const r of linked) {
      await this.db.forTenant(r.linkedTenantId!, async (tx) => {
        const [o] = await tx.update(orders).set({
          status, deliveredAt: status === 'delivered' ? new Date() : undefined,
          failureReason: status === 'failed' ? note : undefined,
          proofPhotoUrl: proof?.proofPhotoUrl ?? undefined, proofReceiverName: proof?.proofReceiverName ?? undefined,
        }).where(eq(orders.id, r.linkedOrderId!)).returning({ id: orders.id });
        if (o) await tx.insert(orderEvents).values({ tenantId: r.linkedTenantId!, orderId: o.id, status, note });
      });
    }
  }

  /** Seguimiento público por código (sin datos sensibles). */
  async track(code: string) {
    const [o] = await this.db.system.select({
      id: orders.id, trackingCode: orders.trackingCode, status: orders.status, comuna: orders.comuna, deliveredAt: orders.deliveredAt,
      proofPhotoUrl: orders.proofPhotoUrl, proofReceiverName: orders.proofReceiverName,
    }).from(orders).where(eq(orders.trackingCode, code.toUpperCase()));
    if (!o) throw new NotFoundException();
    const events = await this.db.system.select({ status: orderEvents.status, at: orderEvents.createdAt })
      .from(orderEvents).where(eq(orderEvents.orderId, o.id)).orderBy(orderEvents.createdAt);
    const { id: _id, proofReceiverName, ...pub } = o;
    // Solo el primer nombre de quien recibió: suficiente para el cliente, sin exponer datos de más
    return { ...pub, receivedBy: proofReceiverName?.split(' ')[0] ?? null, events };
  }

  private assertVisible(u: AuthUser, o: typeof orders.$inferSelect) {
    if (u.role === 'store' && o.shipperId !== u.shipperId) throw new NotFoundException();
    if (u.role === 'driver' && o.driverId !== u.driverId) throw new NotFoundException();
  }
}
