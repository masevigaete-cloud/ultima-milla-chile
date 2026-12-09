import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { formatRutSii, isValidRut, Role } from '@um/shared';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Roles, STAFF } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { memberships, shippers, tenants, users } from '../db/schema';

const UpdateTenant = z.object({
  name: z.string().min(2).optional(),
  razonSocial: z.string().optional(),
  giro: z.string().optional(),
  acteco: z.number().int().optional(),
  direccion: z.string().optional(),
  comuna: z.string().optional(),
});
const InviteMember = z.object({
  email: z.string().email(), name: z.string().min(2), password: z.string().min(8),
  role: Role, shipperId: z.string().uuid().optional(),
});
const CreateShipper = z.object({
  name: z.string().min(2),
  rut: z.string().refine(isValidRut, 'RUT inválido').optional(),
  razonSocial: z.string().optional(), giro: z.string().optional(), email: z.string().email().optional(),
  pickupAddress: z.string().optional(), pickupComuna: z.string().optional(),
});

@Controller('company')
export class TenantsController {
  constructor(private readonly db: DbService) {}

  @Get()
  async get(@CurrentUser() u: AuthUser) {
    const [t] = await this.db.system.select().from(tenants).where(eq(tenants.id, u.tenantId));
    return t;
  }

  @Roles(...ADMINS)
  @Patch()
  async update(@CurrentUser() u: AuthUser, @Body(new ZodPipe(UpdateTenant)) input: z.infer<typeof UpdateTenant>) {
    const [t] = await this.db.system.update(tenants).set(input).where(eq(tenants.id, u.tenantId)).returning();
    return t;
  }

  @Roles(...ADMINS)
  @Get('members')
  members(@CurrentUser() u: AuthUser) {
    return this.db.system.select({ userId: users.id, name: users.name, email: users.email, role: memberships.role, shipperId: memberships.shipperId })
      .from(memberships).innerJoin(users, eq(users.id, memberships.userId)).where(eq(memberships.tenantId, u.tenantId));
  }

  /** Agrega un administrador, operador, usuario de tienda o chofer a la empresa. */
  @Roles(...ADMINS)
  @Post('members')
  async invite(@CurrentUser() u: AuthUser, @Body(new ZodPipe(InviteMember)) input: z.infer<typeof InviteMember>) {
    const email = input.email.toLowerCase();
    return this.db.system.transaction(async (tx) => {
      let [user] = await tx.select().from(users).where(eq(users.email, email));
      if (!user) {
        [user] = await tx.insert(users).values({ email, name: input.name, passwordHash: await bcrypt.hash(input.password, 10) }).returning();
      }
      await tx.insert(memberships).values({ userId: user.id, tenantId: u.tenantId, role: input.role, shipperId: input.shipperId })
        .onConflictDoUpdate({ target: [memberships.userId, memberships.tenantId], set: { role: input.role, shipperId: input.shipperId } });
      return { userId: user.id, role: input.role };
    });
  }

  @Roles(...STAFF)
  @Get('shippers')
  listShippers(@CurrentUser() u: AuthUser) {
    return this.db.forTenant(u.tenantId, (tx) => tx.select().from(shippers));
  }

  @Roles(...ADMINS)
  @Post('shippers')
  createShipper(@CurrentUser() u: AuthUser, @Body(new ZodPipe(CreateShipper)) input: z.infer<typeof CreateShipper>) {
    return this.db.forTenant(u.tenantId, async (tx) => {
      const [s] = await tx.insert(shippers).values({ ...input, rut: input.rut && formatRutSii(input.rut), tenantId: u.tenantId }).returning();
      return s;
    });
  }
}
