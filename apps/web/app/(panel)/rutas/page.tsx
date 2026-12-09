'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';

export default function Rutas() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const { data: routes, reload } = useApi<any[]>(`/routes?date=${date}`);
  const { data: drivers } = useApi<any[]>('/drivers');
  const [selected, setSelected] = useState<string[]>([]);
  const [depot, setDepot] = useState({ lat: -33.4489, lng: -70.6693 });
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const name = (id: string) => drivers?.find((d) => d.id === id)?.name ?? id;

  async function plan(dryRun: boolean) {
    setMsg('');
    try {
      const r = await api('/routes/plan', { body: { date, depot, driverIds: selected, dryRun } });
      setResult(r);
      if (!dryRun) reload();
    } catch (e: any) { setMsg(e.message); }
  }

  return (
    <>
      <h2>Rutas</h2>
      <div className="card">
        <h3>Planificar y asignar</h3>
        <p>Toma los pedidos pendientes con coordenadas, los reparte entre los choferes elegidos según capacidad y ordena cada ruta.</p>
        <div className="inline" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label>Fecha<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Bodega lat<input type="number" step="any" value={depot.lat} onChange={(e) => setDepot({ ...depot, lat: +e.target.value })} /></label>
          <label>Bodega lng<input type="number" step="any" value={depot.lng} onChange={(e) => setDepot({ ...depot, lng: +e.target.value })} /></label>
        </div>
        <p>
          {drivers?.filter((d) => d.active).map((d) => (
            <label key={d.id} style={{ flexDirection: 'row', display: 'inline-flex', marginRight: 12 }}>
              <input type="checkbox" checked={selected.includes(d.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, d.id] : selected.filter((x) => x !== d.id))} />
              {d.name} ({d.capacity})
            </label>
          ))}
        </p>
        <button className="secondary" onClick={() => plan(true)} disabled={!selected.length}>Simular</button>{' '}
        <button onClick={() => plan(false)} disabled={!selected.length}>Crear rutas y asignar</button>
        {msg && <p className="err">{msg}</p>}
        {result && (
          <p>{(result.routes ?? []).map((r: any) => `${name(r.vehicleId ?? r.driverId)}: ${(r.stops ?? r.stopOrder).length} paradas, ${r.distanceKm} km`).join(' · ')}
            {result.unassigned?.length ? ` · ${result.unassigned.length} sin asignar (falta capacidad)` : ''}</p>
        )}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Chofer</th><th>Paradas</th><th>Km aprox.</th><th>Estado</th></tr></thead>
          <tbody>{routes?.map((r) => <tr key={r.id}><td>{name(r.driverId)}</td><td>{r.stopOrder.length}</td><td>{r.distanceKm}</td><td>{r.status}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
