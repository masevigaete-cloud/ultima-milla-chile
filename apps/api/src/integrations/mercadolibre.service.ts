import { BadRequestException, Injectable } from '@nestjs/common';
import { createHmac } from 'crypto';
import { eq } from 'drizzle-orm';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { DbService } from '../db/db.service';
import { integrations } from '../db/schema';

/**
 * Mercado Libre (Flex) para Chile.
 * 1. La tienda toca "Conectar con Mercado Libre" → autoriza en auth.mercadolibre.cl → vuelve a /callback.
 * 2. ML avisa cada cambio a /notifications ({topic, resource, user_id}). Esas notificaciones no vienen firmadas,
 *    así que nunca usamos el cuerpo: consultamos el recurso en la API de ML con el token del vendedor.
 * 3. Solo los envíos Flex (logistic_type self_service) se convierten en pedidos de última milla.
 * Variables: ML_CLIENT_ID, ML_CLIENT_SECRET, ML_REDIRECT_URI (= {API}/integrations/mercadolibre/callback), WEB_URL.
 */
const API = 'https://api.mercadolibre.com';
export const ML_AUTH = 'https://auth.mercadolibre.cl/authorization';

type Creds = { accessToken: string; refreshToken: string; expiresAt: number };

export function mlConfigured() {
  return !!(process.env.ML_CLIENT_ID && process.env.ML_CLIENT_SECRET && process.env.ML_REDIRECT_URI);
}

/** state firmado: evita que alguien conecte su cuenta ML a la empresa de otro. */
export function signState(tenantId: string, shipperId: string | null | undefined, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ t: tenantId, s: shipperId ?? null, e: now + 15 * 60_000 })).toString('base64url');
  const sig = createHmac('sha256', process.env.SECRETS_KEY ?? '').update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function readState(state: string, now = Date.now()): { t: string; s: string | null } | null {
  const [payload, sig] = String(state).split('.');
  if (!payload || !sig) return null;
  const good = createHmac('sha256', process.env.SECRETS_KEY ?? '').update(payload).digest('base64url');
  if (good !== sig) return null;
  const d = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return d.e > now ? d : null;
}

@Injectable()
export class MercadoLibreService {
  constructor(private readonly db: DbService) {}

  private async tokenRequest(params: Record<string, string>) {
    const r = await fetch(`${API}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ client_id: process.env.ML_CLIENT_ID!, client_secret: process.env.ML_CLIENT_SECRET!, ...params }),
    });
    if (!r.ok) throw new BadRequestException(`Mercado Libre respondió ${r.status}`);
    return r.json() as Promise<{ access_token: string; refresh_token: string; expires_in: number; user_id: number }>;
  }

  /** Token vigente del vendedor; lo renueva si vence en menos de 5 minutos (ML lo da por 6 horas). */
  async token(integrationId: string): Promise<string> {
    const [integ] = await this.db.system.select().from(integrations).where(eq(integrations.id, integrationId));
    const c: Creds = JSON.parse(decryptSecret(integ.credentialsEncrypted!).toString('utf8'));
    if (c.expiresAt - Date.now() > 5 * 60_000) return c.accessToken;
    const t = await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: c.refreshToken });
    const next: Creds = { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 };
    await this.db.system.update(integrations).set({ credentialsEncrypted: encryptSecret(JSON.stringify(next)) }).where(eq(integrations.id, integrationId));
    return next.accessToken;
  }

  async get(integrationId: string, path: string) {
    const r = await fetch(API + path, { headers: { Authorization: `Bearer ${await this.token(integrationId)}` } });
    if (!r.ok) throw new Error(`ML ${path}: ${r.status}`);
    return r.json() as Promise<any>;
  }

  async exchange(code: string) {
    return this.tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: process.env.ML_REDIRECT_URI! });
  }

  /** Publica stock en una publicación (itemId MLC…). */
  async setStock(integrationId: string, itemId: string, qty: number): Promise<string | null> {
    const r = await fetch(`${API}/items/${itemId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${await this.token(integrationId)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ available_quantity: qty }),
    });
    return r.ok ? null : `Mercado Libre ${r.status}`;
  }
}

