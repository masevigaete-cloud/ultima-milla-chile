import { Logo } from '@/lib/Logo';
import { STATUS_LABEL } from '@/lib/api';

const PASOS = [
  { k: 'created', t: 'Recibido' },
  { k: 'assigned', t: 'Preparando' },
  { k: 'in_route', t: 'En camino' },
  { k: 'delivered', t: 'Entregado' },
];
const ORDEN: Record<string, number> = { created: 0, ready: 0, assigned: 1, in_route: 2, delivered: 3, failed: 2, returned: 2, cancelled: 0 };

/** Página pública de seguimiento para el destinatario (sin datos personales). */
export default async function Seguimiento({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/tracking/${encodeURIComponent(code)}`, { cache: 'no-store' });
  if (!res.ok) return <div className="center card"><h2>No encontramos ese pedido</h2><p>Revisa el código de seguimiento.</p></div>;
  const t = await res.json();
  const actual = ORDEN[t.status] ?? 0;
  const problema = ['failed', 'returned', 'cancelled'].includes(t.status);
  return (
    <div className="center card" style={{ maxWidth: 520 }}>
      <div className="brand-top" style={{ justifyContent: 'flex-start' }}><Logo size={28} /></div>
      <p style={{ color: 'var(--muted)', margin: 0 }}>Pedido {t.trackingCode} · {t.comuna}</p>
      <h2 style={{ margin: '6px 0 18px' }}>{problema ? STATUS_LABEL[t.status] : PASOS[actual].t}</h2>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        {PASOS.map((p, i) => (
          <div key={p.k} style={{ flex: 1, height: 8, borderRadius: 4, background: i <= actual ? (problema && i === actual ? 'var(--err)' : 'var(--brand)') : 'var(--line)' }} />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', marginBottom: 18 }}>
        {PASOS.map((p) => <span key={p.k}>{p.t}</span>)}
      </div>
      {t.status === 'delivered' && (
        <div style={{ marginBottom: 14 }}>
          <p style={{ margin: '0 0 8px' }}>Entregado{t.receivedBy ? ` a ${t.receivedBy}` : ''}{t.deliveredAt ? ` el ${new Date(t.deliveredAt).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.</p>
          {t.proofPhotoUrl && <img src={t.proofPhotoUrl} alt="Foto de la entrega" style={{ width: '100%', borderRadius: 12, border: '1px solid var(--line)' }} />}
        </div>
      )}
      {t.status === 'failed' && <p>No pudimos entregarlo en este intento. Te contactaremos para coordinar uno nuevo.</p>}
      <ul style={{ paddingLeft: 18, color: 'var(--muted)', fontSize: 14 }}>
        {[...t.events].reverse().map((e: any, i: number) => (
          <li key={i}>{new Date(e.at).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' })}: {STATUS_LABEL[e.status]}</li>
        ))}
      </ul>
    </div>
  );
}
