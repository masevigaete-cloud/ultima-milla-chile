import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { currentKind, homeFor, loadSession, Session } from '../lib/api';

export default function Index() {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  const [kind, setKind] = useState<'store' | 'courier' | undefined>();
  useEffect(() => {
    loadSession().then(async (sess) => {
      if (sess) setKind(await currentKind().catch(() => undefined));
      setS(sess);
    });
  }, []);
  if (s === undefined) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return <Redirect href={s ? homeFor(s.user.role, kind) : '/login'} />;
}
