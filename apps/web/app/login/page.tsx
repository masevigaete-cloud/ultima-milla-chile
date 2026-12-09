'use client';
import { Logo } from '@/lib/Logo';
import { useState } from 'react';
import { api, setSession } from '@/lib/api';

export default function Login() {
  const [error, setError] = useState('');
  const [companies, setCompanies] = useState<{ tenantId: string; name: string; role: string }[] | null>(null);
  const [creds, setCreds] = useState({ email: '', password: '' });

  async function submit(tenantId?: string) {
    setError('');
    try {
      const r = await api('/auth/login', { body: { ...creds, tenantId } });
      if (r.chooseCompany) return setCompanies(r.chooseCompany);
      setSession(r);
      window.location.href = '/';
    } catch (e: any) {
      setError('Correo o contraseña incorrectos');
    }
  }

  return (
    <div className="center card">
      <div className="brand-top"><Logo size={36} /></div>
      <h2>Ingresar</h2>
      {!companies ? (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input placeholder="Correo" type="email" required value={creds.email} onChange={(e) => setCreds({ ...creds, email: e.target.value })} />
          <input placeholder="Contraseña" type="password" required value={creds.password} onChange={(e) => setCreds({ ...creds, password: e.target.value })} />
          <button>Entrar</button>
          <a href="/registro">Crear cuenta de empresa</a>
        </form>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p>Elige la empresa:</p>
          {companies.map((c) => (
            <button key={c.tenantId} className="secondary" onClick={() => submit(c.tenantId)}>{c.name} ({c.role})</button>
          ))}
        </div>
      )}
      {error && <p className="err">{error}</p>}
    </div>
  );
}
