# Importar pedidos (Excel o CSV)

Lo más fácil: en Pedidos, "Descargar plantilla Excel", llenarla (una fila por pedido) y subirla con "Importar". También se acepta CSV.

Separador `;` o `,`. Primera fila con encabezados (sin importar mayúsculas ni tildes):

`Referencia; Nombre; Telefono; Correo; Direccion; Comuna; Region; Bultos; Peso; Monto cobrar; Notas`

No hace falta latitud ni longitud: la plataforma ubica cada dirección en el mapa sola. (Si vienen columnas Lat/Lng, se respetan.)

Obligatorios: Nombre, Direccion, Comuna. Si la Referencia ya existe para esa empresa, la fila se omite (no se duplica). Plantilla: `apps/web/public/plantilla-pedidos.csv`.
