import { describe, expect, it } from 'vitest';
import { open, seal } from './records';

const key = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

describe('records', () => {
  it('sigilează și deschide', async () => {
    const dek = await key();
    expect(await open(dek, await seal(dek, 'a1', 'tasks', 1, [{ x: 1 }]), 'tasks')).toEqual([{ x: 1 }]);
  });
  it('AAD leagă id, kind și versiune', async () => {
    const dek = await key();
    const rec = await seal(dek, 'a1', 'tasks', 2, 'v');
    await expect(open(dek, { ...rec, ver: 1 }, 'tasks')).rejects.toThrow();
    await expect(open(dek, { ...rec, id: 'b2' }, 'tasks')).rejects.toThrow();
    await expect(open(dek, rec, 'meals')).rejects.toThrow();
  });
  it('padding ascunde lungimea', async () => {
    const dek = await key();
    expect((await seal(dek, 'p', 'x', 1, 'a')).ct.length).toBe((await seal(dek, 'p', 'x', 1, 'a'.repeat(150))).ct.length);
  });
});
