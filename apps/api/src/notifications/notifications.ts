import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuthUser, CurrentUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { memberships, notifications, pushTokens } from '../db/schema';

export interface NewNotification {
  type: string;
  title: string;
  body: string;
  /** Datos para abrir la pantalla correcta (ej. { screen: 'pedidos' }). */
  data?: Record<string, unknown>;
}

/** Arma los mensajes para la API de push de Expo (sirve para iOS y Android). */
export function expoMessages(tokens: string[], n: NewNotification) {
  return tokens
    .filter((t) => /^Expo(nent)?PushToken\[.+\]$/.test(t))
    .map((to) => ({ to, title: n.title, body: n.body, data: { type: n.type, ...n.data }, sound: 'default' }));
}

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DbService) {}

  /**
   * Avisa a una empresa: queda en el panel (campana) y llega como push a los celulares
   * de sus administradores y operadores. Nunca hace fallar la operación que lo dispara.
   */
  async notifyTenant(tenantId: string, n: NewNotification) {
    try {
      await this.db.forTenant(tenantId, (tx) => tx.insert(notifications).values({ tenantId, ...n, data: n.data ?? {} }));
      const staff = await this.db.system.select({ userId: memberships.userId }).from(memberships)
        .where(and(eq(memberships.tenantId, tenantId), inArray(memberships.role, ['owner', 'admin', 'dispatcher'])));
      if (!staff.length) return;
      const tokens = await this.db.system.select({ token: pushTokens.token }).from(pushTokens)
        .where(inArray(pushTokens.userId, staff.map((s) => s.userId)));
      const messages = expoMessages(tokens.map((t) => t.token), n);
      if (!messages.length || process.env.PUSH_DISABLED === 'true') return;
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(messages),
      });
    } catch (e) {
      console.warn('No se pudo enviar la notificación', e);
    }
  }
}

const TokenInput = z.object({ token: z.string().min(10).max(200), platform: z.enum(['ios', 'android', 'web']).optional() });

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const items = await tx.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(50);
      return { unread: items.filter((i) => !i.readAt).length, items };
    });
  }

  @Post('read-all')
  readAll(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      await tx.update(notifications).set({ readAt: new Date() }).where(isNull(notifications.readAt));
      return { ok: true };
    });
  }

  @Post(':id/read')
  read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      await tx.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, id));
      return { ok: true };
    });
  }

  /** La app móvil registra su token de push al iniciar sesión. */
  @Post('push-token')
  async register(@CurrentUser() u: AuthUser, @Body(new ZodPipe(TokenInput)) i: z.infer<typeof TokenInput>) {
    await this.db.system.insert(pushTokens).values({ userId: u.userId, token: i.token, platform: i.platform })
      .onConflictDoUpdate({ target: pushTokens.token, set: { userId: u.userId } });
    return { ok: true };
  }
}
