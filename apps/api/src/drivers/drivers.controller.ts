import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { formatRutSii, isValidRut } from '@um/shared';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Roles, STAFF } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { drivers, memberships, users } from '../db/schema';

const DriverInput = z.object({
  name: z.string().min(2),
  rut: z.string().refine(isValidRut, 'RUT inválido').optional(),
  phone: z.string().optional(),
  vehicle: z.string().optional(),
  plate: z.string().optional(),
  capacity: z.number().int().positive().optional(),
  active: z.boolean().optional(),
  /** Si se indica, se crea el acceso a la app del chofer. */
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
});
const Location = z.object({ lat: z.number(), lng: z.number() });

@Controller('drivers')
export class DriversController {
  constructor(private readonly db: DbService) {}

  @Roles(...STAFF)
  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(drivers).orderBy(drivers.name));
  }

  @Roles(...ADMINS)
  @Post()
  async create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(DriverInput)) input: z.infer<typeof DriverInput>) {
    const { email, password, ...data } = input;
    let userId: string | undefined;
    if (email && password) {
      const e = email.toLowerCase();
      let [user] = await this.db.system.select().from(users).where(eq(users.email, e));
      if (!user) [user] = await this.db.system.insert(users).values({ email: e, name: input.name, passwordHash: await bcrypt.hash(password, 10) }).returning();
      await this.db.system.insert(memberships).values({ userId: user.id, tenantId: u.tenantId, role: 'driver' }).onConflictDoNothing();
      userId = user.id;
    }
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [d] = await tx.insert(drivers).values({ ...data, rut: data.rut && formatRutSii(data.rut), userId, tenantId: u.tenantId }).returning();
      return d;
    });
  }

  @Roles(...ADMINS)
  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(DriverInput.partial())) input: Partial<z.infer<typeof DriverInput>>) {
    const { email: _e, password: _p, ...data } = input;
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [d] = await tx.update(drivers).set(data).where(eq(drivers.id, id)).returning();
      return d;
    });
  }

  /** La app del chofer reporta su posición GPS. */
  @Roles('driver')
  @Post('me/location')
  location(@CurrentUser() u: AuthUser, @Body(new ZodPipe(Location)) p: z.infer<typeof Location>) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      await tx.update(drivers).set({ lastLat: p.lat, lastLng: p.lng, lastSeenAt: new Date() }).where(eq(drivers.id, u.driverId!));
      return { ok: true };
    });
  }
}
