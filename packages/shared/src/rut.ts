/** Utilidades de RUT chileno (módulo 11). */
export function cleanRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase();
}

export function computeDv(body: string | number): string {
  const digits = String(body).split('').reverse();
  let sum = 0;
  let mul = 2;
  for (const d of digits) {
    sum += Number(d) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const res = 11 - (sum % 11);
  return res === 11 ? '0' : res === 10 ? 'K' : String(res);
}

export function isValidRut(rut: string): boolean {
  const c = cleanRut(rut);
  if (c.length < 2) return false;
  const body = c.slice(0, -1);
  if (!/^\d+$/.test(body)) return false;
  return computeDv(body) === c.slice(-1);
}

/** Formato SII: 12345678-9 (sin puntos). */
export function formatRutSii(rut: string): string {
  const c = cleanRut(rut);
  return `${c.slice(0, -1)}-${c.slice(-1)}`;
}

/** Formato visual: 12.345.678-9 */
export function formatRut(rut: string): string {
  const c = cleanRut(rut);
  const body = c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${c.slice(-1)}`;
}
