import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { Button, Card, s } from '../../lib/ui';

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

/** La tienda compara transportistas y envía con uno en un toque. */
export default function Enviar() {
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const orderIds = (ids ?? '').split(',').filter(Boolean);
  const [quotes, setQuotes] = useState<any[] | null>(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api<any[]>('/marketplace/quote', { body: { orderIds } }).then(setQuotes).catch((e) => Alert.alert('Error', e.message));
  }, [ids]);

  async function send(q: any) {
    setBusy(q.carrierTenantId);
    try {
      const r = await api('/marketplace/dispatch', { body: { orderIds, carrierTenantId: q.carrierTenantId } });
      Alert.alert('Enviado', `${r.sent} envío(s) con ${r.carrier} por ${clp(r.total)} + IVA`);
      router.back();
    } catch (e: any) {
      Alert.alert('No se pudo enviar', e.message);
      setBusy('');
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Text style={s.muted}>{orderIds.length} envío(s). El primero es el más conveniente.</Text>
      {!quotes && <ActivityIndicator />}
      {quotes?.length === 0 && <Text>Aún no hay transportistas para esas comunas.</Text>}
      {quotes?.map((q, i) => (
        <Card key={q.carrierTenantId}>
          {i === 0 && <Text style={s.badge}>Recomendado</Text>}
          <Text style={s.title}>{q.name}</Text>
          <Text style={[s.title, { fontSize: 22 }]}>{clp(q.total)} <Text style={s.muted}>+ IVA</Text></Text>
          {q.uncovered.length > 0 && <Text style={s.muted}>No cubre {q.uncovered.length} envío(s)</Text>}
          <View style={{ marginTop: 8 }}>
            <Button title={busy === q.carrierTenantId ? 'Enviando…' : 'Enviar con este'} disabled={!!busy} onPress={() => send(q)} />
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}
