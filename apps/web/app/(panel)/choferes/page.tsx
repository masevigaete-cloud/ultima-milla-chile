'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

export default function Choferes() {
  const { data, reload } = useApi<any[]>('/drivers');
  const [msg, setMsg] = useState('');
  return (
    <>
      <h2>Choferes</h2>
      <div className="card">
        <form className="inline" onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          try { await api('/drivers', { body: formToObject(f) }); f.reset(); setMsg('Chofer creado'); reload(); }
          catch (err: any) { setMsg(err.message); }
        }}>
          <label>Nombre<input name="name" required /></label>
          <label>RUT<input name="rut" /></label>
          <label>Teléfono<input name="phone" /></label>
          <label>Vehículo<input name="vehicle" placeholder="Furgón, moto…" /></label>
          <label>Patente<input name="plate" /></label>
          <label>Capacidad (bultos)<input name="capacity" type="number" defaultValue={60} /></label>
          <label>Correo app<input name="email" type="email" /></label>
          <label>Clave app<input name="password" type="password" minLength={8} /></label>
          <button>Agregar</button>
        </form>
        {msg && <p>{msg}</p>}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Nombre</th><th>RUT</th><th>Teléfono</th><th>Vehículo</th><th>Capacidad</th><th>App</th><th>Última posición</th><th /></tr></thead>
          <tbody>
            {data?.map((d) => (
              <tr key={d.id}>
                <td>{d.name}</td><td>{d.rut}</td><td>{d.phone}</td><td>{d.vehicle} {d.plate}</td><td>{d.capacity}</td>
                <td>{d.userId ? 'Sí' : 'No'}</td>
                <td>{d.lastSeenAt ? <a target="_blank" href={`https://maps.google.com/?q=${d.lastLat},${d.lastLng}`}>{new Date(d.lastSeenAt).toLocaleTimeString('es-CL')}</a> : '—'}</td>
                <td><button className="secondary" onClick={async () => { await api(`/drivers/${d.id}`, { method: 'PATCH', body: { active: !d.active } }); reload(); }}>{d.active ? 'Desactivar' : 'Activar'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
