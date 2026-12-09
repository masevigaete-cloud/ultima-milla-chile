import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'tiendix', description: 'Envíos, inventario y facturación para tiendas y transportistas en Chile' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
