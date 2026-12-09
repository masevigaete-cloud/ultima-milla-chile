'use client';
import { useState } from 'react';
import { api, API_URL, getSession } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

export default function Integraciones() {
  const { data, reload } = useApi<any[]>('/integrations');
  const isStore = getSession()?.user.role === 'store';
  const { data: shippers } = useApi<any[]>(isStore ? null : '/company/shippers');
  const [msg, setMsg] = useState('');
  return (
    <>
      <h2>Integraciones</h2>
      <div className="card">
        <p>Conecta la tienda online para que los pedidos lleguen solos. En Shopify o WooCommerce crea un webhook de “pedido creado” apuntando a la URL que aparece abajo, con el mismo secreto.</p>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          try { const r = await api('/integrations', { body: formToObject(f) }); setMsg(`Webhook: ${API_URL}${r.webhookUrl}`); f.reset(); reload(); }
          catch (err: any) { setMsg(err.message); }
        }}>
          <label>Plataforma<select name="provider"><option value="shopify">Shopify</option><option value="woocommerce">WooCommerce</option><option value="mercadolibre">Mercado Libre Flex (próximamente)</option></select></label>
          <label>Cuenta (dominio o URL)<input name="externalAccountId" placeholder="mitienda.myshopify.com" required /></label>
          {!isStore && <label>Tienda<select name="shipperId"><option value="">—</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          <label>Secreto webhook<input name="webhookSecret" required /></label>
          <button>Conectar</button>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Plataforma</th><th>Cuenta</th><th>Activa</th></tr></thead>
          <tbody>{data?.map((i) => <tr key={i.id}><td>{i.provider}</td><td>{i.externalAccountId}</td><td>{i.active ? 'Sí' : 'No'}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
