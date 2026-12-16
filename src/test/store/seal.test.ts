import { describe, expect, it } from 'vitest';
import { WrongPassword, isSealed, unseal } from '../../store/seal';
import { sealFile } from '../sealed';

const FAST = 100000;

describe('old password-sealed files', () => {
  it('still opens with the same password', async () => {
    const text = JSON.stringify({ client: 'Иванов И. И.', address: 'Минск, ул. Ленина, 1' });
    const out = await sealFile(text, 'щиток-2026', 'project', FAST);
    expect(out).not.toContain('Иванов');
    expect(out).not.toContain('Минск');
    const o = JSON.parse(out) as unknown;
    expect(isSealed(o)).toBe(true);
    expect(await unseal(o, 'щиток-2026')).toBe(text);
  });

  it('rejects a wrong password', async () => {
    const o = JSON.parse(await sealFile('x', 'right', 'backup', FAST)) as unknown;
    await expect(unseal(o, 'wrong')).rejects.toBeInstanceOf(WrongPassword);
  });

  it('rejects tampered data', async () => {
    const o = JSON.parse(await sealFile('секрет', 'p', 'backup', FAST)) as { data: string };
    const bytes = atob(o.data).split('');
    bytes[0] = String.fromCharCode(bytes[0].charCodeAt(0) ^ 1);
    await expect(unseal({ ...o, data: btoa(bytes.join('')) }, 'p')).rejects.toBeInstanceOf(WrongPassword);
  });

  it('refuses hostile headers before deriving a key', async () => {
    const o = JSON.parse(await sealFile('x', 'p', 'backup', FAST)) as { kdf: Record<string, unknown>; iv: string };
    await expect(unseal({ ...o, kdf: { ...o.kdf, iter: 1e9 } }, 'p')).rejects.toThrow('unsupported');
    await expect(unseal({ ...o, kdf: { ...o.kdf, iter: 10 } }, 'p')).rejects.toThrow('unsupported');
    await expect(unseal({ ...o, kdf: { ...o.kdf, hash: 'SHA-1' } }, 'p')).rejects.toThrow('unsupported');
    await expect(unseal({ ...o, v: 2 }, 'p')).rejects.toThrow('unsupported');
    await expect(unseal({ ...o, iv: '!!' }, 'p')).rejects.toThrow('invalid');
    await expect(unseal({ ...o, iv: btoa('short') }, 'p')).rejects.toThrow('invalid');
    await expect(unseal({ app: 'ampli', kind: 'backup' }, 'p')).rejects.toThrow('invalid');
  });

  it('does not treat plain projects and backups as sealed', () => {
    expect(isSealed({ app: 'ampli', kind: 'backup', list: [] })).toBe(false);
    expect(isSealed({ app: 'ampli', version: 1 })).toBe(false);
    expect(isSealed(null)).toBe(false);
  });
});
