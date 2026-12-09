'use client';
import { useApi } from '@/lib/hooks';

interface Paso { hecho: boolean; texto: string; href: string; boton: string }

function Lista({ titulo, pasos }: { titulo: string; pasos: Paso[] }) {
  if (pasos.every((p) => p.hecho)) return null;
  const listos = pasos.filter((p) => p.hecho).length;
  return (
    <div className="card" style={{ borderColor: 'var(--brand)' }}>
      <h3 style={{ marginTop: 0 }}>{titulo} <span className="badge">{listos} de {pasos.length}</span></h3>
      <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pasos.map((p) => (
          <li key={p.texto} style={{ color: p.hecho ? 'var(--muted)' : undefined, textDecoration: p.hecho ? 'line-through' : undefined }}>
            {p.texto} {!p.hecho && <a href={p.href} style={{ marginLeft: 8 }}>{p.boton} →</a>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Primeros pasos del transportista: se oculta sola cuando está todo hecho. */
export function PrimerosPasosTransportista() {
  const { data: company } = useApi<any>('/company');
  const { data: rates } = useApi<any[]>('/billing/rates');
  const { data: drivers } = useApi<any[]>('/drivers');
  if (!company || !rates || !drivers) return null;
  return (
    <Lista titulo="Primeros pasos" pasos={[
      { hecho: rates.some((r) => !r.shipperId), texto: 'Define tu tarifa por envío (general o por comuna)', href: '/cobro', boton: 'Ir a Cobro' },
      { hecho: drivers.length > 0, texto: 'Agrega a tus choferes para que usen la app', href: '/choferes', boton: 'Agregar chofer' },
      { hecho: !!company.listed, texto: 'Publícate para que las tiendas te elijan', href: '/empresa', boton: 'Publicarme' },
      { hecho: !!company.razonSocial && !!company.giro, texto: 'Completa tus datos tributarios para facturar', href: '/empresa', boton: 'Completar' },
    ]} />
  );
}

/** Primeros pasos de la tienda. */
export function PrimerosPasosTienda({ pedidos }: { pedidos: any[] | null }) {
  if (!pedidos) return null;
  return (
    <Lista titulo="Así de simple" pasos={[
      { hecho: pedidos.length > 0, texto: 'Carga tus pedidos: uno a uno abajo, o todos juntos con la plantilla Excel', href: '#nuevo', boton: 'Cargar' },
      { hecho: pedidos.some((o) => o.carrierTenantId), texto: 'Marca los pedidos y toca "Enviar": eliges transportista viendo precios', href: '#lista', boton: 'Ver pedidos' },
      { hecho: pedidos.some((o) => o.status === 'delivered'), texto: 'Sigue cada envío aquí hasta que se entregue (te avisamos)', href: '#lista', boton: 'Ver estado' },
    ]} />
  );
}
