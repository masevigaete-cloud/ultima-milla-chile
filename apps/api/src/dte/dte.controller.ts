import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { isValidRut } from '@um/shared';
import { z } from 'zod';
import { ADMINS, AuthUser, CurrentUser, Roles } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';
import { DteService } from './dte.service';

const CredInput = z.object({
  password: z.string(),
  rutEnvia: z.string().refine(isValidRut),
  fechaResolucion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  numeroResolucion: z.coerce.number().int().nonnegative(),
  environment: z.enum(['certificacion', 'produccion']).default('certificacion'),
});
const IssueInput = z.object({
  tipoDte: z.union([z.literal(33), z.literal(34), z.literal(52), z.literal(56), z.literal(61)]),
  receptor: z.object({
    rut: z.string().refine(isValidRut, 'RUT inválido'), razonSocial: z.string().min(1),
    giro: z.string().optional(), direccion: z.string().optional(), comuna: z.string().optional(),
  }),
  lineas: z.array(z.object({
    nombre: z.string().min(1), cantidad: z.number().positive(), precioUnitario: z.number().nonnegative(),
    exento: z.boolean().optional(), unidad: z.string().optional(),
  })).min(1).max(60),
  referencia: z.object({
    tipoDoc: z.number().int(), folio: z.number().int(), fecha: z.string(), codRef: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(), razon: z.string(),
  }).optional(),
});

@Roles(...ADMINS)
@Controller('dte')
export class DteController {
  constructor(private readonly dte: DteService) {}

  /** Sube el certificado digital (.p12/.pfx) y datos de resolución SII. */
  @Post('credentials')
  @UseInterceptors(FileInterceptor('certificate', { limits: { fileSize: 100 * 1024 } }))
  credentials(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File, @Body(new ZodPipe(CredInput)) body: z.infer<typeof CredInput>) {
    const { password, ...rest } = body;
    return this.dte.saveCredentials(u.tenantId, file.buffer, password, rest);
  }

  /** Sube un archivo CAF (folios) descargado del SII. */
  @Post('cafs')
  @UseInterceptors(FileInterceptor('caf', { limits: { fileSize: 50 * 1024 } }))
  uploadCaf(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.dte.uploadCaf(u.tenantId, file.buffer.toString('latin1'));
  }

  @Get('cafs')
  cafs(@CurrentUser() u: AuthUser) {
    return this.dte.listCafs(u.tenantId);
  }

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.dte.list(u.tenantId);
  }

  @Post()
  issue(@CurrentUser() u: AuthUser, @Body(new ZodPipe(IssueInput)) b: z.infer<typeof IssueInput>) {
    return this.dte.issue(u.tenantId, b.tipoDte, b.receptor, b.lineas, b.referencia);
  }

  @Get(':id/xml')
  @Header('Content-Type', 'application/xml; charset=ISO-8859-1')
  xml(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.dte.getXml(u.tenantId, id);
  }

  @Get(':id/pdf')
  async pdf(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const buf = await this.dte.getPdf(u.tenantId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="dte-${id.slice(0, 8)}.pdf"`);
    res.end(buf);
  }

  @Post(':id/send')
  send(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.dte.send(u.tenantId, id);
  }

  @Post(':id/status')
  status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.dte.refreshStatus(u.tenantId, id);
  }
}
