'use client';
import { Fragment, useState } from 'react';
import { api } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

const clp = (n: number) => '$' + Math.round(n).toLocaleString('es-CL');

/** Lee una planilla de productos (Excel o CSV) con columnas SKU, Nombre, Precio, Stock y Aviso. */
async function leerProductos(file: File) {
  let filas: string[][];
  if (file.name.toLowerCase().endsWith('.xlsx')) {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    filas = [];
    wb.worksheets[0].eachRow((r) => filas.push((r.values as any[]).slice(1).map((v) => String(v?.result ?? v?.text ?? v ?? '').trim())));
  } else {
    const t = (await file.text()).replace(/^﻿/, '');
    const sep = t.split('\n')[0].includes(';') ? ';' : ',';
    filas = t.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')));
  }
  const h = filas.findIndex((f) => f.some((v) => v.toLowerCase() === 'sku'));
  if (h < 0) throw new Error('La planilla necesita una columna SKU');
  const col = (n: string) => filas[h].findIndex((v) => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').startsWith(n));
  const [s, n, p, st, a] = ['sku', 'nombre', 'precio', 'stock', 'aviso'].map(col);
  const num = (v?: string) => Number(String(v ?? '').replace(/[$.\s]/g, '').replace(',', '.')) || 0;
  return filas.slice(h + 1).filter((f) => f[s]).map((f) => ({
    sku: f[s], name: f[n] || f[s], price: num(f[p]), stock: num(f[st]), lowStockAt: a >= 0 && f[a] ? num(f[a]) : 3,
  }));
}

async function bajarPlantilla() {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Productos', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'SKU *', width: 16 }, { header: 'Nombre *', width: 32 }, { header: 'Precio', width: 12 },
    { header: 'Stock', width: 10 }, { header: 'Aviso stock bajo', width: 18 },
  ];
  ws.getRow(1).eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3538CD' } };
  });
  ws.addRow(['POL-M', 'Polera talla M', 12990, 20, 3]);
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf]));
  a.download = 'plantilla-productos.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
}

export default function Inventario() {
  const [q, setQ] = useState('');
  const { data, reload } = useApi<any[]>(`/inventory/products${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const { data: integ } = useApi<any[]>('/integrations');
  const [msg, setMsg] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);
  const bajos = data?.filter((p) => p.stock <= p.lowStockAt) ?? [];
  const valor = data?.reduce((t, p) => t + Math.max(p.stock, 0) * p.price, 0) ?? 0;

  const ajustar = async (id: string, delta: number, note?: string) => {
    try { await api(`/inventory/products/${id}/adjust`, { body: { delta, note } }); reload(); } catch (e: any) { setMsg(e.message); }
  };

  return (
    <>
      <h2>Inventario</h2>
      <p className="muted">Un solo stock para todos tus canales. Cada pedido que llega (Shopify, WooCommerce, planilla o a mano) descuenta los productos, y si se cancela vuelven al stock.</p>

      <div className="grid" style={{ marginBottom: 18 }}>
        <div className="card kpi"><span>Productos</span><b>{data?.length ?? '…'}</b></div>
        <div className="card kpi"><span>Con stock bajo</span><b style={{ color: bajos.length ? 'var(--err)' : undefined }}>{bajos.length}</b></div>
        <div className="card kpi"><span>Valor del stock</span><b>{clp(valor)}</b></div>
      </div>

      <div className="card">
        <h3>Agregar producto</h3>
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          try { await api('/inventory/products', { body: formToObject(f) }); f.reset(); setMsg('Producto agregado'); reload(); }
          catch (err: any) { setMsg(err.message); }
        }}>
          <label>SKU<input name="sku" required placeholder="POL-M" /></label>
          <label>Nombre<input name="name" required placeholder="Polera talla M" /></label>
          <label>Precio<input name="price" type="number" min={0} /></label>
          <label>Stock<input name="stock" type="number" defaultValue={0} /></label>
          <label>Avisarme bajo<input name="lowStockAt" type="number" min={0} defaultValue={3} /></label>
          <button>Agregar</button>
        </form>
        <p style={{ marginTop: 12 }}>
          ¿Muchos productos? <a href="#" onClick={(e) => { e.preventDefault(); bajarPlantilla(); }}>Descarga la planilla</a>, llénala y súbela:{' '}
          <input type="file" accept=".xlsx,.csv" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const rows = await leerProductos(file);
              const r = await api<any>('/inventory/import', { body: { rows } });
              setMsg(`Listo: ${r.created} nuevos y ${r.updated} actualizados`);
              reload();
            } catch (err: any) { setMsg(err.message); }
            e.target.value = '';
          }} />
        </p>
        {msg && <p>{msg}</p>}
      </div>

      <div className="card">
        <input placeholder="Buscar por SKU o nombre" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320, marginBottom: 12 }} />
        {data && !data.length && <p className="muted">Aún no tienes productos. Agrega el primero arriba o sube tu planilla.</p>}
        {!!data?.length && (
          <table>
            <thead><tr><th>SKU</th><th>Producto</th><th>Precio</th><th>Stock</th><th>Canales</th><th /></tr></thead>
            <tbody>
              {data.map((p) => (
                <Fragment key={p.id}>
                  <tr>
                    <td><code>{p.sku}</code></td>
                    <td>{p.name}</td>
                    <td>{clp(p.price)}</td>
                    <td>
                      <b style={{ color: p.stock <= p.lowStockAt ? 'var(--err)' : undefined }}>{p.stock}</b>
                      {p.stock <= p.lowStockAt && <span className="badge" style={{ marginLeft: 6, background: 'var(--err-soft)', color: 'var(--err)' }}>bajo</span>}
                    </td>
                    <td>{p.channels.length ? p.channels.map((c: any) => (
                      <span key={c.id} className="badge" title={c.lastSyncError ?? 'Sincronizado'} style={{ marginRight: 4, background: c.lastSyncError ? 'var(--err-soft)' : undefined }}>
                        {integ?.find((i) => i.id === c.integrationId)?.provider ?? 'canal'}{c.lastSyncError ? ' ⚠' : ' ✓'}
                      </span>
                    )) : <span className="muted">—</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="secondary" onClick={() => ajustar(p.id, -1, 'Ajuste rápido')}>−1</button>{' '}
                      <button className="secondary" onClick={() => ajustar(p.id, 1, 'Ajuste rápido')}>+1</button>{' '}
                      <button className="secondary" onClick={() => setAbierto(abierto === p.id ? null : p.id)}>Más</button>
                    </td>
                  </tr>
                  {abierto === p.id && (
                    <tr>
                      <td colSpan={6}>
                        <form className="inline" onSubmit={async (e) => {
                          e.preventDefault();
                          const o = formToObject(e.currentTarget) as any;
                          await ajustar(p.id, Number(o.delta), o.note);
                          e.currentTarget.reset();
                        }}>
                          <label>Llegó o salió (+/−)<input name="delta" type="number" required placeholder="+24" /></label>
                          <label>Motivo<input name="note" placeholder="Llegó mercadería" /></label>
                          <button>Ajustar stock</button>
                        </form>
                        {!!integ?.length && (
                          <form className="inline" style={{ marginTop: 8 }} onSubmit={async (e) => {
                            e.preventDefault();
                            try { await api(`/inventory/products/${p.id}/channels`, { body: formToObject(e.currentTarget) }); setMsg('Canal vinculado: el stock se publicará solo'); reload(); }
                            catch (err: any) { setMsg(err.message); }
                          }}>
                            <label>Publicar stock en<select name="integrationId">{integ.map((i) => <option key={i.id} value={i.id}>{i.name ?? i.provider}</option>)}</select></label>
                            <label>ID del producto en ese canal<input name="externalId" required placeholder="Shopify: inventoryItemId:locationId" /></label>
                            <button>Vincular</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
