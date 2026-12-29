import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { IntegrityError, StaleError, Store } from './store';

async function key() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const task = (id: string) => ({ id, title: id, tier: 0 as const, due: 1, est: 30, source: 'manual' as const });

describe('Store', () => {
  beforeEach(async () => { await db.records.clear(); await db.meta.clear(); });

  it('salvează atomic mai multe colecții și le recitește', async () => {
    const dek = await key();
    const s = new Store(dek);
    await s.load();
    s.save('tasks', [task('a')], 0);
    s.save('settings', { theme: 'light', name: 'R', group: '' }, 0);
    await s.flush();
    s.save('tasks', [task('a'), task('b')]);
    await s.flush();
    const d = await new Store(dek).load();
    expect(d.tasks.map((t) => t.id)).toEqual(['a', 'b']);
    expect(d.settings.theme).toBe('light');
    expect((await db.meta.get('ctr:local'))?.value).toBe(2);
  });

  it('nu scrie nimic în clar pe disc', async () => {
    const s = new Store(await key());
    s.save('tasks', [{ ...task('x'), title: 'Proiect secret' }], 0);
    await s.flush();
    const dump = JSON.stringify(await db.records.toArray()) + JSON.stringify(await db.meta.toArray());
    expect(dump).not.toMatch(/secret|tasks|Proiect/i);
  });

  it('detectează rollback-ul unei înregistrări', async () => {
    const dek = await key();
    const s = new Store(dek);
    s.save('tasks', [task('v1')], 0); await s.flush();
    const old = (await db.records.toArray()).filter((r) => !r.id.startsWith('idx'));
    s.save('tasks', [task('v2')], 0); await s.flush();
    await db.records.bulkPut(old); // atacatorul pune la loc versiunea veche
    await expect(new Store(dek).load()).rejects.toBeInstanceOf(IntegrityError);
  });

  it('detectează ștergerea unei înregistrări sau a indexului', async () => {
    const dek = await key();
    const s = new Store(dek);
    s.save('tasks', [task('a')], 0); await s.flush();
    const rec = (await db.records.toArray()).find((r) => !r.id.startsWith('idx'))!;
    await db.records.delete(rec.id);
    await expect(new Store(dek).load()).rejects.toThrow('RECORD_MISSING');
    await db.records.delete('idx:local');
    await expect(new Store(dek).load()).rejects.toThrow('INDEX_MISSING');
  });

  it('detectează un index vechi pus la loc', async () => {
    const dek = await key();
    const s = new Store(dek);
    s.save('tasks', [task('a')], 0); await s.flush();
    const oldIdx = (await db.records.get('idx:local'))!;
    s.save('tasks', [task('b')], 0); await s.flush();
    await db.records.put(oldIdx);
    await expect(new Store(dek).load()).rejects.toThrow('INDEX_ROLLBACK');
  });

  it('serializează scrierile concurente fără să piardă colecții', async () => {
    const dek = await key();
    const s = new Store(dek);
    s.save('tasks', [task('a')], 0);
    const p1 = s.flush();
    s.save('settings', { theme: 'light', name: '', group: '' }, 0);
    const p2 = s.flush();
    await Promise.all([p1, p2]);
    const d = await new Store(dek).load();
    expect(d.tasks).toHaveLength(1);
    expect(d.settings.theme).toBe('light');
  });

  it('o salvare eșuată nu suprascrie una mai nouă', async () => {
    const dek = await key();
    let errors = 0;
    const s = new Store(dek, 'local', () => { errors++; });
    const spy = vi.spyOn(db.records, 'bulkPut').mockImplementationOnce(() => { throw new Error('disc plin'); });
    s.save('tasks', [task('v1')], 0); const p1 = s.flush();
    s.save('tasks', [task('v2')], 0); const p2 = s.flush();
    await Promise.all([p1, p2]); spy.mockRestore();
    s.save('settings', { theme: 'light', name: '', group: '' }, 0);
    expect(await s.flush()).toBe(true);
    expect(errors).toBe(1);
    expect((await new Store(dek).load()).tasks[0].id).toBe('v2');
  });

  it('flush spune când a rămas ceva nescris, iar reîncercarea salvează', async () => {
    const dek = await key();
    const s = new Store(dek);
    vi.spyOn(db.records, 'bulkPut').mockImplementationOnce(() => { throw new Error('disc plin'); });
    s.save('tasks', [task('a')], 0);
    expect(await s.flush()).toBe(false);
    expect(await s.flush()).toBe(true);
    expect((await new Store(dek).load()).tasks).toHaveLength(1);
  });

  it('ștergerea unui cont nu atinge alt cont', async () => {
    const a = new Store(await key(), 'a'), kb = await key(), b = new Store(kb, 'b');
    a.save('tasks', [task('a')], 0); b.save('tasks', [task('b')], 0);
    await a.flush(); await b.flush(); await a.erase('a');
    expect(await db.records.get('idx:a')).toBeUndefined();
    expect((await new Store(kb, 'b').load()).tasks[0].id).toBe('b');
  });
});

describe('două ferestre', () => {
  beforeEach(async () => { await db.records.clear(); await db.meta.clear(); });
  it('a doua fereastră nu strică datele celei dintâi', async () => {
    const dek = await key(); const errs: unknown[] = [];
    const a = new Store(dek); a.save('tasks', [task('0')], 0); await a.flush();
    const b = new Store(dek, 'local', (e) => errs.push(e)); await b.load();
    a.save('tasks', [task('din-a')], 0); await a.flush();
    b.save('tasks', [task('din-b')], 0); await b.flush();
    expect(errs[0]).toBeInstanceOf(StaleError);
    b.save('tasks', [task('din-b2')], 0); expect(await b.flush()).toBe(false); // nu scrie și nici nu pretinde că a scris
    expect((await new Store(dek).load()).tasks[0].id).toBe('din-a'); // și nu apare „datele par modificate”
  });
  it('după ștergere, o salvare întârziată nu mai scrie nimic', async () => {
    const s = new Store(await key(), 'u'); s.save('tasks', [task('x')], 0); await s.flush();
    const gone = s.erase('u'); s.save('kai', { skills: [], quote: null, push: false }, 0); await gone; await s.flush();
    expect(await db.records.count()).toBe(0); expect(await db.meta.get('ctr:u')).toBeUndefined();
  });
  it('dacă ștergerea eșuează, ce ai scris între timp tot se salvează', async () => {
    const dek = await key(), s = new Store(dek, 'u'); s.save('tasks', [task('x')], 0); await s.flush();
    const spy = vi.spyOn(db.records, 'bulkDelete').mockRejectedValueOnce(new Error('blocat'));
    const p = s.erase('u'); s.save('tasks', [task('y')], 0);
    await expect(p).rejects.toThrow(); spy.mockRestore();
    expect(await s.flush()).toBe(true);
    expect((await new Store(dek, 'u').load()).tasks[0].id).toBe('y');
  });
  it('o scriere eșuată pleacă împreună cu următoarea: datele și starea sincronizării nu se despart', async () => {
    const dek = await key(), s = new Store(dek, 'sy'); s.save('tasks', [task('vechi')], 0); await s.flush();
    const spy = vi.spyOn(db.records, 'bulkPut').mockRejectedValueOnce(new Error('plin'));
    s.save('tasks', [task('nou')], 0); s.saveSync({ rev: { tasks: 1 }, base: {} }); const a = s.flush();
    s.saveSync({ rev: { tasks: 2 }, base: {} }); const b = s.flush();
    await a; await b; spy.mockRestore();
    const t = new Store(dek, 'sy'); expect((await t.load()).tasks[0].id).toBe('nou'); expect(t.sync.rev.tasks).toBe(2);
  });
  it('după date stricate se poate lua de la capăt', async () => {
    const dek = await key();
    const s = new Store(dek, 'u'); s.save('tasks', [task('x')], 0); await s.flush();
    await db.meta.put({ key: 'ctr:u', value: 9 });
    await expect(new Store(dek, 'u').load()).rejects.toBeInstanceOf(IntegrityError);
    await Store.reset('u');
    const n = new Store(await key(), 'u'); await n.load(); expect(n.isNew).toBe(true);
  });
});
