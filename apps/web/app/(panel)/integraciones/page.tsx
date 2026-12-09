'use client';
import { useEffect, useState } from 'react';
import { api, API_URL, getSession } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

export default function Integraciones() {
  const { data, reload } = useApi<any[]>('/integrations');
  const isStore = getSession()?.user.role === 'store';
  const { data: shippers } = useApi<any[]>(isStore ? null : '/company/shippers');
  const [msg, setMsg] = useState('');
  const [provider, setProvider] = useState('shopify');
  useEffect(() => {
    const ml = new URLSearchParams(window.location.search).get('ml');
    if (ml === 'ok') setMsg('¡Mercado Libre conectado! Tus ventas Flex llegarán solas como envíos.');
    if (ml === 'error') setMsg('No se pudo conectar Mercado Libre. Intenta de nuevo.');
  }, []);
  const conectarML = async () => {
    const r = await api<any>('/integrations/mercadolibre/connect');
    if (r.url) window.location.href = r.url; else setMsg(r.message);
  };
  const AYUDA: Record<string, [string, string, string]> = {
    shopify: ['Dominio de la tienda', 'mitienda.myshopify.com', 'En Shopify: Configuración › Notificaciones › Webhooks › “Creación de pedido”, formato JSON. Copia aquí la clave con que se firman.'],
    woocommerce: ['URL de la tienda', 'https://mitienda.cl', 'En WooCommerce: Ajustes › Avanzado › Webhooks › “Pedido creado”, con un secreto que inventes y pegues aquí.'],
    jumpseller: ['Código de la tienda', 'mitienda', 'En Jumpseller: Configuración › Notificaciones › Webhooks, evento “Pedido pagado”. El secreto es tu “Hooks token” de esa misma pantalla.'],
  };
  const [lbl, ph, ayuda] = AYUDA[provider];
  return (
    <>
      <h2>Integraciones</h2>
      <div className="card">
        <h3>Mercado Libre Flex</h3>
        <p className="muted">Autoriza tu cuenta y cada venta con envío Flex llegará sola, con sus productos descontados del inventario.</p>
        <button onClick={conectarML}>Conectar con Mercado Libre</button>
      </div>
      <div className="card">
        <h3>Tienda online</h3>
        <p className="muted">{ayuda} Luego apunta el webhook a la URL que te mostramos al conectar.</p>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          try { const r = await api('/integrations', { body: formToObject(f) }); setMsg(`Webhook: ${API_URL}${r.webhookUrl}`); f.reset(); reload(); }
          catch (err: any) { setMsg(err.message); }
        }}>
          <label>Plataforma<select name="provider" value={provider} onChange={(e) => setProvider(e.target.value)}><option value="shopify">Shopify</option><option value="woocommerce">WooCommerce</option><option value="jumpseller">Jumpseller</option></select></label>
          <label>{lbl}<input name="externalAccountId" placeholder={ph} required /></label>
          {!isStore && <label>Tienda<select name="shipperId"><option value="">—</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          <label>Secreto webhook<input name="webhookSecret" required /></label>
          <label>Token API (opcional, para publicar stock)<input name="accessToken" placeholder={provider === 'jumpseller' ? 'login:authtoken' : provider === 'woocommerce' ? 'ck_…:cs_…' : 'shpat_…'} /></label>
          <button>Conectar</button>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Plataforma</th><th>Cuenta</th><th>Activa</th></tr></thead>
          <tbody>{data?.map((i) => <tr key={i.id}><td>{({ shopify: 'Shopify', woocommerce: 'WooCommerce', jumpseller: 'Jumpseller', mercadolibre: 'Mercado Libre' } as any)[i.provider] ?? i.provider}</td><td>{i.externalAccountId}</td><td>{i.active ? 'Sí' : 'No'}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
