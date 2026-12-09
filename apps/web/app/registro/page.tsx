'use client';
import { useState } from 'react';
import { api, setSession } from '@/lib/api';
import { formToObject } from '@/lib/hooks';

export default function Registro() {
  const [error, setError] = useState('');
  return (
    <div className="center card">
      <h2>Crear cuenta de empresa</h2>
      <form onSubmit={async (e) => {
        e.preventDefault();
        try {
          setSession(await api('/auth/register', { body: formToObject(e.currentTarget) }));
          window.location.href = '/';
        } catch (err: any) { setError(err.message); }
      }}>
        <select name="kind" defaultValue="courier">
          <option value="courier">Empresa de transporte</option>
          <option value="store">Tienda</option>
        </select>
        <input name="companyName" placeholder="Nombre de la empresa" required />
        <input name="companyRut" placeholder="RUT empresa (76.123.456-7)" required />
        <input name="name" placeholder="Tu nombre" required />
        <input name="email" type="email" placeholder="Correo" required />
        <input name="password" type="password" placeholder="Contraseña (mín. 8)" minLength={8} required />
        <button>Crear cuenta</button>
      </form>
      {error && <p className="err">{error}</p>}
    </div>
  );
}
