import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from './api';

/** Carga datos cada vez que la pantalla toma foco; permite “tirar para refrescar”. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    setLoading(true);
    api<T>(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useFocusEffect(reload);
  return { data, loading, error, reload };
}
