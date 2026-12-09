import { STATUS_LABEL } from '@/lib/api';

/** Página pública de seguimiento para el destinatario. */
export default async function Seguimiento({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/tracking/${encodeURIComponent(code)}`, { cache: 'no-store' });
  if (!res.ok) return <div className="center card"><h2>Pedido no encontrado</h2></div>;
  const t = await res.json();
  return (
    <div className="center card">
      <h2>Pedido {t.trackingCode}</h2>
      <p>Estado: <span className="badge">{STATUS_LABEL[t.status]}</span> · {t.comuna}</p>
      <ul>
        {t.events.map((e: any, i: number) => (
          <li key={i}>{new Date(e.at).toLocaleString('es-CL')}: {STATUS_LABEL[e.status]}</li>
        ))}
      </ul>
    </div>
  );
}
