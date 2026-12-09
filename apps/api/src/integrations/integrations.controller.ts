import { BadRequestException, Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { integrations } from '../db/schema';
import { OrdersService } from '../orders/orders.service';
import { ADAPTERS } from './adapters';

const ConnectInput = z.object({
  provider: z.enum(['shopify', 'woocommerce', 'mercadolibre', 'jumpseller', 'vtex']),
  externalAccountId: z.string().min(1),
  shipperId: z.string().uuid().optional(),
  webhookSecret: z.string().optional(),
  accessToken: z.string().optional(),
});

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly db: DbService, private readonly orders: OrdersService) {}

  @Roles(...ADMINS, 'store')
  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select({
      id: integrations.id, provider: integrations.provider, externalAccountId: integrations.externalAccountId,
      shipperId: integrations.shipperId, active: integrations.active,
    }).from(integrations));
  }

  /** Conecta una tienda online. Los secretos se guardan cifrados. */
  @Roles(...ADMINS, 'store')
  @Post()
  connect(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ConnectInput)) i: z.infer<typeof ConnectInput>) {
    const shipperId = u.role === 'store' ? u.shipperId : i.shipperId;
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [row] = await tx.insert(integrations).values({
        tenantId: u.tenantId, shipperId, provider: i.provider, externalAccountId: i.externalAccountId.replace(/\/$/, ''),
        credentialsEncrypted: encryptSecret(JSON.stringify({ webhookSecret: i.webhookSecret, accessToken: i.accessToken })),
      }).returning({ id: integrations.id });
      return { ...row, webhookUrl: `/integrations/${i.provider}/webhook` };
    });
  }

  /** Webhook común: verifica firma, identifica la empresa y crea los pedidos (idempotente). */
  @Public()
  @Post(':provider/webhook')
  @HttpCode(200)
  async webhook(@Param('provider') provider: string, @Req() req: Request & { rawBody?: Buffer }, @Headers() headers: Record<string, string>) {
    const adapter = ADAPTERS[provider];
    if (!adapter) throw new NotFoundException();
    if (!req.rawBody) throw new BadRequestException();
    const account = adapter.accountId(headers, req.body);
    if (!account) throw new BadRequestException('Cuenta no identificada');
    const [integ] = await this.db.system.select().from(integrations)
      .where(and(eq(integrations.provider, provider), eq(integrations.externalAccountId, account), eq(integrations.active, true)));
    if (!integ) throw new NotFoundException();
    const creds = JSON.parse(decryptSecret(integ.credentialsEncrypted!).toString('utf8'));
    if (!creds.webhookSecret || !adapter.verify(req.rawBody, headers, creds.webhookSecret)) throw new UnauthorizedException();
    const inputs = adapter.toOrders(req.body).map((o) => ({ ...o, shipperId: integ.shipperId ?? undefined }));
    const created = await this.orders.createMany(integ.tenantId, inputs);
    return { received: inputs.length, created: created.length };
  }
}
