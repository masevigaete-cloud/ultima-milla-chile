'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Carga datos de la API y permite recargar. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    if (!path) return;
    api<T>(path).then(setData).catch((e) => setError(e.message));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

/** Convierte un <form> en objeto, con números donde el input es type=number. */
export function formToObject(form: HTMLFormElement): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name) continue;
    if (el.type === 'checkbox') { out[el.name] = el.checked; continue; }
    if (el.type === 'radio' && !el.checked) continue;
    if (el.value === '' || el.type === 'file') continue;
    out[el.name] = el.type === 'number' ? Number(el.value) : el.value;
  }
  return out;
}

/** Datos del usuario y tipo de empresa activa ('store' o 'courier'). */
export function useMe() {
  const { data } = useApi<any>('/auth/me');
  const kind: 'store' | 'courier' | undefined = data?.companies?.find((c: any) => c.tenantId === data.current.tenantId)?.kind;
  return { me: data, kind };
}
