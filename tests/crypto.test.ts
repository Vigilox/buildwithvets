import { describe, expect, it } from 'vitest';
import { decryptJson, encryptJson } from '../worker/lib/crypto';

const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
const other = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');

describe('application encryption', () => {
  it('round-trips and never contains the plain text', async () => {
    const blob = await encryptJson(key, { first_name: 'Samantha', notes: 'ünïcode ok' });
    expect(blob.startsWith('v1.')).toBe(true);
    expect(blob).not.toContain('Samantha');
    expect(await decryptJson(key, blob)).toEqual({ first_name: 'Samantha', notes: 'ünïcode ok' });
  });
  it('gives a different ciphertext each time', async () => {
    expect(await encryptJson(key, { a: 1 })).not.toBe(await encryptJson(key, { a: 1 }));
  });
  it('refuses the wrong key and tampered data', async () => {
    const blob = await encryptJson(key, { a: 1 });
    await expect(decryptJson(other, blob)).rejects.toThrow();
    const [v, iv, ct] = blob.split('.');
    const flipped = (ct[0] === 'A' ? 'B' : 'A') + ct.slice(1);
    await expect(decryptJson(key, `${v}.${iv}.${flipped}`)).rejects.toThrow();
  });
  it('rejects a key of the wrong length', async () => {
    await expect(encryptJson(Buffer.from('short').toString('base64'), {})).rejects.toThrow(/32 bytes/);
  });
});
