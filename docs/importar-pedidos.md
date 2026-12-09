# Importar pedidos por CSV

Separador `;` o `,`. Primera fila con encabezados (sin importar mayúsculas ni tildes):

`Referencia; Nombre; Telefono; Correo; Direccion; Comuna; Region; Bultos; Peso; Monto cobrar; Notas; Lat; Lng`

Obligatorios: Nombre, Direccion, Comuna. Si la Referencia ya existe para esa empresa, la fila se omite (no se duplica). Plantilla: `apps/web/public/plantilla-pedidos.csv`.
