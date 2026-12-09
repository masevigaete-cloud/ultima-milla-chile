import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { api, currentKind } from '../../lib/api';
import { Button, Field, s } from '../../lib/ui';

export default function NuevoEnvio() {
  const [f, setF] = useState({ recipientName: '', recipientPhone: '', address: '', comuna: '', packages: '1', codAmount: '0', notes: '' });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const o = await api('/orders', {
        body: {
          recipientName: f.recipientName, recipientPhone: f.recipientPhone || undefined, address: f.address, comuna: f.comuna,
          packages: Number(f.packages) || 1, codAmount: Number(f.codAmount) || 0, notes: f.notes || undefined,
        },
      });
      // Tienda propia: pasa directo a elegir transportista
      if ((await currentKind().catch(() => undefined)) === 'store') router.replace({ pathname: '/tienda/enviar', params: { ids: o.id } });
      else router.back();
    } catch (e: any) {
      Alert.alert('Revisa los datos', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Field label="Destinatario" value={f.recipientName} onChangeText={set('recipientName')} />
      <Field label="Teléfono" keyboardType="phone-pad" value={f.recipientPhone} onChangeText={set('recipientPhone')} />
      <Field label="Dirección" value={f.address} onChangeText={set('address')} />
      <Field label="Comuna" value={f.comuna} onChangeText={set('comuna')} />
      <Field label="Bultos" keyboardType="number-pad" value={f.packages} onChangeText={set('packages')} />
      <Field label="Monto a cobrar al entregar (CLP)" keyboardType="number-pad" value={f.codAmount} onChangeText={set('codAmount')} />
      <Field label="Notas para el chofer" value={f.notes} onChangeText={set('notes')} />
      <Button title="Crear envío" disabled={busy || !f.recipientName || !f.address || !f.comuna} onPress={save} />
    </ScrollView>
  );
}
