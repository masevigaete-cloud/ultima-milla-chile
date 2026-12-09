import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

export const colors = { brand: '#0f6b5c', ink: '#1d2433', muted: '#6b7385', line: '#e3e6ec', bg: '#f6f7f9', err: '#b3261e' };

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
  btn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center' },
  btnSec: { borderWidth: 1, borderColor: colors.brand },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 10, backgroundColor: '#fff', color: colors.ink },
  card: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 4 },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted },
  badge: { alignSelf: 'flex-start', backgroundColor: '#e8f1ef', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, fontSize: 12, overflow: 'hidden' },
  err: { color: colors.err },
});
