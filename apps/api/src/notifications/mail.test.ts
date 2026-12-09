import { describe, expect, it } from 'vitest';
import { recipientEmail } from './mail';

describe('correo al destinatario', () => {
  it('arma el correo con link y escapa datos', () => {
    const m = recipientEmail({ recipientName: 'Ana <b>Soto', trackingCode: 'AB12CD', comuna: 'Ñuñoa' }, 'in_route', 'Tienda & Cía', 'https://tiendix.cl/');
    expect(m!.subject).toBe('Tu pedido va en camino · Tienda & Cía');
    expect(m!.html).toContain('https://tiendix.cl/seguimiento/AB12CD');
    expect(m!.html).toContain('Ana &lt;b&gt;Soto'.split(' ')[0]);
    expect(m!.html).not.toContain('<b>Soto');
    expect(recipientEmail({ recipientName: 'A', trackingCode: 'X', comuna: 'Y' }, 'created', 'T', 'x')).toBeNull();
  });
});
