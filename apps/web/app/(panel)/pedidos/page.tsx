'use client';
import { useState } from 'react';
import { trackingUrl, whatsappLink } from '@um/shared';
import { api, clp, getSession, STATUS_LABEL } from '@/lib/api';
import { formToObject, useApi, useMe } from '@/lib/hooks';
import { descargarPlantillaExcel, excelACsv } from '@/lib/plantilla';
import { PrimerosPasosTienda } from '../PrimerosPasos';
import { EnviarConTransportista } from './EnviarConTransportista';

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
      <h2>{isStoreAccount ? 'Mis envíos' : 'Pedidos'}</h2>
      {isStoreAccount && <PrimerosPasosTienda pedidos={data} />}
      <div className="card" id="nuevo">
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
          <button>Crear</button>
        </form>
        <h3>Carga masiva (Excel o CSV)</h3>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const sid = fd.get('shipperId');
          const f = fd.get('file') as File;
          // Excel: se convierte a CSV en el navegador antes de subir
          if (f && /\.xlsx$/i.test(f.name)) {
            try { fd.set('file', new File([await excelACsv(f)], 'pedidos.csv', { type: 'text/csv' })); }
            catch (err: any) { setMsg(err.message); return; }
          }
          try {
            const r = await api(`/orders/import${sid ? `?shipperId=${sid}` : ''}`, { form: fd });
            setMsg(`${r.created} creados, ${r.skipped} repetidos, ${r.errors.length} con error${r.errors.length ? ': ' + r.errors.map((x: any) => `fila ${x.row}`).join(', ') : ''}`);
            reload();
          } catch (err: any) { setMsg(err.message); }
        }}>
          {!isStore && !isStoreAccount && <select name="shipperId"><option value="">Tienda…</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <input type="file" name="file" accept=".xlsx,.csv" required />
          <button>Importar</button>
          <button type="button" className="secondary" onClick={() => descargarPlantillaExcel().catch((e) => setMsg(e.message))}>Descargar plantilla Excel</button>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      {isStoreAccount && choosing && selected.length > 0 && (
        <EnviarConTransportista orderIds={selected} onClose={() => setChoosing(false)}
          onDone={(m) => { setMsg(m); setChoosing(false); setSelected([]); reload(); }} />
      )}
      <div className="card" id="lista">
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
                <td><span className="badge">{STATUS_LABEL[o.status]}</span>
                  {(() => {
                    const wa = whatsappLink(o.recipientPhone, `Hola ${o.recipientName.split(' ')[0]}, puedes seguir tu pedido aquí: ${trackingUrl(window.location.origin, o.trackingCode)}`);
                    return wa ? <> <a href={wa} target="_blank" rel="noreferrer" title="Enviar seguimiento por WhatsApp">WhatsApp</a></> : null;
                  })()}
                  {o.proofPhotoUrl && <> <a href={o.proofPhotoUrl} target="_blank" rel="noreferrer" title={o.proofReceiverName ? `Recibió ${o.proofReceiverName}` : 'Foto de entrega'}>Foto</a></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
