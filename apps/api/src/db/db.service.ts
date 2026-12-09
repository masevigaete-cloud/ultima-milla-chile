import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema>;

/**
 * Dos conexiones:
 * - app: rol sin BYPASSRLS; toda consulta de negocio pasa por `forTenant`, que fija app.tenant_id.
 * - system: rol con privilegios, SOLO para búsquedas cruzadas acotadas (login, tracking público, enrutar webhooks).
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly appClient = postgres(process.env.DATABASE_URL ?? 'postgres://um:um@localhost:5432/ultima_milla', { max: 10 });
  private readonly systemClient = postgres(process.env.DATABASE_SYSTEM_URL ?? process.env.DATABASE_URL ?? 'postgres://um:um@localhost:5432/ultima_milla', { max: 3 });
  readonly app: Db = drizzle(this.appClient, { schema });
  readonly system: Db = drizzle(this.systemClient, { schema });

  /** Ejecuta `fn` en una transacción con RLS limitada al tenant. */
  forTenant<T>(tenantId: string, fn: (tx: Db) => Promise<T>): Promise<T> {
    return this.app.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return fn(tx as unknown as Db);
    });
  }

  async onModuleDestroy() {
    await Promise.all([this.appClient.end(), this.systemClient.end()]);
  }
}
