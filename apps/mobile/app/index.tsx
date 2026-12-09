import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { homeFor, loadSession, Session } from '../lib/api';

export default function Index() {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => { loadSession().then(setS); }, []);
  if (s === undefined) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return <Redirect href={s ? homeFor(s.user.role) : '/login'} />;
}
