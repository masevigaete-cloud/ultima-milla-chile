import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/** Cifrado AES-256-GCM para secretos por empresa (certificados, CAF, tokens de marketplaces). */
function key(): Buffer {
  const hex = process.env.SECRETS_KEY;
  if (!hex || hex.length !== 64) throw new Error('SECRETS_KEY debe ser 32 bytes en hex');
  return Buffer.from(hex, 'hex');
}

export function encryptSecret(plain: string | Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}

export function decryptSecret(payload: string): Buffer {
  const [iv, tag, enc] = payload.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]);
}
