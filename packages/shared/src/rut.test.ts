import { describe, expect, it } from 'vitest';
import { computeDv, formatRut, formatRutSii, isValidRut } from './rut';
import { canTransition } from './domain';

describe('rut', () => {
  it('calcula dígito verificador', () => {
    expect(computeDv('11111111')).toBe('1');
    expect(computeDv('76086428')).toBe('5');
    expect(computeDv('60803000')).toBe('K');
  });
  it('valida y formatea', () => {
    expect(isValidRut('76.086.428-5')).toBe(true);
    expect(isValidRut('76.086.428-4')).toBe(false);
    expect(formatRutSii('76.086.428-5')).toBe('76086428-5');
    expect(formatRut('760864285')).toBe('76.086.428-5');
  });
});

describe('estados de pedido', () => {
  it('respeta transiciones', () => {
    expect(canTransition('in_route', 'delivered')).toBe(true);
    expect(canTransition('delivered', 'created')).toBe(false);
  });
});
