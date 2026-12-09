import { router } from 'expo-router';
import { FlatList, RefreshControl, Share, Text, View } from 'react-native';
import { STATUS_LABEL } from '../../lib/api';
import { logout } from '../../lib/logout';
import { Button, Card, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

/** App de la tienda: sus envíos, estado y link de seguimiento para compartir con el cliente. */
export default function MisEnvios() {
  const { data, loading, reload, error } = useLoad<any[]>('/orders');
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
            {!!error && <Text style={s.err}>{error}</Text>}
          </View>
        }
        renderItem={({ item }) => (
          <Card onPress={() => Share.share({ message: `Sigue tu pedido: ${item.trackingCode}` })}>
            <Text style={s.title}>{item.recipientName}</Text>
            <Text>{item.address}, {item.comuna}</Text>
            <Text style={s.badge}>{STATUS_LABEL[item.status]} · {item.trackingCode}</Text>
          </Card>
        )}
        ListEmptyComponent={loading ? undefined : <Text style={s.muted}>Aún no tienes envíos.</Text>}
        ListFooterComponent={<Button variant="secondary" title="Cerrar sesión" onPress={logout} />}
      />
    </View>
  );
}
