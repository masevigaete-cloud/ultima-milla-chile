'use client';
import { useState } from 'react';
import { api, API_URL, clp, getSession } from '@/lib/api';
import { useApi } from '@/lib/hooks';

const TIPOS: Record<number, string> = { 33: 'Factura', 34: 'Factura exenta', 39: 'Boleta', 52: 'Guía de despacho', 56: 'Nota de débito', 61: 'Nota de crédito' };

export default function Facturacion() {
  const { data: docs, reload } = useApi<any[]>('/dte');
  const { data: cafs, reload: reloadCafs } = useApi<any[]>('/dte/cafs');
  const [msg, setMsg] = useState('');

  const upload = (path: string, after: () => void) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try { await api(path, { form: new FormData(e.currentTarget) }); setMsg('Guardado'); after(); }
    catch (err: any) { setMsg(err.message); }
  };

  async function downloadXml(id: string, name: string, kind = 'xml') {
    const res = await fetch(`${API_URL}/dte/${id}/${kind}`, { headers: { Authorization: `Bearer ${getSession()?.token}` } });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = name;
    a.click();
  }

  return (
    <>
      <h2>Facturación electrónica SII</h2>
      <div className="card">
        <h3>1. Certificado digital y resolución</h3>
        <form className="inline" onSubmit={upload('/dte/credentials', () => undefined)}>
          <label>Certificado (.pfx/.p12)<input type="file" name="certificate" accept=".pfx,.p12" required /></label>
          <label>Clave del certificado<input type="password" name="password" required /></label>
          <label>RUT del titular<input name="rutEnvia" required /></label>
          <label>Fecha resolución<input type="date" name="fechaResolucion" required /></label>
          <label>N° resolución<input type="number" name="numeroResolucion" defaultValue={0} required /></label>
          <label>Ambiente<select name="environment"><option value="certificacion">Certificación</option><option value="produccion">Producción</option></select></label>
          <button>Guardar</button>
        </form>
      </div>
      <div className="card">
        <h3>2. Folios (CAF)</h3>
        <form className="inline" onSubmit={upload('/dte/cafs', reloadCafs)}>
          <input type="file" name="caf" accept=".xml" required />
          <button>Subir CAF</button>
        </form>
        <table>
          <thead><tr><th>Tipo</th><th>Rango</th><th>Siguiente</th><th>Disponibles</th></tr></thead>
          <tbody>{cafs?.map((c) => <tr key={c.id}><td>{TIPOS[c.dteType]}</td><td>{c.folioFrom}–{c.folioTo}</td><td>{c.nextFolio}</td><td>{Math.max(0, c.folioTo - c.nextFolio + 1)}</td></tr>)}</tbody>
        </table>
      </div>
      {msg && <p>{msg}</p>}
      <div className="card">
        <h3>Documentos emitidos</h3>
        <table>
          <thead><tr><th>Tipo</th><th>Folio</th><th>Receptor</th><th>Fecha</th><th>Total</th><th>SII</th><th /></tr></thead>
          <tbody>
            {docs?.map((d) => (
              <tr key={d.id}>
                <td>{TIPOS[d.dteType]}</td><td>{d.folio}</td><td>{d.receiverName} ({d.receiverRut})</td><td>{d.issuedAt}</td><td>{clp(d.total)}</td>
                <td><span className="badge">{d.siiStatus}</span></td>
                <td>
                  <button className="secondary" onClick={() => downloadXml(d.id, `DTE_${d.dteType}_${d.folio}.pdf`, 'pdf')}>PDF</button>{' '}
                  <button className="secondary" onClick={() => downloadXml(d.id, `DTE_${d.dteType}_${d.folio}.xml`)}>XML</button>{' '}
                  {d.siiStatus === 'pending' && <button onClick={async () => { try { await api(`/dte/${d.id}/send`, { body: {} }); reload(); } catch (e: any) { setMsg(e.message); } }}>Enviar al SII</button>}
                  {d.siiStatus === 'sent' && <button className="secondary" onClick={async () => { try { await api(`/dte/${d.id}/status`, { body: {} }); reload(); } catch (e: any) { setMsg(e.message); } }}>Consultar estado</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
