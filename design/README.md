# Tiendix · diseño v1

Propuesta de identidad, landing y estilo visual para revisar con Matias.
Lienzo interactivo con todas las pantallas: https://claude.ai/artifact/JKbAwZjEDb1rgyiYEpPYMT

## Nombre
**Tiendix** (recomendado). **Órbita** quedó como alternativa: en Chile ya existen ORBITA SpA, Orbita Ports & Terminals y apps "Orbit ERP", lo que complica registro de marca y dominio. Pendiente: revisar disponibilidad en INAPI (clase 9, 35, 39) y dominios `tiendix.cl` / `tiendix.com` antes de decidir.

## Logo
- `marca/isotipo.svg`: la **T** es la tienda, el **punto lima** es la entrega.
- `marca/logo-claro.svg` / `marca/logo-oscuro.svg`: isotipo + wordmark `tiendix` en minúsculas (Space Grotesk 700). El texto del SVG usa la fuente; para producción conviene pasarlo a trazos.
- `marca/icono-app.svg`: ícono 1024×1024 para App Store / Google Play.
- `marca/alternativa-orbita-isotipo.svg`: cómo se vería con Órbita.

## Colores (`marca/tokens.css`, `marca/tokens.json`)
| Token | Hex | Uso |
|---|---|---|
| Índigo Tiendix | `#3538CD` | Botón principal, links, selección |
| Lima entrega | `#C6F432` | Acento. Solo sobre tinta o índigo (no pasa contraste como texto sobre blanco) |
| Tinta | `#101828` | Texto, sidebar, fondos oscuros |
| Papel | `#F7F7F4` | Fondo general |
| Entregado | `#0E7A55` / `#E3F5EC` | Estado OK |
| Atención | `#B45309` / `#FEF3E2` | Estado con problema |
| Error | `#B3261E` / `#FDECEA` | Errores |

## Tipografía
- Títulos: **Space Grotesk** 600/700, tracking -2%.
- Interfaz y texto: **Inter** 400/500/600. Montos con números tabulares.
Ambas gratuitas en Google Fonts (licencia OFL).

## Principios de UX
1. Una acción principal por pantalla ("Enviar 12 pedidos").
2. Botones con verbo, nunca "Aceptar".
3. Total con IVA visible antes de confirmar.
4. Español chileno cercano: "Tu pedido va en camino".
5. Todo usable con una mano en el celular del chofer (botones de 56 px, funciona sin señal).

## Landing
`landing/index.html` es estática, sin dependencias, responsive. Se puede publicar tal cual (Vercel, Netlify, GitHub Pages) o pasar a `apps/web` como ruta pública.

## Aplicar al producto (`apps/web`, `apps/mobile`)
En `apps/web/app/globals.css`:
```css
--brand: #3538CD; --bg: #F7F7F4; --ink: #101828; --muted: #5B6472; --line: #E4E5E0; --err: #B3261E;
```
Sidebar: fondo `#101828`, ítem activo fondo `#C6F432` con texto `#101828`. Radios 10–20 px.
