import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { Card, s } from '../../lib/ui';
import { useLoad } from '../../lib/useLoad';

/** Avisos del transportista (ej. una tienda lo eligió). Al abrir se marcan como leídos. */
export default function Avisos() {
  const { data } = useLoad<{ unread: number; items: any[] }>('/notifications');
  useFocusEffect(useCallback(() => { api('/notifications/read-all', { body: {} }).catch(() => undefined); }, []));
  return (
    <View style={s.screen}>
      <FlatList
        contentContainerStyle={s.pad}
        data={data?.items ?? []}
        keyExtractor={(n) => n.id}
        ListEmptyComponent={<Text style={s.muted}>Sin avisos por ahora.</Text>}
        renderItem={({ item }) => (
          <Card>
            <Text style={s.title}>{!item.readAt ? '● ' : ''}{item.title}</Text>
            <Text>{item.body}</Text>
            <Text style={s.muted}>{new Date(item.createdAt).toLocaleString('es-CL')}</Text>
          </Card>
        )}
      />
    </View>
  );
}
