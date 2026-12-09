import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { STATUS_LABEL } from '../../lib/api';
import { logout } from '../../lib/logout';
import { registerForPush } from '../../lib/push';
import { Button, Card, colors, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

const FILTERS = ['', 'created', 'assigned', 'in_route', 'delivered', 'failed'];

/** App de la empresa de transporte: resumen de la operación, pedidos y choferes en terreno. */
export default function Operacion() {
  const [status, setStatus] = useState('');
  const { data: orders, loading, reload } = useLoad<any[]>(`/orders${status ? `?status=${status}` : ''}`);
  const { data: all } = useLoad<any[]>('/orders');
  const { data: drivers } = useLoad<any[]>('/drivers');
  const { data: notif } = useLoad<{ unread: number }>('/notifications');
  useEffect(() => { registerForPush().catch(() => undefined); }, []);
  const counts = (all ?? []).reduce<Record<string, number>>((a, o) => ({ ...a, [o.status]: (a[o.status] ?? 0) + 1 }), {});
  const online = (drivers ?? []).filter((d) => d.lastSeenAt && Date.now() - new Date(d.lastSeenAt).getTime() < 15 * 60_000).length;

  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        data={orders ?? []}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['En ruta', counts.in_route ?? 0], ['Entregados', counts.delivered ?? 0], ['Fallidos', counts.failed ?? 0], ['Choferes activos', online]].map(([l, n]) => (
                <View key={l as string} style={[s.card, { flex: 1, alignItems: 'center' }]}>
                  <Text style={[s.title, { fontSize: 22 }]}>{n}</Text>
                  <Text style={[s.muted, { fontSize: 11 }]}>{l}</Text>
                </View>
              ))}
            </View>
            <Button variant={notif?.unread ? 'primary' : 'secondary'} title={notif?.unread ? `${notif.unread} aviso(s) nuevo(s)` : 'Avisos'} onPress={() => router.push('/transporte/avisos')} />
            <Button variant="secondary" title="Rutas de hoy" onPress={() => router.push('/transporte/rutas')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {FILTERS.map((f) => (
                <Pressable key={f} onPress={() => setStatus(f)} style={[s.badge, { backgroundColor: status === f ? colors.brand : colors.brandSoft }]}>
                  <Text style={{ color: status === f ? '#fff' : colors.ink }}>{f ? STATUS_LABEL[f] : 'Todos'}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <Card>
            <Text style={s.title}>{item.recipientName}</Text>
            <Text>{item.address}, {item.comuna}</Text>
            <Text style={s.badge}>{STATUS_LABEL[item.status]} · {item.trackingCode}{item.failureReason ? ` · ${item.failureReason}` : ''}</Text>
          </Card>
        )}
        ListFooterComponent={<Button variant="secondary" title="Cerrar sesión" onPress={logout} />}
      />
    </View>
  );
}
