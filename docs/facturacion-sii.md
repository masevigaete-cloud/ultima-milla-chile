# Facturador electrónico propio (SII)

Código en `apps/api/src/dte/`.

## Qué hace

| Paso | Archivo |
|---|---|
| Leer CAF (folios autorizados, llave del timbre) | `caf.ts` |
| Totales (neto, exento, IVA 19%) | `totals.ts` |
| Timbre electrónico TED (RSA-SHA1 con llave del CAF) | `ted.ts` |
| Armar y firmar el DTE (XMLDSig, C14N, RSA-SHA1) | `dte-builder.ts`, `signer.ts` |
| Sobre EnvioDTE con carátula firmada | `envio.ts` |
| Token (semilla), envío y consulta de estado | `sii-client.ts` |
| Folios atómicos, guardado cifrado de certificado y CAF | `dte.service.ts` |

Documentos soportados en la emisión: 33 factura, 34 factura exenta, 52 guía de despacho, 56 nota de débito, 61 nota de crédito.

## Probado

Pruebas unitarias con CAF y certificado de prueba: el TED se verifica con la llave pública del CAF y las firmas XMLDSig del DTE y del sobre se validan.

## Falta para producción

1. **Certificación SII** de cada RUT emisor: set de pruebas, simulación, intercambio y muestras impresas en maullin.sii.cl. Hasta pasarla no se puede emitir en producción.
2. **Validar contra los XSD del SII** (`EnvioDTE_v10.xsd`) en el set de pruebas.
3. **Representación impresa (PDF)** con el timbre en PDF417.
4. **Boletas (39/41)**: usan la API REST de boletas del SII; módulo aparte.
5. **Envío al receptor** (intercambio de DTE por correo) y recepción de acuses.
6. **Libros**: el registro de compras y ventas lo arma el SII; revisar si se requiere el libro de guías.
7. **Reintentos** automáticos de envío y consulta de estado (cola de trabajos).
