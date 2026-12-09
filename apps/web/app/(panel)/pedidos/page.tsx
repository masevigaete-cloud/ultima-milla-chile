'use client';
import { useState } from 'react';
import { api, clp, getSession, STATUS_LABEL } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

export default function Pedidos() {
  const [status, setStatus] = useState('');
  const { data, reload } = useApi<any[]>(`/orders${status ? `?status=${status}` : ''}`);
  const isStore = getSession()?.user.role === 'store';
  const { data: shippers } = useApi<any[]>(isStore ? null : '/company/shippers');
  const [msg, setMsg] = useState('');

  return (
    <>
      <h2>Pedidos</h2>
      <div className="card">
        <h3>Nuevo pedido</h3>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          try { await api('/orders', { body: formToObject(f) }); f.reset(); setMsg('Pedido creado'); reload(); }
          catch (err: any) { setMsg(err.message); }
        }}>
          {!isStore && (
            <label>Tienda<select name="shipperId"><option value="">—</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          )}
          <label>Destinatario<input name="recipientName" required /></label>
          <label>Teléfono<input name="recipientPhone" /></label>
          <label>Dirección<input name="address" required /></label>
          <label>Comuna<input name="comuna" required /></label>
          <label>Bultos<input name="packages" type="number" min={1} defaultValue={1} /></label>
          <label>Monto a cobrar<input name="codAmount" type="number" min={0} defaultValue={0} /></label>
          <label>Lat<input name="lat" type="number" step="any" /></label>
          <label>Lng<input name="lng" type="number" step="any" /></label>
          <button>Crear</button>
        </form>
        <h3>Carga masiva (CSV)</h3>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const sid = fd.get('shipperId');
          try {
            const r = await api(`/orders/import${sid ? `?shipperId=${sid}` : ''}`, { form: fd });
            setMsg(`${r.created} creados, ${r.skipped} repetidos, ${r.errors.length} con error${r.errors.length ? ': ' + r.errors.map((x: any) => `fila ${x.row}`).join(', ') : ''}`);
            reload();
          } catch (err: any) { setMsg(err.message); }
        }}>
          {!isStore && <select name="shipperId"><option value="">Tienda…</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="file" name="file" accept=".csv" required />
          <button>Importar</button>
          <a href="/plantilla-pedidos.csv">Descargar plantilla</a>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <label>Filtrar estado
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <table>
          <thead><tr><th>Seguimiento</th><th>Destinatario</th><th>Dirección</th><th>Comuna</th><th>Bultos</th><th>Cobrar</th><th>Origen</th><th>Estado</th></tr></thead>
          <tbody>
            {data?.map((o) => (
              <tr key={o.id}>
                <td><a href={`/seguimiento/${o.trackingCode}`} target="_blank">{o.trackingCode}</a></td>
                <td>{o.recipientName}</td><td>{o.address}</td><td>{o.comuna}</td><td>{o.packages}</td>
                <td>{o.codAmount ? clp(o.codAmount) : ''}</td><td>{o.source}</td>
                <td><span className="badge">{STATUS_LABEL[o.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
