import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { api } from '../../lib/api';
import { Card, colors, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

/** Stock de la tienda en el bolsillo: ver qué queda y sumar o restar al recibir mercadería. */
export default function Inventario() {
  const [q, setQ] = useState('');
  const { data, loading, reload, error } = useLoad<any[]>(`/inventory/products${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const ajustar = async (id: string, delta: number) => {
    await api(`/inventory/products/${id}/adjust`, { body: { delta, note: 'Desde la app' } }).catch(() => undefined);
    reload();
  };
  const bajos = (data ?? []).filter((p) => p.stock <= p.lowStockAt).length;
  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
        data={data ?? []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            <TextInput placeholder="Buscar producto o SKU" value={q} onChangeText={setQ} style={s.input} placeholderTextColor={colors.muted} />
            {bajos > 0 && <Text style={[s.badge, { backgroundColor: '#FDECEA', color: colors.err }]}>{bajos} con stock bajo</Text>}
            {!!error && <Text style={s.err}>{error}</Text>}
          </View>
        }
        renderItem={({ item }) => {
          const bajo = item.stock <= item.lowStockAt;
          return (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{item.name}</Text>
                  <Text style={s.muted}>{item.sku} · ${item.price.toLocaleString('es-CL')}</Text>
                </View>
                <Pressable onPress={() => ajustar(item.id, -1)} style={[s.btn, s.btnSec, { paddingVertical: 6, paddingHorizontal: 12 }]}><Text style={{ color: colors.brand, fontWeight: '700' }}>−</Text></Pressable>
                <Text style={{ fontSize: 20, fontWeight: '800', minWidth: 32, textAlign: 'center', color: bajo ? colors.err : colors.ink }}>{item.stock}</Text>
                <Pressable onPress={() => ajustar(item.id, 1)} style={[s.btn, { backgroundColor: colors.brand, paddingVertical: 6, paddingHorizontal: 12 }]}><Text style={{ color: '#fff', fontWeight: '700' }}>+</Text></Pressable>
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={loading ? undefined : <Text style={s.muted}>Aún no tienes productos. Cárgalos desde la web en Inventario.</Text>}
      />
    </View>
  );
}
