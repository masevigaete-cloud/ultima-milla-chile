'use client';
import { useState } from 'react';
import { api, clp, getSession } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

export default function Cobro() {
  const isStore = getSession()?.user.role === 'store';
  const { data: statements, reload } = useApi<any[]>('/billing/statements');
  const { data: rates, reload: reloadRates } = useApi<any[]>(isStore ? null : '/billing/rates');
  const { data: shippers } = useApi<any[]>(isStore ? null : '/company/shippers');
  const [preview, setPreview] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const shipperName = (id: string) => shippers?.find((s) => s.id === id)?.name ?? '';

  return (
    <>
      <h2>Cobro</h2>
      {!isStore && (
        <>
          <div className="card">
            <h3>Tarifas</h3>
            <form className="inline" onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const o = formToObject(f);
              try { await api('/billing/rates', { body: { ...o, shipperId: o.shipperId ?? null, comuna: o.comuna ?? null } }); f.reset(); reloadRates(); }
              catch (err: any) { setMsg(err.message); }
            }}>
              <label>Tienda (opcional)<select name="shipperId"><option value="">Todas</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label>Comuna (opcional)<input name="comuna" /></label>
              <label>Precio por pedido (neto)<input name="pricePerOrder" type="number" required /></label>
              <label>Por bulto adicional<input name="pricePerExtraPackage" type="number" defaultValue={0} /></label>
              <button>Agregar tarifa</button>
            </form>
            <table>
              <thead><tr><th>Tienda</th><th>Comuna</th><th>Por pedido</th><th>Bulto extra</th></tr></thead>
              <tbody>{rates?.map((r) => <tr key={r.id}><td>{r.shipperId ? shipperName(r.shipperId) : 'Todas'}</td><td>{r.comuna ?? 'Todas'}</td><td>{clp(r.pricePerOrder)}</td><td>{clp(r.pricePerExtraPackage)}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="card">
            <h3>Generar estado de cuenta</h3>
            <form className="inline" onSubmit={async (e) => {
              e.preventDefault();
              const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
              const body = formToObject(e.currentTarget);
              try {
                if (submitter.value === 'preview') setPreview(await api('/billing/statements?preview=true', { body }));
                else { await api('/billing/statements', { body }); setPreview(null); reload(); }
              } catch (err: any) { setMsg(err.message); }
            }}>
              <label>Tienda<select name="shipperId" required>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label>Desde<input name="from" type="date" required /></label>
              <label>Hasta (sin incluir)<input name="to" type="date" required /></label>
              <button className="secondary" value="preview">Previsualizar</button>
              <button value="create">Generar</button>
            </form>
            {preview && <p>{preview.ordersCount} entregas · Neto {clp(preview.neto)} · IVA {clp(preview.iva)} · Total {clp(preview.total)} · Recaudado contra entrega {clp(preview.codCollected)}{preview.missingRate.length ? ` · ${preview.missingRate.length} sin tarifa` : ''}</p>}
          </div>
        </>
      )}
      {msg && <p className="err">{msg}</p>}
      <div className="card">
        <h3>Estados de cuenta</h3>
        <table>
          <thead><tr><th>Tienda</th><th>Periodo</th><th>Entregas</th><th>Total</th><th>Recaudado</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {statements?.map((s) => (
              <tr key={s.id}>
                <td>{shipperName(s.shipperId)}</td><td>{s.periodStart} a {s.periodEnd}</td><td>{s.ordersCount}</td>
                <td>{clp(s.total)}</td><td>{clp(s.codCollected)}</td><td><span className="badge">{s.status}</span></td>
                <td>
                  {!isStore && s.status === 'draft' && <button onClick={async () => { try { await api(`/billing/statements/${s.id}/invoice`, { body: {} }); reload(); } catch (e: any) { setMsg(e.message); } }}>Facturar</button>}
                  {!isStore && s.status === 'invoiced' && <button className="secondary" onClick={async () => { await api(`/billing/statements/${s.id}/paid`, { body: {} }); reload(); }}>Marcar pagado</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
