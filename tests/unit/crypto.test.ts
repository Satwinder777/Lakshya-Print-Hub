import { describe, expect, it } from 'vitest';
import { decryptBackupJson, encryptBackupJson, hashPin, isEncryptedEnvelope } from '../../src/utils/crypto';

describe('Web Crypto encrypted backup & PIN hash', () => {
  it('encrypts and decrypts backup JSON round-trip', async () => {
    const sample = JSON.stringify({ app: 'lakshya-print-hub', secret: 'Aadhaar-1234', count: 5 });
    const env = await encryptBackupJson(sample, 'mySecret123');
    expect(isEncryptedEnvelope(env)).toBe(true);
    expect(env.ciphertext).not.toContain('Aadhaar-1234');

    const restored = await decryptBackupJson(env, 'mySecret123');
    expect(restored).toBe(sample);
  });

  it('rejects wrong password', async () => {
    const env = await encryptBackupJson('{"ok":true}', 'correctPass');
    await expect(decryptBackupJson(env, 'wrongPass')).rejects.toThrow(/Galat password/);
  });

  it('rejects short password', async () => {
    await expect(encryptBackupJson('{}', '12')).rejects.toThrow(/4 akshar/);
  });

  it('hashes PIN deterministically', async () => {
    const a = await hashPin('4321');
    const b = await hashPin('4321');
    const c = await hashPin('1234');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
