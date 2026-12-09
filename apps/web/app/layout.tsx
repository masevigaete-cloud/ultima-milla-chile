import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'Última Milla Chile', description: 'Gestión de pedidos, choferes, rutas y facturación' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
