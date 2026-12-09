'use client';

/** Columnas de la planilla de pedidos: encabezado visible, ancho, si es obligatoria y ayuda. */
export const COLUMNAS = [
  { titulo: 'Referencia', ancho: 14, obligatoria: false, ayuda: 'Tu número de pedido. Evita cargar dos veces el mismo.', ejemplo: 'PED-001' },
  { titulo: 'Nombre', ancho: 24, obligatoria: true, ayuda: 'Nombre de quien recibe.', ejemplo: 'Juan Pérez' },
  { titulo: 'Telefono', ancho: 16, obligatoria: false, ayuda: 'Para que el chofer pueda llamar. Ej: +56912345678', ejemplo: '+56912345678' },
  { titulo: 'Correo', ancho: 24, obligatoria: false, ayuda: 'Para enviarle el seguimiento.', ejemplo: 'juan@correo.cl' },
  { titulo: 'Direccion', ancho: 36, obligatoria: true, ayuda: 'Calle, número y depto/casa. La ubicación en el mapa se calcula sola.', ejemplo: 'Av. Providencia 1234, depto 501' },
  { titulo: 'Comuna', ancho: 18, obligatoria: true, ayuda: 'Comuna de entrega.', ejemplo: 'Providencia' },
  { titulo: 'Region', ancho: 22, obligatoria: false, ayuda: 'Elige de la lista. Si la dejas vacía se asume Metropolitana.', ejemplo: 'Metropolitana' },
  { titulo: 'Bultos', ancho: 9, obligatoria: false, ayuda: 'Cantidad de paquetes. Si la dejas vacía es 1.', ejemplo: 1 },
  { titulo: 'Peso', ancho: 9, obligatoria: false, ayuda: 'Kilos aproximados.', ejemplo: 2.5 },
  { titulo: 'Monto cobrar', ancho: 14, obligatoria: false, ayuda: 'Si el chofer debe cobrar al entregar, en pesos. Si no, 0.', ejemplo: 0 },
  { titulo: 'Productos', ancho: 22, obligatoria: false, ayuda: 'SKU y cantidad, separados por coma. Ej: POL-M x2, GORRO. Descuenta tu inventario.', ejemplo: 'POL-M x2' },
  { titulo: 'Notas', ancho: 30, obligatoria: false, ayuda: 'Indicaciones para el chofer.', ejemplo: 'Dejar en conserjería' },
];

export const REGIONES = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana',
  "O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén', 'Magallanes',
];

const VERDE = 'FF0F6B5C';
const VERDE_CLARO = 'FFE8F1EF';

function bajar(buf: ArrayBuffer, nombre: string) {
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Planilla Excel lista para llenar: encabezados con color, ejemplo, ayudas y lista de regiones. */
export async function descargarPlantillaExcel() {
  const wb = await construirPlantilla();
  bajar(await wb.xlsx.writeBuffer(), 'plantilla-pedidos.xlsx');
}

export async function construirPlantilla() {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Última Milla';
  const ws = wb.addWorksheet('Pedidos', { views: [{ state: 'frozen', ySplit: 2 }] });
  ws.columns = COLUMNAS.map((c) => ({ key: c.titulo, width: c.ancho }));

  // Fila 1: instrucción
  ws.mergeCells(1, 1, 1, COLUMNAS.length);
  const ins = ws.getCell(1, 1);
  ins.value = 'Llena una fila por pedido desde la fila 4. Las columnas verdes oscuras (*) son obligatorias. Puedes borrar la fila de ejemplo.';
  ins.font = { italic: true, color: { argb: 'FF1D2433' } };
  ins.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7D6' } };
  ins.alignment = { vertical: 'middle', wrapText: true };
  ws.getRow(1).height = 30;

  // Fila 2: encabezados
  const head = ws.getRow(2);
  COLUMNAS.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.obligatoria ? `${c.titulo} *` : c.titulo;
    cell.font = { bold: true, color: { argb: c.obligatoria ? 'FFFFFFFF' : 'FF12302B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.obligatoria ? VERDE : 'FFB9DCD4' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.note = c.ayuda;
  });
  head.height = 24;

  // Fila 3: ejemplo
  const ej = ws.getRow(3);
  COLUMNAS.forEach((c, i) => {
    const cell = ej.getCell(i + 1);
    cell.value = c.ejemplo;
    cell.font = { italic: true, color: { argb: 'FF6B7385' } };
  });

  // Filas 4..503: espacio para llenar, con bordes suaves y validaciones
  const borde = { style: 'thin' as const, color: { argb: 'FFE3E6EC' } };
  for (let r = 3; r <= 503; r++) {
    const row = ws.getRow(r);
    COLUMNAS.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.border = { top: borde, left: borde, bottom: borde, right: borde };
      if (r % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE_CLARO } };
    });
    row.getCell(7).dataValidation = {
      type: 'list', allowBlank: true, formulae: [`"${REGIONES.join(',')}"`],
      showErrorMessage: false,
    };
    for (const col of [8, 10]) {
      row.getCell(col).dataValidation = {
        type: 'whole', operator: 'greaterThanOrEqual', allowBlank: true, formulae: [0],
        showErrorMessage: true, errorTitle: 'Número', error: 'Escribe solo números enteros, sin puntos ni $.',
      };
    }
  }
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: COLUMNAS.length } };

  // Hoja de ayuda
  const ayuda = wb.addWorksheet('Ayuda');
  ayuda.columns = [{ width: 18 }, { width: 14 }, { width: 70 }];
  ayuda.addRow(['Columna', 'Obligatoria', 'Qué escribir']).font = { bold: true };
  COLUMNAS.forEach((c) => ayuda.addRow([c.titulo, c.obligatoria ? 'Sí' : 'No', c.ayuda]));

  return wb;
}

/**
 * Convierte la planilla Excel a CSV (;) para importarla. Busca la fila de encabezados
 * (la que contiene "Nombre") y omite la fila de ejemplo si no se borró.
 */
export async function excelACsv(file: { arrayBuffer(): Promise<ArrayBuffer> }): Promise<string> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.getWorksheet('Pedidos') ?? wb.worksheets[0];
  const texto = (v: any): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return String(v.text ?? v.result ?? v.richText?.map((t: any) => t.text).join('') ?? '');
    return String(v);
  };
  const filas: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = (row.values as any[]).slice(1).map(texto);
    filas.push(vals);
  });
  const h = filas.findIndex((f) => f.some((v) => v.replace(' *', '').trim().toLowerCase() === 'nombre'));
  if (h < 0) throw new Error('No encontré la fila de encabezados (Nombre, Direccion, Comuna).');
  const header = filas[h].map((v) => v.replace(' *', '').trim());
  const ejemplo = COLUMNAS.map((c) => String(c.ejemplo));
  const datos = filas.slice(h + 1)
    .filter((f) => f.some((v) => v.trim()))
    .filter((f) => !(f[0] === ejemplo[0] && f[1] === ejemplo[1]));
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [header, ...datos].map((f) => header.map((_, i) => esc((f[i] ?? '').trim())).join(';')).join('\n');
}
