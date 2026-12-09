'use client';
import { useState } from 'react';
import { api, clp, getSession, STATUS_LABEL } from '@/lib/api';
import { formToObject, useApi, useMe } from '@/lib/hooks';
import { EnviarConTransportista } from './EnviarConTransportista';

/** Genera la plantilla en el navegador (con BOM para que Excel lea bien tildes y ñ). */
function descargarPlantilla() {
  const csv =
    'Referencia;Nombre;Telefono;Correo;Direccion;Comuna;Region;Bultos;Peso;Monto cobrar;Notas;Lat;Lng\n' +
    'PED-001;Juan Pérez;+56912345678;juan@correo.cl;Av. Providencia 1234 depto 501;Providencia;Metropolitana;1;2.5;0;Dejar en conserjería;-33.4263;-70.6116\n';
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla-pedidos.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Pedidos() {
  const [status, setStatus] = useState('');
  const { data, reload } = useApi<any[]>(`/orders${status ? `?status=${status}` : ''}`);
  const isStore = getSession()?.user.role === 'store';
  const { data: shippers } = useApi<any[]>(isStore ? null : '/company/shippers');
  // Cuenta de tienda (kind=store) no tiene tiendas clientes: se oculta ese selector.
  const [msg, setMsg] = useState('');
  const { kind } = useMe();
  const isStoreAccount = kind === 'store';
  const [selected, setSelected] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const selectable = (o: any) => isStoreAccount && ['created', 'ready'].includes(o.status) && !o.carrierTenantId;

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
          {!isStore && !isStoreAccount && (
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
          {!isStore && !isStoreAccount && <select name="shipperId"><option value="">Tienda…</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="file" name="file" accept=".csv" required />
          <button>Importar</button>
          <button type="button" className="secondary" onClick={descargarPlantilla}>Descargar plantilla</button>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      {isStoreAccount && choosing && selected.length > 0 && (
        <EnviarConTransportista orderIds={selected} onClose={() => setChoosing(false)}
          onDone={(m) => { setMsg(m); setChoosing(false); setSelected([]); reload(); }} />
      )}
      <div className="card">
        {isStoreAccount && (
          <p>
            <button disabled={!selected.length} onClick={() => setChoosing(true)}>Enviar {selected.length || ''} seleccionado(s)</button>{' '}
            <span style={{ color: 'var(--muted)' }}>Marca tus pedidos y elige quién los lleva.</span>
          </p>
        )}
        <label>Filtrar estado
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <table>
          <thead><tr>{isStoreAccount && <th><input type="checkbox" onChange={(e) => setSelected(e.target.checked ? (data ?? []).filter(selectable).map((o) => o.id) : [])} /></th>}<th>Seguimiento</th><th>Destinatario</th><th>Dirección</th><th>Comuna</th><th>Bultos</th><th>Cobrar</th><th>{isStoreAccount ? 'Precio' : 'Origen'}</th><th>Estado</th></tr></thead>
          <tbody>
            {data?.map((o) => (
              <tr key={o.id}>
                {isStoreAccount && <td>{selectable(o) && <input type="checkbox" checked={selected.includes(o.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, o.id] : selected.filter((x) => x !== o.id))} />}</td>}
                <td><a href={`/seguimiento/${o.trackingCode}`} target="_blank">{o.trackingCode}</a></td>
                <td>{o.recipientName}</td><td>{o.address}</td><td>{o.comuna}</td><td>{o.packages}</td>
                <td>{o.codAmount ? clp(o.codAmount) : ''}</td><td>{isStoreAccount ? (o.quotedPrice ? clp(o.quotedPrice) : '') : o.source}</td>
                <td><span className="badge">{STATUS_LABEL[o.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
