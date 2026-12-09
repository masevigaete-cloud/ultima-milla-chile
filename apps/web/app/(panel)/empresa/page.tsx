'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { formToObject, useApi } from '@/lib/hooks';

const ROLES: Record<string, string> = { owner: 'Dueño', admin: 'Administrador', dispatcher: 'Operador', store: 'Usuario tienda', driver: 'Chofer' };

export default function Empresa() {
  const { data: company, reload } = useApi<any>('/company');
  const { data: members, reload: reloadMembers } = useApi<any[]>('/company/members');
  const { data: shippers, reload: reloadShippers } = useApi<any[]>('/company/shippers');
  const [msg, setMsg] = useState('');
  const run = (fn: (f: HTMLFormElement) => Promise<unknown>) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    try { await fn(f); setMsg('Guardado'); } catch (err: any) { setMsg(err.message); }
  };

  if (!company) return null;
  return (
    <>
      <h2>Empresa</h2>
      {msg && <p>{msg}</p>}
      <div className="card">
        <h3>Datos tributarios (para facturar)</h3>
        <form className="inline" key={company.id} onSubmit={run(async (f) => { const o = formToObject(f); await api('/company', { method: 'PATCH', body: o }); reload(); })}>
          <label>Nombre<input name="name" defaultValue={company.name} /></label>
          <label>RUT<input value={company.rut} disabled /></label>
          <label>Razón social<input name="razonSocial" defaultValue={company.razonSocial ?? ''} /></label>
          <label>Giro<input name="giro" defaultValue={company.giro ?? ''} /></label>
          <label>Código actividad<input name="acteco" type="number" defaultValue={company.acteco ?? ''} /></label>
          <label>Dirección<input name="direccion" defaultValue={company.direccion ?? ''} /></label>
          <label>Comuna<input name="comuna" defaultValue={company.comuna ?? ''} /></label>
          <button>Guardar</button>
        </form>
      </div>
      <div className="card">
        <h3>Usuarios y administradores</h3>
        <form className="inline" onSubmit={run(async (f) => { await api('/company/members', { body: formToObject(f) }); f.reset(); reloadMembers(); })}>
          <label>Nombre<input name="name" required /></label>
          <label>Correo<input name="email" type="email" required /></label>
          <label>Clave inicial<input name="password" type="password" minLength={8} required /></label>
          <label>Rol<select name="role">{Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Tienda (si es usuario tienda)<select name="shipperId"><option value="">—</option>{shippers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <button>Agregar</button>
        </form>
        <table>
          <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th></tr></thead>
          <tbody>{members?.map((m) => <tr key={m.userId}><td>{m.name}</td><td>{m.email}</td><td>{ROLES[m.role]}</td></tr>)}</tbody>
        </table>
      </div>
      {company.kind === 'courier' && (
        <div className="card">
          <h3>Marketplace</h3>
          <p>Si te publicas, cualquier tienda puede cotizar y enviarte pedidos. Ven tus tarifas generales (las que no tienen tienda asignada en Cobro).</p>
          <form className="inline" key={`l-${company.listed}`} onSubmit={run(async (f) => {
            const o = formToObject(f);
            await api('/marketplace/listing', { method: 'PATCH', body: { ...o, listed: (f.elements.namedItem('listed') as HTMLInputElement).checked } });
            reload();
          })}>
            <label style={{ flexDirection: 'row', alignItems: 'center' }}><input type="checkbox" name="listed" defaultChecked={company.listed} /> Publicarme</label>
            <label>Descripción<input name="description" defaultValue={company.description ?? ''} placeholder="Mismo día en Santiago" /></label>
            <label>Correo contacto<input name="contactEmail" type="email" defaultValue={company.contactEmail ?? ''} /></label>
            <label>Teléfono<input name="contactPhone" defaultValue={company.contactPhone ?? ''} /></label>
            <button>Guardar</button>
          </form>
        </div>
      )}
      {company.kind === 'courier' && (
        <div className="card">
          <h3>Tiendas clientes</h3>
          <form className="inline" onSubmit={run(async (f) => { await api('/company/shippers', { body: formToObject(f) }); f.reset(); reloadShippers(); })}>
            <label>Nombre<input name="name" required /></label>
            <label>RUT<input name="rut" /></label>
            <label>Razón social<input name="razonSocial" /></label>
            <label>Giro<input name="giro" /></label>
            <label>Correo<input name="email" type="email" /></label>
            <label>Dirección retiro<input name="pickupAddress" /></label>
            <label>Comuna retiro<input name="pickupComuna" /></label>
            <button>Agregar</button>
          </form>
          <table>
            <thead><tr><th>Nombre</th><th>RUT</th><th>Razón social</th><th>Retiro</th></tr></thead>
            <tbody>{shippers?.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.rut}</td><td>{s.razonSocial}</td><td>{s.pickupAddress} {s.pickupComuna}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
