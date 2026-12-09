import { router } from 'expo-router';
import { saveSession } from './api';

export async function logout() {
  await saveSession(null);
  router.replace('/login');
}
