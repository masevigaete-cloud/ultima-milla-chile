import { Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DbService } from '../db/db.service';
import { orders } from '../db/schema';
import type { Point } from '../common/geo';

export interface AddressInput { address: string; comuna: string; region?: string | null }

/** Texto de búsqueda: dirección + comuna + región + Chile. */
export function addressQuery(a: AddressInput): string {
  return [a.address, a.comuna, a.region && a.region !== a.comuna ? a.region : null, 'Chile']
    .filter(Boolean).join(', ');
}

/** Lee la respuesta de Google Geocoding. */
export function parseGoogle(body: any): Point | null {
  const loc = body?.status === 'OK' ? body.results?.[0]?.geometry?.location : null;
  return loc ? { lat: loc.lat, lng: loc.lng } : null;
}

/** Lee la respuesta de Nominatim (OpenStreetMap). */
export function parseNominatim(body: any): Point | null {
  const r = Array.isArray(body) ? body[0] : null;
  return r ? { lat: Number(r.lat), lng: Number(r.lon) } : null;
}

/** Chile continental + insular aproximado, para descartar resultados absurdos. */
export function insideChile(p: Point): boolean {
  return p.lat < -17 && p.lat > -56.5 && p.lng < -66 && p.lng > -110;
}

/**
 * Geocodificación automática: la tienda solo escribe dirección y comuna.
 * Con GOOGLE_MAPS_API_KEY usa Google (más preciso, pagado). Sin clave usa Nominatim (gratis,
 * máximo 1 consulta por segundo, sirve para pruebas y volúmenes bajos). GEOCODER=off lo apaga.
 */
@Injectable()
export class GeocodingService {
  private readonly cache = new Map<string, Point | null>();
  private queue: { tenantId: string; orderId: string }[] = [];
  private running = false;

  constructor(private readonly db: DbService) {}

  get provider(): 'google' | 'nominatim' | 'off' {
    if (process.env.GEOCODER === 'off') return 'off';
    return process.env.GOOGLE_MAPS_API_KEY ? 'google' : 'nominatim';
  }

  async geocode(a: AddressInput): Promise<Point | null> {
    const q = addressQuery(a);
    const key = q.toLowerCase();
    if (this.cache.has(key)) return this.cache.get(key)!;
    let p: Point | null = null;
    if (this.provider === 'google') {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?region=cl&language=es&address=${encodeURIComponent(q)}&key=${process.env.GOOGLE_MAPS_API_KEY}`;
      p = parseGoogle(await (await fetch(url)).json());
    } else if (this.provider === 'nominatim') {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=cl&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { 'User-Agent': 'UltimaMillaChile/0.1 (plataforma de despachos)' } });
      p = res.ok ? parseNominatim(await res.json()) : null;
    }
    if (p && !insideChile(p)) p = null;
    this.cache.set(key, p);
    return p;
  }

  /** Encola pedidos sin coordenadas; se procesan en segundo plano sin frenar la carga. */
  enqueue(tenantId: string, orderIds: string[]) {
    if (this.provider === 'off' || !orderIds.length) return;
    this.queue.push(...orderIds.map((orderId) => ({ tenantId, orderId })));
    if (!this.running) void this.drain();
  }

  private async drain() {
    this.running = true;
    const delay = this.provider === 'nominatim' ? 1100 : 50;
    try {
      while (this.queue.length) {
        const batch = this.queue.splice(0, 20);
        const byTenant = new Map<string, string[]>();
        for (const j of batch) byTenant.set(j.tenantId, [...(byTenant.get(j.tenantId) ?? []), j.orderId]);
        for (const [tenantId, ids] of byTenant) {
          const rows = await this.db.forTenant(tenantId, (tx) =>
            tx.select({ id: orders.id, address: orders.address, comuna: orders.comuna, region: orders.region, lat: orders.lat })
              .from(orders).where(inArray(orders.id, ids)));
          for (const r of rows) {
            if (r.lat !== null) continue;
            const p = await this.geocode(r).catch(() => null);
            if (p) await this.db.forTenant(tenantId, (tx) => tx.update(orders).set({ lat: p.lat, lng: p.lng }).where(eq(orders.id, r.id)));
            await new Promise((ok) => setTimeout(ok, delay));
          }
        }
      }
    } catch (e) {
      console.warn('Geocodificación interrumpida', e);
    } finally {
      this.running = false;
    }
  }
}
