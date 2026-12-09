import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string);
/** URL del panel web, para los links públicos de seguimiento. */
export const WEB_URL: string = process.env.EXPO_PUBLIC_WEB_URL ?? (Constants.expoConfig?.extra?.webUrl as string);

export type Role = 'owner' | 'admin' | 'dispatcher' | 'store' | 'driver';
export interface Session { token: string; user: { userId: string; tenantId: string; role: Role; shipperId?: string | null; driverId?: string | null } }

let current: Session | null = null;

export async function loadSession(): Promise<Session | null> {
  const s = await SecureStore.getItemAsync('session');
  current = s ? JSON.parse(s) : null;
  return current;
}
export async function saveSession(s: Session | null) {
  current = s;
  if (s) await SecureStore.setItemAsync('session', JSON.stringify(s));
  else await SecureStore.deleteItemAsync('session');
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(API_URL + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(current ? { Authorization: `Bearer ${current.token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(typeof data?.message === 'string' ? data.message : 'Error de conexión');
  return data;
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const STATUS_LABEL: Record<string, string> = {
  created: 'Creado', ready: 'Listo', assigned: 'Asignado', in_route: 'En ruta', delivered: 'Entregado',
  failed: 'Fallido', returned: 'Devuelto', cancelled: 'Cancelado',
};

/** Pantalla de inicio según el rol y el tipo de empresa: chofer, tienda o empresa de transporte. */
export function homeFor(role: Role, kind?: 'store' | 'courier'): '/chofer' | '/tienda' | '/transporte' {
  if (role === 'driver') return '/chofer';
  if (role === 'store' || kind === 'store') return '/tienda';
  return '/transporte';
}

/** Tipo de la empresa activa (tienda propia o transportista). */
export async function currentKind(): Promise<'store' | 'courier' | undefined> {
  const me = await api('/auth/me');
  return me.companies.find((c: any) => c.tenantId === me.current.tenantId)?.kind;
}

/** Sube una foto JPG (prueba de entrega) y devuelve su URL. */
export async function uploadPhoto(orderId: string, uri: string): Promise<string> {
  const form = new FormData();
  form.append('photo', { uri, name: 'entrega.jpg', type: 'image/jpeg' } as any);
  const res = await fetch(`${API_URL}/orders/${orderId}/photo`, {
    method: 'POST',
    headers: current ? { Authorization: `Bearer ${current.token}` } : {},
    body: form,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? 'No se pudo subir la foto');
  return data.url;
}
