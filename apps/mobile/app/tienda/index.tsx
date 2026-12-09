import { router } from 'expo-router';
import { FlatList, RefreshControl, Share, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { trackingUrl } from '@um/shared';
import { currentKind, STATUS_LABEL, WEB_URL } from '../../lib/api';
import { logout } from '../../lib/logout';
import { Button, Card, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

/** App de la tienda: sus envíos, estado y link de seguimiento para compartir con el cliente. */
export default function MisEnvios() {
  const { data, loading, reload, error } = useLoad<any[]>('/orders');
  const [ownStore, setOwnStore] = useState(false);
  useEffect(() => { currentKind().then((k) => setOwnStore(k === 'store')).catch(() => undefined); }, []);
  const pending = (o: any) => ownStore && ['created', 'ready'].includes(o.status) && !o.carrierTenantId;
  const pendingIds = (data ?? []).filter(pending).map((o) => o.id);
  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        data={data ?? []}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            <Button title="+ Nuevo envío" onPress={() => router.push('/tienda/nuevo')} />
            {ownStore && <Button variant="secondary" title="Inventario" onPress={() => router.push('/tienda/inventario')} />}
            {pendingIds.length > 1 && (
              <Button variant="secondary" title={`Enviar los ${pendingIds.length} pendientes`}
                onPress={() => router.push({ pathname: '/tienda/enviar', params: { ids: pendingIds.join(',') } })} />
            )}
            {!!error && <Text style={s.err}>{error}</Text>}
          </View>
        }
        renderItem={({ item }) => (
          <Card onPress={() => pending(item)
            ? router.push({ pathname: '/tienda/enviar', params: { ids: item.id } })
            : Share.share({ message: `Hola ${item.recipientName.split(' ')[0]}, tu pedido ya está en camino. Síguelo aquí: ${trackingUrl(WEB_URL, item.trackingCode)}` })}>
            <Text style={s.title}>{item.recipientName}</Text>
            <Text>{item.address}, {item.comuna}</Text>
            <Text style={s.badge}>{pending(item) ? 'Toca para elegir transportista' : `${STATUS_LABEL[item.status]} · ${item.trackingCode}`}</Text>
          </Card>
        )}
        ListEmptyComponent={loading ? undefined : <Text style={s.muted}>Aún no tienes envíos.</Text>}
        ListFooterComponent={<Button variant="secondary" title="Cerrar sesión" onPress={logout} />}
      />
    </View>
  );
}
