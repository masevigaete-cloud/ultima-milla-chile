import { Body, ConflictException, Controller, Get, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isValidRut, formatRutSii, TenantKind } from '@um/shared';
import * as bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DbService } from '../db/db.service';
import { drivers, memberships, tenants, users } from '../db/schema';

const RegisterInput = z.object({
  companyName: z.string().min(2),
  companyRut: z.string().refine(isValidRut, 'RUT inválido'),
  kind: TenantKind,
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
});
const LoginInput = z.object({ email: z.string().email(), password: z.string(), tenantId: z.string().uuid().optional() });
const SwitchInput = z.object({ tenantId: z.string().uuid() });

@Controller('auth')
export class AuthController {
  constructor(private readonly db: DbService, private readonly jwt: JwtService) {}

  /** Alta de una empresa nueva (courier o tienda) con su usuario dueño. */
  @Public()
  @Post('register')
  async register(@Body(new ZodPipe(RegisterInput)) input: z.infer<typeof RegisterInput>) {
    const rut = formatRutSii(input.companyRut);
    const email = input.email.toLowerCase();
    const [dupRut] = await this.db.system.select({ id: tenants.id }).from(tenants).where(eq(tenants.rut, rut));
    if (dupRut) throw new ConflictException('Ya existe una empresa con ese RUT. Si es tuya, ingresa con tu correo y clave.');
    const [existing] = await this.db.system.select().from(users).where(eq(users.email, email));
    // Un correo ya registrado puede crear otra empresa (multiempresa), pero solo con su misma clave.
    if (existing && !(await bcrypt.compare(input.password, existing.passwordHash))) {
      throw new ConflictException('Ese correo ya tiene cuenta. Usa la misma clave para agregar otra empresa, o usa otro correo.');
    }
    return this.db.system.transaction(async (tx) => {
      const [tenant] = await tx.insert(tenants).values({ name: input.companyName, rut, kind: input.kind }).returning();
      let user = existing;
      if (!user) {
        [user] = await tx.insert(users).values({
          email, name: input.name, passwordHash: await bcrypt.hash(input.password, 10),
        }).returning();
      }
      await tx.insert(memberships).values({ userId: user.id, tenantId: tenant.id, role: 'owner' });
      return this.issue({ userId: user.id, tenantId: tenant.id, role: 'owner' });
    });
  }

  /** Login. Si el usuario pertenece a varias empresas y no indica tenantId, devuelve la lista para elegir. */
  @Public()
  @Post('login')
  async login(@Body(new ZodPipe(LoginInput)) input: z.infer<typeof LoginInput>) {
    const [user] = await this.db.system.select().from(users).where(eq(users.email, input.email.toLowerCase()));
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw new UnauthorizedException();
    const list = await this.companies(user.id);
    if (!list.length) throw new UnauthorizedException('Usuario sin empresas');
    const chosen = input.tenantId ? list.find((m) => m.tenantId === input.tenantId) : list.length === 1 ? list[0] : undefined;
    if (!chosen) return { chooseCompany: list };
    return this.tokenFor(user.id, chosen.tenantId);
  }

  /** Cambiar de empresa sin volver a ingresar clave (multiadministrador). */
  @Post('switch')
  async switch(@CurrentUser() u: AuthUser, @Body(new ZodPipe(SwitchInput)) input: z.infer<typeof SwitchInput>) {
    return this.tokenFor(u.userId, input.tenantId);
  }

  @Get('me')
  async me(@CurrentUser() u: AuthUser) {
    const [user] = await this.db.system.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, u.userId));
    return { ...user, current: u, companies: await this.companies(u.userId) };
  }

  private companies(userId: string) {
    return this.db.system
      .select({ tenantId: tenants.id, name: tenants.name, kind: tenants.kind, role: memberships.role })
      .from(memberships).innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(and(eq(memberships.userId, userId), eq(tenants.active, true)));
  }

  private async tokenFor(userId: string, tenantId: string) {
    const [m] = await this.db.system.select().from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.tenantId, tenantId)));
    if (!m) throw new UnauthorizedException();
    let driverId: string | null = null;
    if (m.role === 'driver') {
      const [d] = await this.db.system.select({ id: drivers.id }).from(drivers)
        .where(and(eq(drivers.userId, userId), eq(drivers.tenantId, tenantId)));
      driverId = d?.id ?? null;
    }
    return this.issue({ userId, tenantId, role: m.role, shipperId: m.shipperId, driverId });
  }

  private issue(payload: AuthUser) {
    return { token: this.jwt.sign(payload), user: payload };
  }
}
