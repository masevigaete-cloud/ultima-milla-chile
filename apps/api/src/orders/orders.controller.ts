import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateOrderInput, OrderStatus } from '@um/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { csvToOrders } from './csv';
import { OrdersService } from './orders.service';

const StatusInput = z.object({
  status: OrderStatus,
  note: z.string().max(500).optional(),
  lat: z.number().optional(), lng: z.number().optional(),
  proofPhotoUrl: z.string().url().optional(),
  proofReceiverName: z.string().max(200).optional(),
  proofReceiverRut: z.string().max(20).optional(),
  failureReason: z.string().max(300).optional(),
});

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query('status') status?: OrderStatus, @Query('routeId') routeId?: string) {
    return this.orders.list(u, { status, routeId });
  }

  @Roles('owner', 'admin', 'dispatcher', 'store')
  @Post()
  async create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(CreateOrderInput)) input: CreateOrderInput) {
    const shipperId = u.role === 'store' ? u.shipperId ?? undefined : input.shipperId;
    const [o] = await this.orders.createMany(u.tenantId, [{ ...input, shipperId }], u.userId);
    return o;
  }

  /** Carga masiva por planilla CSV. */
  @Roles('owner', 'admin', 'dispatcher', 'store')
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async import(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File, @Query('shipperId') shipperId?: string) {
    const { valid, errors } = csvToOrders(file.buffer.toString('utf8'));
    const sid = u.role === 'store' ? u.shipperId ?? undefined : shipperId;
    const created = await this.orders.createMany(u.tenantId, valid.map((v) => ({ ...v, shipperId: sid })), u.userId);
    return { created: created.length, skipped: valid.length - created.length, errors };
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(u, id);
  }

  @Patch(':id/status')
  status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(StatusInput)) input: z.infer<typeof StatusInput>) {
    return this.orders.changeStatus(u, id, input);
  }
}

@Controller('tracking')
export class TrackingController {
  constructor(private readonly orders: OrdersService) {}

  @Public()
  @Get(':code')
  track(@Param('code') code: string) {
    return this.orders.track(code);
  }
}
