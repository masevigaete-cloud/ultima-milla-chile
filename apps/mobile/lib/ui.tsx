import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

export const colors = { brand: '#3538CD', brandSoft: '#E9EAFE', lima: '#C6F432', ink: '#101828', muted: '#5B6472', line: '#E4E5E0', bg: '#F7F7F4', err: '#B3261E', ok: '#0E7A55' };

export function Button({ title, onPress, variant = 'primary', disabled }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean }) {
  const bg = variant === 'primary' ? colors.brand : variant === 'danger' ? colors.err : '#fff';
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, variant === 'secondary' && s.btnSec]}>
      <Text style={{ color: variant === 'secondary' ? colors.brand : '#fff', fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{props.label}</Text>
      <TextInput {...props} style={s.input} placeholderTextColor={colors.muted} />
    </View>
  );
}

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return <Pressable onPress={onPress} style={s.card}>{children}</Pressable>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 16, gap: 12 },
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  btnSec: { borderWidth: 1, borderColor: colors.brand },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: '#fff', color: colors.ink },
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink, letterSpacing: -0.2 },
  muted: { color: colors.muted },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.brandSoft, color: colors.brand, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, fontSize: 12, overflow: 'hidden' },
  err: { color: colors.err },
});

/** Logo Tiendix hecho con vistas: cuadrado índigo con la T y el punto lima (la entrega). */
export function Logo({ size = 40 }: { size?: number }) {
  const u = size / 40;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u }}>
      <View style={{ width: size, height: size, borderRadius: 11 * u, backgroundColor: colors.brand }}>
        <View style={{ position: 'absolute', left: 9 * u, top: 11.4 * u, width: 19 * u, height: 4.2 * u, borderRadius: 2.1 * u, backgroundColor: '#fff' }} />
        <View style={{ position: 'absolute', left: 16.4 * u, top: 11.4 * u, width: 4.2 * u, height: 18.2 * u, borderRadius: 2.1 * u, backgroundColor: '#fff' }} />
        <View style={{ position: 'absolute', left: 24.3 * u, top: 22.8 * u, width: 8.4 * u, height: 8.4 * u, borderRadius: 4.2 * u, backgroundColor: colors.lima }} />
      </View>
      <Text style={{ fontSize: 30 * u, fontWeight: '800', letterSpacing: -1 * u, color: colors.ink }}>tiendix</Text>
    </View>
  );
}
