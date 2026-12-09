import { BadRequestException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { OrdersService } from './orders.service';

/**
 * Foto de entrega (prueba de entrega). Se guarda en disco (UPLOAD_DIR, por defecto ./uploads)
 * con un nombre aleatorio imposible de adivinar; en producción conviene montar un volumen o
 * reemplazar por un bucket (S3/R2) manteniendo esta misma interfaz.
 */
const DIR = () => process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
const NAME = /^[0-9a-f-]{36}\.jpg$/;

export function isJpeg(b: Buffer) {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

@Controller()
export class PhotosController {
  constructor(private readonly orders: OrdersService) {}

  @Post('orders/:id/photo')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 6 * 1024 * 1024 } }))
  async upload(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    await this.orders.get(u, id); // valida que el chofer/tienda puede ver el pedido
    if (!file || !isJpeg(file.buffer)) throw new BadRequestException('Envía una foto JPG');
    const name = `${randomUUID()}.jpg`;
    await mkdir(DIR(), { recursive: true });
    await writeFile(join(DIR(), name), file.buffer);
    const base = process.env.PUBLIC_API_URL ?? `${req.protocol}://${req.get('host')}`;
    return { url: `${base}/files/pod/${name}` };
  }

  @Public()
  @Get('files/pod/:name')
  async file(@Param('name') name: string, @Res() res: Response) {
    if (!NAME.test(name)) throw new NotFoundException();
    const buf = await readFile(join(DIR(), name)).catch(() => null);
    if (!buf) throw new NotFoundException();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.end(buf);
  }
}
