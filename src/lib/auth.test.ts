import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); } }
const g = globalThis as unknown as { localStorage: Mem; sessionStorage: Mem };
g.localStorage = new Mem(); g.sessionStorage = new Mem();

const { auth, AuthError } = await import('./auth');
const { db } = await import('./db');

const PW = 'ceai-verde-pe-Lipscani-2027';

describe('LocalAuth (mod fără server)', () => {
  beforeEach(async () => { await db.meta.clear(); g.localStorage.clear(); g.sessionStorage.clear(); await auth.signOut(); });

  it('creează cont, iese, intră cu username sau email', async () => {
    const u = await auth.signUp({ username: 'Test_Kai', email: 'Kai@Example.test', password: PW, remember: true });
    expect(u.username).toBe('test_kai');
    expect(await auth.current()).toMatchObject({ username: 'test_kai' });
    await auth.signOut();
    expect(await auth.current()).toBeNull();
    expect((await auth.signIn({ login: 'test_kai', password: PW, remember: false })).email).toBe('kai@example.test');
    await auth.signOut();
    expect((await auth.signIn({ login: 'KAI@example.test', password: PW, remember: false })).username).toBe('test_kai');
  }, 30000);

  it('nu păstrează parola în clar', async () => {
    await auth.signUp({ username: 'abc', email: 'a@b.test', password: PW, remember: false });
    expect(JSON.stringify(await db.meta.toArray())).not.toContain(PW);
    expect(JSON.stringify(await db.meta.toArray())).toContain('$argon2id$');
  }, 30000);

  it('„Ține-mă minte”: sesiunea în localStorage doar dacă e bifat', async () => {
    await auth.signUp({ username: 'r1', email: 'r1@b.test', password: PW, remember: false });
    expect(g.localStorage.getItem('kairos.local-session')).toBeNull();
    expect(g.sessionStorage.getItem('kairos.local-session')).not.toBeNull();
    await auth.signOut();
    await auth.signIn({ login: 'r1', password: PW, remember: true });
    expect(g.localStorage.getItem('kairos.local-session')).not.toBeNull();
    expect(g.sessionStorage.getItem('kairos.local-session')).toBeNull();
  }, 30000);

  it('refuză duplicatele și parola greșită, cu aceeași eroare pentru user inexistent', async () => {
    await auth.signUp({ username: 'dup', email: 'd@b.test', password: PW, remember: false });
    await expect(auth.signUp({ username: 'dup', email: 'x@b.test', password: PW, remember: false })).rejects.toMatchObject({ code: 'USERNAME_TAKEN' });
    await expect(auth.signUp({ username: 'dup2', email: 'd@b.test', password: PW, remember: false })).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
    await expect(auth.signIn({ login: 'dup', password: 'gresit', remember: false })).rejects.toMatchObject({ code: 'BAD_LOGIN' });
    await expect(auth.signIn({ login: 'nimeni', password: 'gresit', remember: false })).rejects.toMatchObject({ code: 'BAD_LOGIN' });
    await expect(auth.sendReset('d@b.test')).rejects.toBeInstanceOf(AuthError);
  }, 60000);
});
