import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuthUser, CurrentUser, Roles, STAFF } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { drivers, orderEvents, orders, routes } from '../db/schema';
import { MailService } from '../notifications/mail';
import { OrdersService } from '../orders/orders.service';
import { planRoutes } from './optimizer';

const PlanInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  depot: z.object({ lat: z.number(), lng: z.number() }),
  driverIds: z.array(z.string().uuid()).min(1),
  /** Si no se indica, se usan todos los pedidos "created"/"ready" con coordenadas. */
  orderIds: z.array(z.string().uuid()).optional(),
  dryRun: z.boolean().default(false),
});

@Controller('routes')
export class RoutingController {
  constructor(private readonly db: DbService, private readonly orders: OrdersService, private readonly mail: MailService) {}

  @Roles(...STAFF)
  @Get()
  list(@CurrentUser() u: AuthUser, @Query('date') date?: string) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(routes).where(date ? eq(routes.date, date) : undefined));
  }

  /** Arma rutas óptimas y asigna choferes. Con dryRun solo devuelve la propuesta. */
  @Roles(...STAFF)
  @Post('plan')
  plan(@CurrentUser() u: AuthUser, @Body(new ZodPipe(PlanInput)) input: z.infer<typeof PlanInput>) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const ds = await tx.select().from(drivers).where(and(inArray(drivers.id, input.driverIds), eq(drivers.active, true)));
      if (!ds.length) throw new BadRequestException('Sin choferes activos');
      const os = await tx.select().from(orders).where(and(
        input.orderIds ? inArray(orders.id, input.orderIds) : inArray(orders.status, ['created', 'ready']),
        isNotNull(orders.lat), isNotNull(orders.lng),
      ));
      const plan = planRoutes(
        input.depot,
        os.map((o) => ({ id: o.id, lat: o.lat!, lng: o.lng!, packages: o.packages })),
        ds.map((d) => ({ id: d.id, capacity: d.capacity ?? 60 })),
      );
      if (input.dryRun) return plan;
      const created = [];
      for (const r of plan.routes) {
        const [route] = await tx.insert(routes).values({
          tenantId: u.tenantId, driverId: r.vehicleId, date: input.date, stopOrder: r.stops, distanceKm: r.distanceKm,
        }).returning();
        await this.orders.assign(tx, u.tenantId, r.stops, route.id, r.vehicleId, u.userId);
        created.push(route);
      }
      return { routes: created, unassigned: plan.unassigned };
    });
  }

  /** Ruta del día para la app del chofer, con paradas en orden. */
  @Roles('driver')
  @Get('mine')
  mine(@CurrentUser() u: AuthUser, @Query('date') date: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const rs = await tx.select().from(routes).where(and(eq(routes.driverId, u.driverId!), eq(routes.date, date)));
      return Promise.all(rs.map(async (r) => {
        const os = r.stopOrder.length ? await tx.select().from(orders).where(inArray(orders.id, r.stopOrder)) : [];
        const byId = new Map(os.map((o) => [o.id, o]));
        return { ...r, stops: r.stopOrder.map((id) => byId.get(id)).filter(Boolean) };
      }));
    });
  }

  @Roles('driver', ...STAFF)
  @Post(':id/start')
  start(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [r] = await tx.select().from(routes).where(eq(routes.id, id));
      if (!r || (u.role === 'driver' && r.driverId !== u.driverId)) throw new NotFoundException();
      await tx.update(routes).set({ status: 'in_progress' }).where(eq(routes.id, id));
      const started = await tx.update(orders).set({ status: 'in_route' })
        .where(and(eq(orders.routeId, id), eq(orders.status, 'assigned')))
        .returning({ id: orders.id, linkedTenantId: orders.linkedTenantId, linkedOrderId: orders.linkedOrderId });
      if (started.length) {
        await tx.insert(orderEvents).values(started.map((o) => ({ tenantId: u.tenantId, orderId: o.id, status: 'in_route' as const, byUserId: u.userId })));
      }
      await this.orders.syncLinked(started, 'in_route');
      this.mail.notifyRecipients(u.tenantId, started.map((o) => o.id), 'in_route');
      return { ok: true, started: started.length };
    });
  }
}
