'use client';
import { useEffect } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';

export default function Avisos() {
  const { data } = useApi<{ unread: number; items: any[] }>('/notifications');
  useEffect(() => { api('/notifications/read-all', { body: {} }).catch(() => undefined); }, []);
  return (
    <>
      <h2>Avisos</h2>
      <div className="card">
        {!data?.items.length && <p>Sin avisos por ahora.</p>}
        <table>
          <tbody>
            {data?.items.map((n) => (
              <tr key={n.id}>
                <td>{!n.readAt && <span className="badge">Nuevo</span>}</td>
                <td><b>{n.title}</b><br />{n.body}</td>
                <td>{new Date(n.createdAt).toLocaleString('es-CL')}</td>
                <td>{n.data?.screen === 'pedidos' && <a href="/pedidos">Ver pedidos</a>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
