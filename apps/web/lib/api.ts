'use client';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface Session {
  token: string;
  user: { userId: string; tenantId: string; role: string; shipperId?: string | null };
}

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  const s = localStorage.getItem('um_session');
  return s ? JSON.parse(s) : null;
}
export function setSession(s: Session | null) {
  if (s) localStorage.setItem('um_session', JSON.stringify(s));
  else localStorage.removeItem('um_session');
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const s = getSession();
  const res = await fetch(API_URL + path, {
    method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'),
    headers: {
      ...(opts.form ? {} : { 'Content-Type': 'application/json' }),
      ...(s ? { Authorization: `Bearer ${s.token}` } : {}),
    },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth')) {
    setSession(null);
    window.location.href = '/login';
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(typeof data?.message === 'string' ? data.message : JSON.stringify(data?.message ?? data));
  return data;
}

export const clp = (n: number) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(n);

export const STATUS_LABEL: Record<string, string> = {
  created: 'Creado', ready: 'Listo', assigned: 'Asignado', in_route: 'En ruta', delivered: 'Entregado',
  failed: 'Fallido', returned: 'Devuelto', cancelled: 'Cancelado',
};
