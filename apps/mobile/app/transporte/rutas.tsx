import { FlatList, Linking, Text, View } from 'react-native';
import { today } from '../../lib/api';
import { Button, Card, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

export default function RutasHoy() {
  const { data: routes } = useLoad<any[]>(`/routes?date=${today()}`);
  const { data: drivers } = useLoad<any[]>('/drivers');
  const driver = (id: string) => drivers?.find((d) => d.id === id);
  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        data={routes ?? []}
        keyExtractor={(r) => r.id}
        ListEmptyComponent={<Text style={s.muted}>No hay rutas hoy. Planifícalas desde el panel web.</Text>}
        renderItem={({ item }) => {
          const d = driver(item.driverId);
          return (
            <Card>
              <Text style={s.title}>{d?.name ?? 'Sin chofer'}</Text>
              <Text>{item.stopOrder.length} paradas · {item.distanceKm ?? '?'} km · {item.status}</Text>
              {d?.lastLat && <Button variant="secondary" title="Ver ubicación" onPress={() => Linking.openURL(`https://maps.google.com/?q=${d.lastLat},${d.lastLng}`)} />}
            </Card>
          );
        }}
      />
    </View>
  );
}
