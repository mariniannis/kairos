import { describe, expect, it } from 'vitest';
import { EMPTY, type AppData, type Task } from './store';
import { merge3, same } from './merge';
import { SYNC0, syncOnce, type Remote, type SyncState } from './sync';

const task = (id: string, o: Partial<Task> = {}): Task => ({ id, title: id, tier: 0, due: 1, est: 30, source: 'manual', ...o });
const ids = (x: unknown) => (x as { id: string }[]).map((t) => t.id).sort();

describe('merge3', () => {
  it('un profil corporal șters (acord retras) nu revine de pe alt dispozitiv', () => {
    const base = { body: { weight: 70, consent: 5 }, weights: [{ at: 1, kg: 70 }], meals: [] };
    const edited = { ...base, body: { weight: 71, consent: 5 }, weights: [{ at: 1, kg: 70 }, { at: 2, kg: 71 }] };
    const gone = { ...base, body: null, weights: [] };
    expect(merge3(base, edited, gone)).toEqual(gone);
    expect(merge3(base, gone, edited)).toEqual(gone);
    expect(merge3(undefined, edited, gone, true)).toEqual(gone); // dispozitiv legat acum
    const again = { ...edited, body: { weight: 71, consent: 9 } };
    expect(merge3(base, again, gone)).toMatchObject({ body: { consent: 9 } });
  });
  it('păstrează adăugările din ambele părți și respectă ștergerile', () => {
    const base = [task('a'), task('b'), task('c')];
    expect(ids(merge3(base, [task('a'), task('b'), task('x')], [task('a'), task('c'), task('y')]))).toEqual(['a', 'x', 'y']);
  });
  it('ce ai modificat într-un loc nu dispare pentru că l-ai șters în altul', () => {
    expect(merge3([task('a')], [], [task('a', { done: 5 })])).toEqual([task('a', { done: 5 })]);
  });
  it('îmbină câmpuri diferite ale aceleiași teme', () => {
    expect(merge3([task('a')], [task('a', { done: 5 })], [task('a', { est: 90 })])).toEqual([task('a', { done: 5, est: 90 })]);
  });
  it('debifarea trece și ea', () => {
    expect(merge3([task('a', { done: 5 })], [task('a')], [task('a', { done: 5, est: 60 })])).toEqual([task('a', { est: 60 })]);
  });
  it('XP-ul câștigat pe două dispozitive se adună, cardul păstrează ultima repetare', () => {
    const c = (last: number, reps: number) => ({ s: 1, d: 5, due: 1, last, reps, lapses: 0 });
    const b = { ...EMPTY.learn, xp: 10, cards: { a: c(1, 1) }, days: ['2026-12-01'] };
    const m = merge3(b, { ...b, xp: 30, cards: { a: c(9, 2) }, days: ['2026-12-01', '2026-12-03'] }, { ...b, xp: 15, cards: { a: c(5, 3), z: c(2, 1) }, days: ['2026-12-01', '2026-12-02'] });
    expect(m).toMatchObject({ xp: 35, cards: { a: c(9, 2), z: c(2, 1) }, days: ['2026-12-01', '2026-12-02', '2026-12-03'] });
  });
  it('la prima legare câștigă contul, nu valorile implicite', () => {
    expect(merge3(EMPTY.settings, { ...EMPTY.settings, name: 'rozi' }, { theme: 'light', name: 'Rozi', group: '' }, true)).toEqual({ theme: 'light', name: 'Rozi', group: '' });
  });
  it('un id dublat nu șterge ce e nou în cealaltă parte', () => {
    expect(ids(merge3([task('a')], [task('a'), task('a')], [task('a', { est: 5 }), task('EXAMEN')]))).toEqual(['EXAMEN', 'a']);
  });
  it('zilele de reminder nu se amestecă', () => {
    const s = (days: number[], time = '19:00') => [{ id: 's', days, time }];
    expect(merge3(s([1, 2]), s([1, 3]), s([5], '20:00'))).toEqual(s([1, 3], '20:00'));
  });
});

function server() {
  const docs = new Map<string, { rev: number; json: string }>();
  let onPut: (() => void) | null = null;
  const remote: Remote = {
    revs: async () => [...docs].map(([k, d]) => ({ k, rev: d.rev })),
    pull: async (ks) => ks.map((k) => ({ k, rev: docs.get(k)!.rev, data: JSON.parse(docs.get(k)!.json) })),
    put: async (k, base, data) => {
      onPut?.();
      const cur = docs.get(k)?.rev ?? 0;
      if (cur !== base) return null;
      docs.set(k, { rev: cur + 1, json: JSON.stringify(data) });
      return cur + 1;
    },
  };
  return { docs, remote, hook: (f: (() => void) | null) => { onPut = f; } };
}
function device(remote: Remote) {
  const d = { data: structuredClone(EMPTY) as AppData, st: SYNC0 as SyncState, sync: async () => { d.st = await syncOnce(remote, { get: () => d.data, apply: (f, st) => { d.data = f(d.data); d.st = st; } }, d.st); } };
  return d;
}

describe('syncOnce', () => {
  it('ce scrii pe PC apare pe iPhone, iar ștergerea se întoarce', async () => {
    const s = server(), pc = device(s.remote), phone = device(s.remote);
    pc.data = { ...pc.data, tasks: [task('a'), task('b')] }; await pc.sync(); await phone.sync();
    expect(ids(phone.data.tasks)).toEqual(['a', 'b']);
    phone.data = { ...phone.data, tasks: phone.data.tasks.filter((t) => t.id !== 'a') }; await phone.sync(); await pc.sync();
    expect(ids(pc.data.tasks)).toEqual(['b']);
  });
  it('nu trimite nimic dacă nimic nu s-a schimbat', async () => {
    const s = server(), pc = device(s.remote);
    pc.data = { ...pc.data, tasks: [task('a')] }; await pc.sync();
    let puts = 0; s.hook(() => { puts++; }); await pc.sync();
    expect(puts).toBe(0);
  });
  it('un câmp necunoscut sau un tip greșit de pe server nu strică datele de aici', async () => {
    const s = server(), pc = device(s.remote);
    pc.data = { ...pc.data, tasks: [task('a')] };
    s.docs.set('tasks', { rev: 3, json: '{"hopa":1}' });
    await expect(pc.sync()).rejects.toThrow('SHAPE');
    expect(ids(pc.data.tasks)).toEqual(['a']); expect(s.docs.get('tasks')!.rev).toBe(3);
  });
  it('răspuns pierdut după trimitere: ce schimbi apoi nu se întoarce', async () => {
    const s = server(), pc = device(s.remote); pc.data = { ...pc.data, tasks: [task('a')], learn: { ...pc.data.learn, xp: 10 } }; await pc.sync();
    const put = s.remote.put; s.remote.put = async (...a) => { await put(...a); throw new Error('net'); };
    pc.data = { ...pc.data, tasks: [task('a', { done: 1 }), task('n')], learn: { ...pc.data.learn, xp: 20 } }; await expect(pc.sync()).rejects.toThrow('net');
    s.remote.put = put;
    pc.data = { ...pc.data, tasks: [task('a')], learn: { ...pc.data.learn, xp: 30 } }; await pc.sync();
    expect(pc.data.tasks).toEqual([task('a')]); expect(pc.data.learn.xp).toBe(30);
    expect(JSON.parse(s.docs.get('tasks')!.json)).toEqual([task('a')]);
  });
  it('o colecție refuzată nu le blochează pe celelalte, iar textul stricat e curățat', async () => {
    const s = server(), pc = device(s.remote), put = s.remote.put;
    s.remote.put = (k, b, d) => (k === 'tasks' ? Promise.reject(new Error('refuzat')) : put(k, b, d));
    pc.data = { ...pc.data, tasks: [task('a')], settings: { ...pc.data.settings, name: 'Ro\uD83D\u0000zi 🎸' } };
    await expect(pc.sync()).rejects.toThrow('refuzat');
    expect(JSON.parse(s.docs.get('settings')!.json).name).toBe('Rozi 🎸');
  });
  it('lista importată nu pleacă fără temele ei', async () => {
    const s = server(), pc = device(s.remote), put = s.remote.put;
    s.remote.put = (k, b, d) => (k === 'tasks' ? Promise.reject(new Error('net')) : put(k, b, d));
    pc.data = { ...pc.data, tasks: [task('mdl-1', { ev: '1' })], moodle: { url: 'u', seen: ['1'] } };
    await expect(pc.sync()).rejects.toThrow('net'); expect(s.docs.has('moodle')).toBe(false);
    s.remote.put = put; await pc.sync(); expect(s.docs.has('moodle')).toBe(true);
  });
  it('notificările pornite rămân treaba fiecărui dispozitiv', async () => {
    const s = server(), pc = device(s.remote), phone = device(s.remote);
    phone.data = { ...phone.data, kai: { ...phone.data.kai, push: true } }; await phone.sync(); await pc.sync();
    pc.data = { ...pc.data, kai: { ...pc.data.kai, quote: { day: 'x', q: { text: 't', author: 'a', source: '' } } } }; await pc.sync(); await phone.sync();
    expect([pc.data.kai.push, phone.data.kai.push, phone.data.kai.quote?.day]).toEqual([false, true, 'x']);
  });
  it('trei dispozitive cu modificări la întâmplare ajung la aceeași stare și nu pierd nicio adăugare', async () => {
    let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let run = 0; run < 60; run++) {
      const s = server(), ds = [0, 1, 2].map(() => device(s.remote)), added = new Set<string>(), removed = new Set<string>();
      let n = 0;
      const act = (d: ReturnType<typeof device>) => {
        const a = rnd(5), ts = d.data.tasks;
        if (a < 2) { const id = `t${run}-${n++}`; added.add(id); d.data = { ...d.data, tasks: [...ts, task(id)] }; }
        else if (a === 2 && ts.length) { const id = ts[rnd(ts.length)].id; removed.add(id); d.data = { ...d.data, tasks: ts.filter((t) => t.id !== id) }; }
        else if (a === 3 && ts.length) { const id = ts[rnd(ts.length)].id; d.data = { ...d.data, tasks: ts.map((t) => (t.id === id ? { ...t, est: rnd(100) } : t)) }; }
        else d.data = { ...d.data, learn: { ...d.data.learn, xp: d.data.learn.xp + 5 + 2 ** (n++ % 20) } };
      };
      let xp = 0; const act2 = (d: ReturnType<typeof device>) => { const b = d.data.learn.xp; act(d); xp += d.data.learn.xp - b; };
      for (let i = 0; i < 25; i++) {
        act2(ds[rnd(3)]);
        if (rnd(3) === 0) {
          const k = rnd(3); let once = true;
          s.hook(() => { if (once) { once = false; const o = s.docs.get('tasks'); if (o) o.rev++; } }); // altcineva scrie chiar acum
          await ds[k].sync(); s.hook(null);
        }
      }
      for (let i = 0; i < 2; i++) for (const d of ds) await d.sync();
      for (const d of ds) { expect(ids(d.data.tasks)).toEqual(ids(ds[0].data.tasks)); expect(d.data.learn.xp).toBe(xp); }
      expect(same(ds[1].data.tasks.toSorted((a, b) => (a.id < b.id ? -1 : 1)), ds[2].data.tasks.toSorted((a, b) => (a.id < b.id ? -1 : 1)))).toBe(true);
      for (const id of added) if (!removed.has(id)) expect(ids(ds[0].data.tasks)).toContain(id);
    }
  });
});
