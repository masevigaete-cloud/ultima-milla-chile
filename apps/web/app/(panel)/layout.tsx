'use client';
import { Logo } from '@/lib/Logo';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api, getSession, Session, setSession } from '@/lib/api';

const NAV = [
  ['/', 'Resumen'], ['/pedidos', 'Pedidos'], ['/rutas', 'Rutas'], ['/choferes', 'Choferes'],
  ['/cobro', 'Cobro'], ['/facturacion', 'Facturación SII'], ['/integraciones', 'Integraciones'], ['/empresa', 'Empresa'],
];
/** Usuario de una tienda cliente dentro de un transportista. */
const STORE_USER_NAV = ['/', '/pedidos', '/cobro', '/integraciones'];
/** Cuenta propia de tienda: solo lo necesario para enviar. */
const STORE_TENANT_NAV: [string, string][] = [['/pedidos', 'Envíos'], ['/inventario', 'Inventario'], ['/integraciones', 'Conectar mi tienda'], ['/facturacion', 'Facturación SII'], ['/empresa', 'Mi cuenta']];

export default function PanelLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [session, setS] = useState<Session | null>(null);
  const [me, setMe] = useState<any>(null);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const s = getSession();
    if (!s) { window.location.href = '/login'; return; }
    setS(s);
    api('/auth/me').then(setMe).catch(() => undefined);
    const poll = () => api('/notifications').then((n) => setUnread(n.unread)).catch(() => undefined);
    poll();
    const t = setInterval(poll, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!session) return null;

  const kind = me?.companies?.find((c: any) => c.tenantId === session.user.tenantId)?.kind;
  const nav = kind === 'store' ? STORE_TENANT_NAV : session.user.role === 'store' ? NAV.filter(([h]) => STORE_USER_NAV.includes(h)) : NAV;
  return (
    <div className="shell">
      <aside className="side">
        <a href="/" className="logo"><Logo dark /></a>
        {me?.companies?.length > 1 && (
          <select value={session.user.tenantId} onChange={async (e) => {
            setSession(await api('/auth/switch', { body: { tenantId: e.target.value } }));
            window.location.reload();
          }}>
            {me.companies.map((c: any) => <option key={c.tenantId} value={c.tenantId}>{c.name}</option>)}
          </select>
        )}
        <a href="/avisos" className={path === '/avisos' ? 'active' : ''}>Avisos{unread ? <span className="badge" style={{ marginLeft: 6, background: 'var(--lima)', color: 'var(--ink)' }}>{unread}</span> : null}</a>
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
