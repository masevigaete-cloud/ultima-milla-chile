/** Helpers XML mínimos para armar documentos SII. */
export function esc(v: string | number): string {
  return String(v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Elemento simple; omite valores vacíos (el SII rechaza etiquetas vacías en varios campos). */
export function el(tag: string, value: string | number | undefined | null): string {
  if (value === undefined || value === null || value === '') return '';
  return `<${tag}>${esc(value)}</${tag}>`;
}

/** Fecha y hora local de Chile en formato SII (AAAA-MM-DDTHH:MM:SS). */
export function siiTimestamp(d = new Date()): string {
  const p = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(d);
  return p.replace(' ', 'T');
}

export function siiDate(d = new Date()): string {
  return siiTimestamp(d).slice(0, 10);
}

/** El SII exige el texto truncado a ciertos largos. */
export const trunc = (s: string | undefined, n: number) => (s ? s.slice(0, n) : s);
