'use client';
import { STATUS_LABEL } from '@/lib/api';
import { useEffect } from 'react';
import { useApi, useMe } from '@/lib/hooks';
import { PrimerosPasosTransportista } from './PrimerosPasos';

export default function Resumen() {
  const { data: orders } = useApi<any[]>('/orders');
  const { kind } = useMe();
  useEffect(() => { if (kind === 'store') window.location.replace('/pedidos'); }, [kind]);
  const counts = (orders ?? []).reduce<Record<string, number>>((a, o) => ({ ...a, [o.status]: (a[o.status] ?? 0) + 1 }), {});
  return (
    <>
      <h2>Resumen</h2>
      {kind === 'courier' && <PrimerosPasosTransportista />}
      <div className="grid">
        {Object.entries(STATUS_LABEL).map(([k, label]) => (
          <div key={k} className="card kpi"><b>{counts[k] ?? 0}</b><span>{label}</span></div>
        ))}
      </div>
    </>
  );
}
