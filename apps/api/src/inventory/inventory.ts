import { BadRequestException, Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import type { OrderItemInput } from '@um/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuthUser, CurrentUser, Roles, STAFF } from '../common/auth';
import { decryptSecret } from '../common/crypto';
import { ZodPipe } from '../common/zod.pipe';
import { Db, DbService } from '../db/db.service';
import { channelListings, integrations, orderItems, products, stockMovements } from '../db/schema';
import { MercadoLibreService } from '../integrations/mercadolibre.service';
import { NotificationsService } from '../notifications/notifications';
import { planStock, publishableStock } from './stock';

/** Envía el stock a la tienda online. Devuelve un error legible o null si salió bien. */
export async function pushStockToChannel(provider: string, account: string, creds: { accessToken?: string }, externalId: string, stock: number): Promise<string | null> {
  const qty = publishableStock(stock);
  if (!creds.accessToken) return 'Falta el token de acceso de la integración';
  if (provider === 'shopify') {
    const [inventoryItemId, locationId] = externalId.split(':');
    if (!locationId) return 'Formato esperado inventoryItemId:locationId';
    const r = await fetch(`https://${account}/admin/api/2024-10/inventory_levels/set.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': creds.accessToken },
      body: JSON.stringify({ location_id: Number(locationId), inventory_item_id: Number(inventoryItemId), available: qty }),
    });
    return r.ok ? null : `Shopify ${r.status}`;
  }
  if (provider === 'woocommerce') {
    // accessToken = "consumerKey:consumerSecret"
    const r = await fetch(`${account}/wp-json/wc/v3/products/${externalId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(creds.accessToken).toString('base64')}` },
      body: JSON.stringify({ manage_stock: true, stock_quantity: qty }),
    });
    return r.ok ? null : `WooCommerce ${r.status}`;
  }
  if (provider === 'jumpseller') {
    // accessToken = "login:authtoken" (Admin › Config › API de Jumpseller)
    const [login, authtoken] = creds.accessToken.split(':');
    const r = await fetch(`https://api.jumpseller.com/v1/products/${externalId}.json?login=${encodeURIComponent(login)}&authtoken=${encodeURIComponent(authtoken ?? '')}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: { stock: qty } }),
    });
    return r.ok ? null : `Jumpseller ${r.status}`;
  }
  return `Sincronización de stock aún no disponible para ${provider}`;
}

@Injectable()
export class InventoryService {
  constructor(private readonly db: DbService, private readonly notify: NotificationsService, private readonly ml: MercadoLibreService) {}

  /** Guarda los productos del pedido y descuenta stock (o lo repone al cancelar). */
  async applyOrder(tx: Db, tenantId: string, orderId: string, items: OrderItemInput[] | undefined, sign: -1 | 1) {
    const lines = sign < 0 ? items ?? [] : await tx.select({ sku: orderItems.sku, qty: orderItems.qty, name: orderItems.name, price: orderItems.price })
      .from(orderItems).where(eq(orderItems.orderId, orderId));
    if (!lines.length) return;
    const skus = [...new Set(lines.map((l) => l.sku.trim().toUpperCase()))];
    const ps = await tx.select().from(products).where(inArray(sql`upper(${products.sku})`, skus));
    if (sign < 0) {
      const bySku = new Map(ps.map((p) => [p.sku.toUpperCase(), p]));
      await tx.insert(orderItems).values(lines.map((l) => ({
        tenantId, orderId, sku: l.sku.trim(), name: l.name ?? bySku.get(l.sku.trim().toUpperCase())?.name, qty: l.qty ?? 1, price: l.price,
        productId: bySku.get(l.sku.trim().toUpperCase())?.id,
      })));
    }
    const plan = planStock(ps, lines.map((l) => ({ sku: l.sku, qty: l.qty ?? 1 })), sign);
    for (const m of plan.moves) {
      await tx.update(products).set({ stock: sql`${products.stock} + ${m.delta}` }).where(eq(products.id, m.productId));
      await tx.insert(stockMovements).values({ tenantId, productId: m.productId, delta: m.delta, reason: sign < 0 ? 'sale' : 'cancel', orderId });
    }
    if (plan.low.length) {
      void this.notify.notifyTenant(tenantId, {
        type: 'inventory.low', title: 'Stock bajo',
        body: plan.low.map((l) => `${l.name}: quedan ${l.stock}`).join(' · '), data: { screen: 'inventario' },
      });
    }
    this.syncLater(tenantId, plan.moves.map((m) => m.productId));
  }

  /** Publica el stock nuevo en los canales conectados, en segundo plano. */
  syncLater(tenantId: string, productIds: string[]) {
    if (!productIds.length) return;
    setTimeout(() => this.sync(tenantId, productIds).catch((e) => console.warn('Sync stock', e)), 0);
  }

  async sync(tenantId: string, productIds: string[]) {
    const rows = await this.db.forTenant(tenantId, (tx) => tx
      .select({ listing: channelListings, stock: products.stock, provider: integrations.provider, account: integrations.externalAccountId, creds: integrations.credentialsEncrypted })
      .from(channelListings)
      .innerJoin(products, eq(products.id, channelListings.productId))
      .innerJoin(integrations, eq(integrations.id, channelListings.integrationId))
      .where(inArray(channelListings.productId, productIds)));
    for (const r of rows) {
      const creds = r.creds ? JSON.parse(decryptSecret(r.creds).toString('utf8')) : {};
      const err = await (r.provider === 'mercadolibre'
        ? this.ml.setStock(r.listing.integrationId, r.listing.externalId, publishableStock(r.stock))
        : pushStockToChannel(r.provider, r.account, creds, r.listing.externalId, r.stock)).catch((e) => String(e));
      await this.db.forTenant(tenantId, (tx) => tx.update(channelListings)
        .set({ lastSyncedStock: err ? r.listing.lastSyncedStock : publishableStock(r.stock), lastSyncError: err })
        .where(eq(channelListings.id, r.listing.id)));
    }
  }
}

const ProductInput = z.object({
  sku: z.string().min(1).max(80), name: z.string().min(1).max(200),
  price: z.number().int().nonnegative().default(0), stock: z.number().int().default(0),
  lowStockAt: z.number().int().nonnegative().default(3), active: z.boolean().optional(),
});
const AdjustInput = z.object({ delta: z.number().int(), note: z.string().max(200).optional() });
const ImportInput = z.object({ rows: z.array(ProductInput).min(1).max(5000) });
const LinkInput = z.object({ integrationId: z.string().uuid(), externalId: z.string().min(1).max(100) });

/** Inventario multicanal de la tienda: un stock central que se descuenta con cada venta de cualquier canal. */
@Roles(...STAFF)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly db: DbService, private readonly inv: InventoryService) {}

  @Get('products')
  list(@CurrentUser() u: AuthUser, @Query('q') q?: string) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const ps = await tx.select().from(products)
        .where(q ? sql`(${products.sku} ilike ${'%' + q + '%'} or ${products.name} ilike ${'%' + q + '%'})` : undefined)
        .orderBy(products.name).limit(1000);
      const ls = ps.length ? await tx.select().from(channelListings).where(inArray(channelListings.productId, ps.map((p) => p.id))) : [];
      return ps.map((p) => ({ ...p, channels: ls.filter((l) => l.productId === p.id) }));
    });
  }

  @Post('products')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ProductInput)) i: z.infer<typeof ProductInput>) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [p] = await tx.insert(products).values({ ...i, sku: i.sku.trim(), tenantId: u.tenantId }).onConflictDoNothing().returning();
      if (!p) throw new BadRequestException(`Ya existe el SKU ${i.sku}`);
      if (i.stock) await tx.insert(stockMovements).values({ tenantId: u.tenantId, productId: p.id, delta: i.stock, reason: 'import', note: 'Stock inicial' });
      return p;
    });
  }

  @Patch('products/:id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(ProductInput.omit({ stock: true }).partial())) i: Partial<z.infer<typeof ProductInput>>) {
    return this.db.forTenant(u.tenantId, async (tx) => (await tx.update(products).set(i).where(eq(products.id, id)).returning())[0]);
  }

  /** Ajuste manual (llegó mercadería, merma, conteo). */
  @Post('products/:id/adjust')
  async adjust(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(AdjustInput)) i: z.infer<typeof AdjustInput>) {
    const p = await this.db.forTenant(u.tenantId, async (tx) => {
      const [p] = await tx.update(products).set({ stock: sql`${products.stock} + ${i.delta}` }).where(eq(products.id, id)).returning();
      if (!p) throw new NotFoundException();
      await tx.insert(stockMovements).values({ tenantId: u.tenantId, productId: id, delta: i.delta, reason: 'adjust', note: i.note });
      return p;
    });
    this.inv.syncLater(u.tenantId, [id]);
    return p;
  }

  /** Carga masiva: crea productos nuevos y deja el stock indicado en los existentes. */
  @Post('import')
  async import(@CurrentUser() u: AuthUser, @Body(new ZodPipe(ImportInput)) i: z.infer<typeof ImportInput>) {
    const touched: string[] = [];
    const r = await this.db.forTenant(u.tenantId, async (tx) => {
      let created = 0;
      let updated = 0;
      for (const row of i.rows) {
        const sku = row.sku.trim();
        const [ex] = await tx.select().from(products).where(eq(products.sku, sku));
        if (!ex) {
          const [p] = await tx.insert(products).values({ ...row, sku, tenantId: u.tenantId }).returning();
          if (row.stock) await tx.insert(stockMovements).values({ tenantId: u.tenantId, productId: p.id, delta: row.stock, reason: 'import' });
          created++;
        } else {
          await tx.update(products).set({ name: row.name, price: row.price, stock: row.stock, lowStockAt: row.lowStockAt }).where(eq(products.id, ex.id));
          if (row.stock !== ex.stock) {
            await tx.insert(stockMovements).values({ tenantId: u.tenantId, productId: ex.id, delta: row.stock - ex.stock, reason: 'import', note: 'Carga masiva' });
            touched.push(ex.id);
          }
          updated++;
        }
      }
      return { created, updated };
    });
    this.inv.syncLater(u.tenantId, touched);
    return r;
  }

  @Get('products/:id/movements')
  movements(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(stockMovements)
      .where(eq(stockMovements.productId, id)).orderBy(desc(stockMovements.createdAt)).limit(200));
  }

  /** Vincula el producto con su publicación en un canal para mantener el stock igual en todos lados. */
  @Post('products/:id/channels')
  link(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(LinkInput)) i: z.infer<typeof LinkInput>) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [integ] = await tx.select().from(integrations).where(and(eq(integrations.id, i.integrationId)));
      if (!integ) throw new NotFoundException('Integración no encontrada');
      const [l] = await tx.insert(channelListings).values({ tenantId: u.tenantId, productId: id, integrationId: i.integrationId, externalId: i.externalId })
        .onConflictDoUpdate({ target: [channelListings.productId, channelListings.integrationId], set: { externalId: i.externalId } }).returning();
      this.inv.syncLater(u.tenantId, [id]);
      return l;
    });
  }

  @Post('sync')
  async syncAll(@CurrentUser() u: AuthUser) {
    const ids = await this.db.forTenant(u.tenantId, async (tx) => (await tx.select({ id: channelListings.productId }).from(channelListings)).map((r) => r.id));
    await this.inv.sync(u.tenantId, [...new Set(ids)]);
    return { synced: ids.length };
  }
}
