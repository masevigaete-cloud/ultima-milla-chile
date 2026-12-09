'use client';
import { STATUS_LABEL } from '@/lib/api';
import { useApi } from '@/lib/hooks';

export default function Resumen() {
  const { data: orders } = useApi<any[]>('/orders');
  const counts = (orders ?? []).reduce<Record<string, number>>((a, o) => ({ ...a, [o.status]: (a[o.status] ?? 0) + 1 }), {});
  return (
    <>
      <h2>Resumen</h2>
      <div className="grid">
        {Object.entries(STATUS_LABEL).map(([k, label]) => (
          <div key={k} className="card kpi"><b>{counts[k] ?? 0}</b><span>{label}</span></div>
        ))}
      </div>
    </>
  );
}
