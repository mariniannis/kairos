// Sincronizarea între dispozitive: fiecare colecție e un document pe server, cu număr de versiune.
// Scrierea reușește doar peste versiunea pe care am văzut-o; altfel aducem noua versiune și îmbinăm.
import { EMPTY, KEYS, type AppData } from './store';
import { merge3, same } from './merge';

export type Key = keyof AppData;
/** `sent` = ce am trimis și încă nu ni s-a confirmat; ajută dacă răspunsul se pierde pe drum. */
export interface SyncState { rev: Partial<Record<Key, number>>; base: Partial<AppData>; sent?: Partial<AppData> }
export const SYNC0: SyncState = { rev: {}, base: {} };
export interface Doc { k: string; rev: number; data: unknown }
export interface Remote {
  /** Doar versiunile, ca să nu descărcăm ce avem deja. */
  revs(): Promise<{ k: string; rev: number }[]>;
  pull(keys: string[]): Promise<Doc[]>;
  /** Noua versiune sau null dacă altcineva a scris între timp. */
  put(k: string, base: number, data: unknown): Promise<number | null>;
}
export interface Local {
  get(): AppData;
  /** Aplică o îmbinare peste starea curentă și abia apoi ține minte noul `state` (în aceeași salvare). */
  apply(f: (d: AppData) => AppData, state: SyncState): void;
}

/** Ce vine de pe server trece prin forma așteptată: un câmp lipsă primește valoarea implicită, un tip greșit e refuzat. */
export function shape<K extends Key>(k: K, v: unknown): AppData[K] | null {
  const def = EMPTY[k] as unknown;
  if (Array.isArray(def)) return Array.isArray(v) ? (v as AppData[K]) : null;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = { ...(def as object), ...v } as Record<string, unknown>;
  for (const [f, d] of Object.entries(def as object)) {
    if (d !== null && (typeof out[f] !== typeof d || Array.isArray(out[f]) !== Array.isArray(d))) return null;
  }
  return out as unknown as AppData[K];
}

/** Postgres refuză caracterul nul și jumătățile de emoji (un text tăiat la mijloc): le scoatem înainte să plece. */
function clean(v: unknown): unknown {
  // eslint-disable-next-line no-control-regex
  if (typeof v === 'string') return v.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]|\u0000/g, (m) => (m.length === 2 ? m : ''));
  if (Array.isArray(v)) return v.map(clean);
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), clean(x)])) : v;
}
/** Forma trimisă. Notificările pornite țin de dispozitiv, nu de cont. */
export function outgoing<K extends Key>(k: K, v: AppData[K]): AppData[K] {
  const c = clean(v) as AppData[K];
  return k === 'kai' ? { ...c, push: false } : c;
}

/** O rundă completă: aduce, îmbină, trimite. Întoarce starea nouă; aruncă dacă serverul nu răspunde. */
export async function syncOnce(remote: Remote, local: Local, state: SyncState, alive: () => boolean = () => true): Promise<SyncState> {
  let st = state;
  for (let round = 0; round < 5; round++) {
    const revs = await remote.revs();
    if (!alive()) return st;
    const changed = revs.filter((r) => (KEYS as string[]).includes(r.k) && r.rev !== (st.rev[r.k as Key] ?? 0)).map((r) => r.k);
    if (changed.length) {
      const docs = await remote.pull(changed), was = st;
      if (!alive()) return st;
      const got = docs.flatMap((d) => { const k = d.k as Key, v = shape(k, d.data); if (v === null) return [];
        // Serverul are exact ce am trimis noi: deci răspunsul s-a pierdut, nu e modificarea altcuiva.
        const mine = was.sent && k in was.sent && same(v, was.sent[k]);
        return [{ k, rev: d.rev, v: outgoing(k, v), base: mine ? v : was.base[k] ?? EMPTY[k], first: !mine && !was.rev[k] }]; });
      if (got.length < docs.length) throw new Error('SHAPE'); // date de la o versiune mai nouă a aplicației: nu le stricăm
      const next: SyncState = { rev: { ...st.rev }, base: { ...st.base }, sent: { ...st.sent } };
      for (const g of got) { next.rev[g.k] = g.rev; (next.base as Record<string, unknown>)[g.k] = g.v; delete next.sent![g.k]; }
      st = next;
      local.apply((d) => got.reduce((acc, g) => ({ ...acc, [g.k]: merge3(g.base, acc[g.k], g.v, g.first) }), d), st);
      await Promise.resolve();
    }
    const now = local.get();
    let conflict = false, failed: unknown = null;
    for (const k of KEYS) {
      // „Am importat tema” nu pleacă înaintea temei: celălalt dispozitiv ar crede că a fost ștearsă.
      if (k === 'moodle' && (failed || conflict)) continue;
      const rev = st.rev[k] ?? 0;
      const out = outgoing(k, now[k]);
      if (same(out, rev ? st.base[k] : EMPTY[k])) continue;
      st = { ...st, sent: { ...st.sent, [k]: out } };
      local.apply((d) => d, st);
      let r: number | null;
      try { r = await remote.put(k, rev, out); } catch (e) { failed ??= e; if (!alive()) return st; continue; } // o colecție refuzată nu le ține pe loc pe celelalte
      if (!alive()) return st;
      if (r === null) { conflict = true; continue; }
      const sent = { ...st.sent }; delete sent[k];
      st = { rev: { ...st.rev, [k]: r }, base: { ...st.base, [k]: out }, sent };
      local.apply((d) => d, st);
    }
    if (failed) throw failed;
    if (!conflict) return st;
  }
  throw new Error('BUSY');
}
