import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { api, STATUS_LABEL, today } from '../../lib/api';
import { logout } from '../../lib/logout';
import { Button, Card, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

/** App del chofer: ruta del día en orden, inicio de ruta y reporte de ubicación. */
export default function MiRuta() {
  const { data, loading, error, reload } = useLoad<any[]>(`/routes/mine?date=${today()}`);
  const route = data?.[0];

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 60_000, distanceInterval: 100 },
        (p) => api('/drivers/me/location', { body: { lat: p.coords.latitude, lng: p.coords.longitude } }).catch(() => undefined),
      );
    })();
    return () => sub?.remove();
  }, []);

  const pending = route?.stops.filter((o: any) => ['assigned', 'in_route'].includes(o.status)).length ?? 0;
  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        data={route?.stops ?? []}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            {!!error && <Text style={s.err}>{error}</Text>}
            {route ? (
              <>
                <Text style={s.title}>{route.stops.length} paradas · {route.distanceKm ?? '?'} km · {pending} pendientes</Text>
                {route.status === 'planned' && (
                  <Button title="Iniciar ruta" onPress={async () => { await api(`/routes/${route.id}/start`, { body: {} }); reload(); }} />
                )}
              </>
            ) : (
              !loading && <Text style={s.muted}>No tienes ruta asignada hoy.</Text>
            )}
          </View>
        }
        renderItem={({ item, index }) => (
          <Card onPress={() => router.push({ pathname: '/chofer/parada/[id]', params: { id: item.id } })}>
            <Text style={s.title}>{index + 1}. {item.recipientName}</Text>
            <Text>{item.address}, {item.comuna}</Text>
            <Text style={s.badge}>{STATUS_LABEL[item.status]}{item.codAmount ? ` · cobrar $${item.codAmount.toLocaleString('es-CL')}` : ''}</Text>
          </Card>
        )}
        ListFooterComponent={<Button variant="secondary" title="Cerrar sesión" onPress={logout} />}
      />
    </View>
  );
}
