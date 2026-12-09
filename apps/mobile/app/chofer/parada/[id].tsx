import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Linking, ScrollView, Text, View } from 'react-native';
import { trackingUrl, whatsappLink } from '@um/shared';
import { api, STATUS_LABEL, uploadPhoto, WEB_URL } from '../../../lib/api';
import { Button, Field, colors, s } from '../../../lib/ui';
import { useLoad } from '../../../lib/useLoad';

const FAIL_REASONS = ['Cliente ausente', 'Dirección incorrecta', 'Rechazado por el cliente', 'Zona de riesgo', 'Otro'];

export default function Parada() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: o, reload } = useLoad<any>(`/orders/${id}`);
  const [receiver, setReceiver] = useState('');
  const [rut, setRut] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  async function tomarFoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert('Sin cámara', 'Activa el permiso de cámara para sacar la foto de entrega.');
    const r = await ImagePicker.launchCameraAsync({ quality: 0.5, allowsEditing: false });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  }

  async function change(status: 'delivered' | 'failed', extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      const pos = await Location.getLastKnownPositionAsync().catch(() => null);
      if (status === 'delivered' && photo) extra = { ...extra, proofPhotoUrl: await uploadPhoto(id, photo) };
      await api(`/orders/${id}/status`, {
        method: 'PATCH',
        body: { status, lat: pos?.coords.latitude, lng: pos?.coords.longitude, ...extra },
      });
      router.back();
    } catch (e: any) {
      Alert.alert('No se pudo guardar', e.message);
      reload();
    } finally {
      setBusy(false);
    }
  }

  if (!o) return null;
  const wa = whatsappLink(o.recipientPhone,
    `Hola ${o.recipientName.split(' ')[0]}, soy el chofer que lleva tu pedido. Voy en camino a ${o.address}. Puedes seguirlo aquí: ${trackingUrl(WEB_URL, o.trackingCode)}`);
  const q = o.lat ? `${o.lat},${o.lng}` : encodeURIComponent(`${o.address}, ${o.comuna}, Chile`);
  const active = o.status === 'in_route';
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Text style={s.title}>{o.recipientName}</Text>
      <Text>{o.address}, {o.comuna}</Text>
      {!!o.notes && <Text style={s.muted}>Nota: {o.notes}</Text>}
      <Text style={s.badge}>{STATUS_LABEL[o.status]} · {o.packages} bulto(s) · {o.trackingCode}</Text>
      {o.codAmount > 0 && <Text style={[s.title, { color: colors.err }]}>Cobrar ${o.codAmount.toLocaleString('es-CL')}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Button variant="secondary" title="Waze" onPress={() => Linking.openURL(`https://waze.com/ul?q=${q}&navigate=yes`)} /></View>
        <View style={{ flex: 1 }}><Button variant="secondary" title="Google Maps" onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${q}`)} /></View>
        {!!o.recipientPhone && <View style={{ flex: 1 }}><Button variant="secondary" title="Llamar" onPress={() => Linking.openURL(`tel:${o.recipientPhone}`)} /></View>}
      </View>
      {!!wa && active && <Button title="Avisar por WhatsApp que voy en camino" onPress={() => Linking.openURL(wa)} />}
      {!active && o.status === 'assigned' && <Text style={s.muted}>Inicia la ruta para registrar la entrega.</Text>}
      {active && (
        <>
          <Field label="Nombre de quien recibe" value={receiver} onChangeText={setReceiver} />
          <Field label="RUT de quien recibe (opcional)" value={rut} onChangeText={setRut} />
          {photo
            ? <View style={{ gap: 6 }}><Image source={{ uri: photo }} style={{ width: '100%', height: 180, borderRadius: 12 }} /><Button variant="secondary" title="Repetir foto" onPress={tomarFoto} /></View>
            : <Button variant="secondary" title="📷 Foto de la entrega" onPress={tomarFoto} />}
          <Button title="Entregado" disabled={busy || !receiver.trim()} onPress={() => change('delivered', { proofReceiverName: receiver.trim(), proofReceiverRut: rut || undefined })} />
          <Text style={[s.title, { marginTop: 12 }]}>No se pudo entregar</Text>
          {FAIL_REASONS.map((r) => (
            <Button key={r} variant="danger" title={r} disabled={busy} onPress={() => change('failed', { failureReason: r })} />
          ))}
        </>
      )}
    </ScrollView>
  );
}
