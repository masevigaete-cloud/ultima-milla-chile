'use client';
import { useEffect, useState } from 'react';
import { api, clp } from '@/lib/api';

/** Compara transportistas para los pedidos elegidos y envía con uno en un clic. */
export function EnviarConTransportista({ orderIds, onDone, onClose }: { orderIds: string[]; onDone: (msg: string) => void; onClose: () => void }) {
  const [quotes, setQuotes] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api<any[]>('/marketplace/quote', { body: { orderIds } }).then(setQuotes).catch((e) => setError(e.message));
  }, [orderIds]);

  async function send(q: any) {
    setBusy(q.carrierTenantId);
    try {
      const r = await api('/marketplace/dispatch', { body: { orderIds, carrierTenantId: q.carrierTenantId } });
      onDone(`${r.sent} envío(s) con ${r.carrier} por ${clp(r.total)} + IVA${r.notCovered.length ? `. ${r.notCovered.length} quedaron pendientes (no cubre esa comuna)` : ''}`);
    } catch (e: any) { setError(e.message); setBusy(''); }
  }

  return (
    <div className="card" style={{ borderColor: 'var(--brand)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Elige transportista para {orderIds.length} envío(s)</h3>
        <button className="secondary" onClick={onClose}>Cerrar</button>
      </div>
      {error && <p className="err">{error}</p>}
      {!quotes && !error && <p>Comparando precios…</p>}
      {quotes?.length === 0 && <p>Aún no hay transportistas que cubran esas comunas.</p>}
      <div className="grid" style={{ marginTop: 12 }}>
        {quotes?.map((q, i) => (
          <div key={q.carrierTenantId} className="card kpi" style={{ marginBottom: 0 }}>
            {i === 0 && <span className="badge">Recomendado</span>}
            <h4 style={{ margin: '6px 0' }}>{q.name}</h4>
            <b>{clp(q.total)}</b>
            <span>+ IVA{q.uncovered.length ? ` · no cubre ${q.uncovered.length}` : ''}{q.connected ? ' · tarifa acordada' : ''}</span>
            <div style={{ marginTop: 10 }}>
              <button disabled={!!busy} onClick={() => send(q)}>{busy === q.carrierTenantId ? 'Enviando…' : 'Enviar con este'}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
