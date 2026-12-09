import { Injectable } from '@nestjs/common';
import type { OrderStatus } from '@um/shared';
import { trackingUrl } from '@um/shared';
import { eq, inArray } from 'drizzle-orm';
import { DbService } from '../db/db.service';
import { orders, shippers, tenants } from '../db/schema';
import { esc } from '../dte/xml';

/**
 * Correo al destinatario con el link de seguimiento, en los momentos que importan:
 * va en camino, entregado y no se pudo entregar. Proveedor: Resend (RESEND_API_KEY + EMAIL_FROM).
 * Sin esas variables no se envía nada (queda en el log), así el sistema funciona igual en local.
 */
const MENSAJES: Partial<Record<OrderStatus, { asunto: string; titulo: string; texto: string }>> = {
  in_route: { asunto: 'Tu pedido va en camino', titulo: '¡Tu pedido va en camino! 🚚', texto: 'Hoy llega a tu dirección. Puedes ver dónde va en todo momento:' },
  delivered: { asunto: 'Tu pedido fue entregado', titulo: 'Pedido entregado ✅', texto: 'Tu pedido ya fue entregado. Puedes ver el detalle y la foto de entrega aquí:' },
  failed: { asunto: 'No pudimos entregar tu pedido', titulo: 'No pudimos entregar tu pedido', texto: 'Hoy no logramos entregarlo. Te contactaremos para coordinar un nuevo intento. Revisa el detalle aquí:' },
};

export function recipientEmail(o: { recipientName: string; trackingCode: string; comuna: string }, status: OrderStatus, store: string, webUrl: string) {
  const m = MENSAJES[status];
  if (!m) return null;
  const link = trackingUrl(webUrl, o.trackingCode);
  const nombre = esc(o.recipientName.split(' ')[0]);
  const html = `<!doctype html><html><body style="margin:0;background:#F7F7F4;font-family:Inter,Arial,sans-serif;color:#101828">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E4E5E0;border-radius:16px">
<tr><td style="padding:28px 28px 8px"><span style="display:inline-block;background:#3538CD;color:#fff;font-weight:700;border-radius:8px;padding:4px 9px">${esc(store)}</span></td></tr>
<tr><td style="padding:8px 28px"><h1 style="font-size:22px;margin:12px 0">${m.titulo}</h1>
<p style="font-size:15px;line-height:1.5;margin:0 0 18px">Hola ${nombre}, ${m.texto}</p>
<a href="${link}" style="display:inline-block;background:#3538CD;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Seguir mi pedido</a>
<p style="font-size:13px;color:#5B6472;margin:18px 0 0">Código de seguimiento: <b>${esc(o.trackingCode)}</b> · ${esc(o.comuna)}</p></td></tr>
<tr><td style="padding:22px 28px;color:#5B6472;font-size:12px">Envío gestionado con tiendix</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `${m.asunto} · ${store}`, html };
}

@Injectable()
export class MailService {
  constructor(private readonly db: DbService) {}

  async send(to: string, subject: string, html: string) {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      console.log(`[correo no enviado: falta RESEND_API_KEY/EMAIL_FROM] ${subject}`);
      return false;
    }
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html }),
    });
    if (!r.ok) console.warn('Resend', r.status, await r.text());
    return r.ok;
  }

  /** Avisa a los destinatarios con correo; nunca bloquea ni hace fallar el cambio de estado. */
  notifyRecipients(tenantId: string, orderIds: string[], status: OrderStatus) {
    if (!MENSAJES[status] || !orderIds.length) return;
    setTimeout(() => this.run(tenantId, orderIds, status).catch((e) => console.warn('Correo', e.message)), 0);
  }

  private async run(tenantId: string, orderIds: string[], status: OrderStatus) {
    const rows = await this.db.system.select({
      recipientName: orders.recipientName, recipientEmail: orders.recipientEmail, trackingCode: orders.trackingCode, comuna: orders.comuna,
      shipper: shippers.name, tenant: tenants.name,
    }).from(orders)
      .leftJoin(shippers, eq(shippers.id, orders.shipperId))
      .innerJoin(tenants, eq(tenants.id, orders.tenantId))
      .where(inArray(orders.id, orderIds));
    for (const o of rows) {
      if (!o.recipientEmail) continue;
      const m = recipientEmail(o, status, o.shipper ?? o.tenant, process.env.WEB_URL ?? 'http://localhost:3000');
      if (m) await this.send(o.recipientEmail, m.subject, m.html);
    }
  }
}
