/** Normaliza un teléfono chileno a formato internacional sin "+" (ej. 56912345678). */
export function normalizeChilePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9 && d.startsWith('9')) d = `56${d}`;
  if (d.length === 8) d = `569${d}`; // números antiguos sin el 9
  return /^56\d{9}$/.test(d) ? d : null;
}

/** Link de WhatsApp (click-to-chat) con mensaje prellenado; no requiere API ni cuenta empresa. */
export function whatsappLink(phone: string | null | undefined, text: string): string | null {
  const n = normalizeChilePhone(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

export function trackingUrl(baseUrl: string, code: string): string {
  return `${baseUrl.replace(/\/$/, '')}/seguimiento/${code}`;
}
