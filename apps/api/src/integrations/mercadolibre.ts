import { Body, Controller, Get, HttpCode, Post, Query, Res } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Response } from 'express';
import { ADMINS, AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { encryptSecret } from '../common/crypto';
import { DbService } from '../db/db.service';
import { integrations } from '../db/schema';
import { OrdersService } from '../orders/orders.service';
import { mercadoLibreOrderItems, mercadoLibreShipmentToOrder } from './adapters';
import { MercadoLibreService, ML_AUTH, mlConfigured, readState, signState } from './mercadolibre.service';

export { readState, signState } from './mercadolibre.service';

@Controller('integrations/mercadolibre')
export class MercadoLibreController {
  constructor(private readonly db: DbService, private readonly ml: MercadoLibreService, private readonly orders: OrdersService) {}

  /** URL para que la tienda autorice su cuenta de Mercado Libre. */
  @Roles(...ADMINS, 'store')
  @Get('connect')
  connect(@CurrentUser() u: AuthUser) {
    if (!mlConfigured()) return { configured: false, message: 'Falta registrar la app en developers.mercadolibre.cl (ML_CLIENT_ID, ML_CLIENT_SECRET, ML_REDIRECT_URI).' };
    const url = `${ML_AUTH}?response_type=code&client_id=${process.env.ML_CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.ML_REDIRECT_URI!)}&state=${signState(u.tenantId, u.shipperId)}`;
    return { configured: true, url };
  }

  @Public()
  @Get('callback')
  async callback(@Query('code') code: string, @Query('state') state: string, @Res() res: Response) {
    const web = process.env.WEB_URL ?? 'http://localhost:3000';
    const st = readState(state);
    if (!code || !st) return res.redirect(`${web}/integraciones?ml=error`);
    try {
      const t = await this.ml.exchange(code);
      const creds = encryptSecret(JSON.stringify({ accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 }));
      const account = String(t.user_id);
      await this.db.forTenant(st.t, async (tx) => {
        const [ex] = await tx.select().from(integrations).where(and(eq(integrations.provider, 'mercadolibre'), eq(integrations.externalAccountId, account)));
        if (ex) await tx.update(integrations).set({ credentialsEncrypted: creds, active: true }).where(eq(integrations.id, ex.id));
        else await tx.insert(integrations).values({ tenantId: st.t, shipperId: st.s, provider: 'mercadolibre', externalAccountId: account, credentialsEncrypted: creds });
      });
      return res.redirect(`${web}/integraciones?ml=ok`);
    } catch {
      return res.redirect(`${web}/integraciones?ml=error`);
    }
  }

  /** Notificaciones de ML. Responde 200 siempre (si no, ML reintenta por una hora) y procesa en segundo plano. */
  @Public()
  @Post('notifications')
  @HttpCode(200)
  notifications(@Body() n: { topic?: string; resource?: string; user_id?: number }) {
    if (n?.user_id && n.resource && ['shipments', 'orders_v2'].includes(n.topic ?? '')) {
      setTimeout(() => this.process(n.topic!, n.resource!, String(n.user_id)).catch((e) => console.warn('ML', e.message)), 0);
    }
    return { ok: true };
  }

  async process(topic: string, resource: string, userId: string) {
    const [integ] = await this.db.system.select().from(integrations)
      .where(and(eq(integrations.provider, 'mercadolibre'), eq(integrations.externalAccountId, userId), eq(integrations.active, true)));
    if (!integ) return;
    // Solo aceptamos rutas conocidas: el cuerpo no viene firmado
    const m = resource.match(/^\/(shipments|orders)\/(\d+)$/);
    if (!m) return;
    let shipmentId = m[1] === 'shipments' ? m[2] : null;
    let order: any = null;
    if (m[1] === 'orders') {
      order = await this.ml.get(integ.id, `/orders/${m[2]}`);
      shipmentId = order?.shipping?.id ? String(order.shipping.id) : null;
    }
    if (!shipmentId) return;
    const sh = await this.ml.get(integ.id, `/shipments/${shipmentId}`);
    const o = mercadoLibreShipmentToOrder(sh);
    if (!o) return;
    if (!order && sh.order_id) order = await this.ml.get(integ.id, `/orders/${sh.order_id}`).catch(() => null);
    await this.orders.createMany(integ.tenantId, [{ ...o, items: mercadoLibreOrderItems(order), shipperId: integ.shipperId ?? undefined }]);
  }
}
