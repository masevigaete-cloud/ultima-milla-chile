import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { api, currentKind, homeFor, saveSession } from '../lib/api';
import { Button, Field, s } from '../lib/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companies, setCompanies] = useState<{ tenantId: string; name: string; role: string }[] | null>(null);
  const [error, setError] = useState('');

  async function submit(tenantId?: string) {
    setError('');
    try {
      const r = await api('/auth/login', { body: { email: email.trim(), password, tenantId } });
      if (r.chooseCompany) return setCompanies(r.chooseCompany);
      await saveSession(r);
      router.replace(homeFor(r.user.role, await currentKind().catch(() => undefined)));
    } catch {
      setError('Correo o contraseña incorrectos');
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
      <View style={[s.pad, { marginTop: 40 }]}>
        <Text style={[s.title, { fontSize: 24 }]}>Última Milla</Text>
        <Text style={s.muted}>Tiendas, empresas de transporte y choferes</Text>
        {!companies ? (
          <>
            <Field label="Correo" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
            <Field label="Contraseña" secureTextEntry value={password} onChangeText={setPassword} />
            <Button title="Entrar" onPress={() => submit()} />
          </>
        ) : (
          <>
            <Text>Elige la empresa:</Text>
            {companies.map((c) => <Button key={c.tenantId} variant="secondary" title={`${c.name} (${c.role})`} onPress={() => submit(c.tenantId)} />)}
          </>
        )}
        {!!error && <Text style={s.err}>{error}</Text>}
      </View>
    </KeyboardAvoidingView>
  );
}
