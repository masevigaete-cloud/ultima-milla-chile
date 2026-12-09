import { describe, expect, it } from 'vitest';
import { normalizeChilePhone, whatsappLink } from './whatsapp';

describe('WhatsApp', () => {
  it('normaliza teléfonos chilenos', () => {
    expect(normalizeChilePhone('+56 9 1234 5678')).toBe('56912345678');
    expect(normalizeChilePhone('912345678')).toBe('56912345678');
    expect(normalizeChilePhone('12345')).toBeNull();
  });
  it('arma el link con texto', () => {
    expect(whatsappLink('912345678', 'Hola, va en camino')).toBe('https://wa.me/56912345678?text=Hola%2C%20va%20en%20camino');
  });
});
