import { describe, expect, it } from 'vitest';
import { expoMessages } from './notifications';

describe('push Expo', () => {
  it('solo envía a tokens válidos de Expo', () => {
    const m = expoMessages(['ExponentPushToken[abc]', 'basura', 'ExpoPushToken[x]'], { type: 't', title: 'Hola', body: 'b', data: { screen: 'pedidos' } });
    expect(m).toHaveLength(2);
    expect(m[0]).toMatchObject({ to: 'ExponentPushToken[abc]', title: 'Hola', data: { type: 't', screen: 'pedidos' } });
  });
});
