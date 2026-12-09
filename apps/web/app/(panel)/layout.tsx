'use client';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api, getSession, Session, setSession } from '@/lib/api';

const NAV = [
  ['/', 'Resumen'], ['/pedidos', 'Pedidos'], ['/rutas', 'Rutas'], ['/choferes', 'Choferes'],
  ['/cobro', 'Cobro'], ['/facturacion', 'Facturación SII'], ['/integraciones', 'Integraciones'], ['/empresa', 'Empresa'],
];
const STORE_NAV = ['/', '/pedidos', '/cobro', '/integraciones'];

export default function PanelLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [session, setS] = useState<Session | null>(null);
  const [me, setMe] = useState<any>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) { window.location.href = '/login'; return; }
    setS(s);
    api('/auth/me').then(setMe).catch(() => undefined);
  }, []);
  if (!session) return null;

  const nav = session.user.role === 'store' ? NAV.filter(([h]) => STORE_NAV.includes(h)) : NAV;
  return (
    <div className="shell">
      <aside className="side">
        <h1>Última Milla</h1>
        {me?.companies?.length > 1 && (
          <select value={session.user.tenantId} onChange={async (e) => {
            setSession(await api('/auth/switch', { body: { tenantId: e.target.value } }));
            window.location.reload();
          }}>
            {me.companies.map((c: any) => <option key={c.tenantId} value={c.tenantId}>{c.name}</option>)}
          </select>
        )}
        {nav.map(([href, label]) => (
          <a key={href} href={href} className={path === href ? 'active' : ''}>{label}</a>
        ))}
        <div style={{ flex: 1 }} />
        <a href="#" onClick={() => { setSession(null); window.location.href = '/login'; }}>Salir</a>
      </aside>
      <main>{children}</main>
    </div>
  );
}
