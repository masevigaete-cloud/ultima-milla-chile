import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function Layout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: '#0f6b5c' }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Ingresar' }} />
        <Stack.Screen name="chofer/index" options={{ title: 'Mi ruta' }} />
        <Stack.Screen name="chofer/parada/[id]" options={{ title: 'Entrega' }} />
        <Stack.Screen name="tienda/index" options={{ title: 'Mis envíos' }} />
        <Stack.Screen name="tienda/nuevo" options={{ title: 'Nuevo envío' }} />
        <Stack.Screen name="tienda/enviar" options={{ title: 'Elegir transportista' }} />
        <Stack.Screen name="transporte/index" options={{ title: 'Operación' }} />
        <Stack.Screen name="transporte/rutas" options={{ title: 'Rutas de hoy' }} />
        <Stack.Screen name="transporte/avisos" options={{ title: 'Avisos' }} />
      </Stack>
    </>
  );
}
