// Starea aplicației, salvată criptat. Fiecare colecție e o înregistrare separată cu id aleator.
// Indexul (și el criptat) e și MANIFEST: pentru fiecare colecție ține id-ul și versiunea așteptată,
// iar el însuși e sigilat cu un contor monoton din `meta`. La încărcare, orice înregistrare lipsă,
// mai veche sau înlocuită e refuzată (ARCHITECTURE §10). Limita cunoscută: o restaurare a ÎNTREGII
// baze la o stare mai veche nu se poate detecta local; ancora externă vine cu sincronizarea (etapa 3).
import { db } from './db';
import { open, seal, type SealedRecord } from './crypto/records';
import type { Expense } from '../domain/money';
import type { Body, Meal } from '../domain/nutrition';
import { LEARN0, type LearnState } from '../domain/spanish';
import type { Skill } from '../domain/learn';
import type { Quote } from '../domain/quotes';
import type { SyncState } from './sync';

export type Tier = 0 | 1 | 2 | 3;
export interface Task {
  id: string; title: string; course?: string; tier: Tier; due: number; est: number;
  done?: number; snoozedUntil?: number; source: 'moodle' | 'manual'; moodle?: { mod: 'assign' | 'quiz'; id: number };
  /** Evenimentul din calendarul Moodle (importul automat). */
  ev?: string;
}
/** `url` = linkul de export al calendarului ASE; `seen` = evenimentele deja importate. */
export interface Moodle { url: string; seen: string[] }
export interface Settings { theme: 'dark' | 'light'; name: string; group: string }
export interface Money { expenses: Expense[]; budget: number }
export interface Food { meals: Meal[]; body: Body | null; weights: { at: number; kg: number }[]; plan: string }
export interface Kai { skills: Skill[]; quote: { day: string; q: Quote } | null; push: boolean }
export interface AppData { tasks: Task[]; settings: Settings; money: Money; food: Food; learn: LearnState; kai: Kai; moodle: Moodle }

export const EMPTY: AppData = {
  tasks: [],
  settings: { theme: 'dark', name: '', group: '' },
  money: { expenses: [], budget: 0 },
  food: { meals: [], body: null, weights: [], plan: 'std' },
  learn: LEARN0,
  kai: { skills: [], quote: null, push: false },
  moodle: { url: '', seen: [] },
};
/** Chei de colecție: fiecare e o înregistrare criptată separată (o modificare la bani nu rescrie temele). */
export const KEYS = Object.keys(EMPTY) as (keyof AppData)[];
/** `sync` stă lângă date, dar nu e trimis nicăieri: spune ce versiune a fiecărei colecții am văzut pe server. */
type Stored = AppData & { sync: SyncState };
type Key = keyof Stored;
type Manifest = Partial<Record<Key, { id: string; ver: number }>>;

const randId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Altă fereastră a salvat după ce am încărcat noi datele. */
export class StaleError extends Error {}
export class IntegrityError extends Error {}

export class Store {
  private dek: CryptoKey;
  readonly uid: string;
  private man: Manifest = {};
  private ctr = 0;
  private dirty: Partial<Stored> = {};
  sync: SyncState = { rev: {}, base: {} };
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<void> = Promise.resolve();
  private INDEX_ID: string;
  private CTR_KEY: string;
  private gen: Partial<Record<Key, number>> = {};
  private retry: ReturnType<typeof setTimeout> | undefined;
  private fails = 0;
  onError: (e: unknown) => void;
  /** true dacă acest cont nu avea încă date pe dispozitiv. */
  isNew = false;
  /** `ns` = id-ul contului: fiecare cont are indexul și contorul lui. */
  constructor(dek: CryptoKey, ns = 'local', onError: (e: unknown) => void = () => {}) { this.dek = dek; this.uid = ns; this.INDEX_ID = `idx:${ns}`; this.CTR_KEY = `ctr:${ns}`; this.onError = onError; }
  private stale = false;
  private closed = false; // după ștergere nu mai scriem nimic
  /** true dacă există modificări încă nescrise pe disc. */
  get isStale() { return this.stale; }
  get pending() { return Object.keys(this.dirty).length > 0; }

  async load(): Promise<AppData> {
    const [ctrRow, idx] = await Promise.all([db.meta.get(this.CTR_KEY), db.records.get(this.INDEX_ID)]);
    const ctr = typeof ctrRow?.value === 'number' ? ctrRow.value : 0;
    const data: AppData = structuredClone(EMPTY);
    if (!idx) {
      if (ctr) throw new IntegrityError('INDEX_MISSING');
      this.isNew = true;
      return data;
    }
    if (idx.ver !== ctr) throw new IntegrityError('INDEX_ROLLBACK');
    let man: Manifest;
    try { man = await open<Manifest>(this.dek, idx, 'index'); } catch { throw new IntegrityError('INDEX_TAMPERED'); }
    for (const k of [...KEYS, 'sync'] as Key[]) {
      const e = man[k];
      if (!e) continue;
      const rec = await db.records.get(e.id);
      if (!rec || rec.ver !== e.ver) throw new IntegrityError(`RECORD_${rec ? 'ROLLBACK' : 'MISSING'}`);
      let v: unknown;
      try { v = await open(this.dek, rec, k); } catch { throw new IntegrityError('RECORD_TAMPERED'); }
      if (k === 'sync') { this.sync = v as SyncState; continue; }
      const def = EMPTY[k];
      (data as unknown as Record<string, unknown>)[k] = def && typeof def === 'object' && !Array.isArray(def) ? { ...def, ...(v as object) } : v;
    }
    this.man = man; this.ctr = ctr;
    return data;
  }

  /** Marchează o colecție de salvat; scrierile se adună și pleacă împreună după `delay` ms. */
  save<K extends Key>(k: K, value: Stored[K], delay = 400): void {
    this.dirty[k] = value;
    this.gen[k] = (this.gen[k] ?? 0) + 1;
    if (this.closed) return; // în timpul ștergerii doar ținem minte, în caz că ștergerea eșuează
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, delay);
  }

  /** Ține minte ce s-a sincronizat. Pleacă în aceeași scriere cu datele salvate chiar înainte, ca să nu rămână desperecheate. */
  saveSync(s: SyncState): void { this.sync = s; this.save('sync', s); }

  /**
   * Scrie imediat tot ce e în așteptare. Scrierile sunt serializate. Întoarce false dacă a rămas ceva nescris.
   * La eșec, o cheie revine în coadă doar dacă între timp n-a apărut o versiune mai nouă (generația e aceeași),
   * ca o scriere veche eșuată să nu poată suprascrie una mai nouă. Reîncercare automată: 2 s, 10 s, 60 s.
   */
  flush(): Promise<boolean> {
    clearTimeout(this.timer); clearTimeout(this.retry);
    if (this.closed) return Promise.resolve(true);
    // Luăm lotul abia când îi vine rândul: ce n-a reușit înainte e deja înapoi în coadă și pleacă împreună cu ce e nou
    // (altfel starea sincronizării ar putea ajunge pe disc fără datele ei).
    this.queue = this.queue.then(async () => {
      if (this.closed) return;
      const batch = this.dirty, gens = { ...this.gen };
      this.dirty = {};
      if (this.stale || !Object.keys(batch).length) return; // ce s-a scris aici după altă fereastră nu e salvat și nu pretindem că e
      try { await this.write(batch); this.fails = 0; } catch (e) {
        if (e instanceof StaleError) { this.stale = true; this.dirty = {}; this.onError(e); return; } // altă fereastră a salvat între timp
        for (const k of Object.keys(batch) as Key[]) {
          if (!(k in this.dirty) && this.gen[k] === gens[k]) (this.dirty as Record<string, unknown>)[k] = batch[k];
        }
        this.fails++;
        this.retry = setTimeout(() => { void this.flush(); }, [2000, 10000, 60000][Math.min(2, this.fails - 1)]);
        this.onError(e);
      }
    });
    return this.queue.then(() => !this.stale && !this.pending);
  }

  /** Șterge doar înregistrările acestui cont (alte conturi de pe dispozitiv rămân intacte), plus cheia lui. */
  async erase(userId: string): Promise<void> {
    clearTimeout(this.timer); clearTimeout(this.retry);
    this.closed = true;
    await this.queue.catch(() => {});
    clearTimeout(this.retry);
    const ids = [...Object.values(this.man).map((e) => e!.id), this.INDEX_ID];
    await db.transaction('rw', db.records, db.meta, async () => {
      await db.records.bulkDelete(ids);
      await db.meta.bulkDelete([this.CTR_KEY, `dek:${userId}`]);
    }).catch((e) => { this.closed = false; if (this.pending) this.timer = setTimeout(() => { void this.flush(); }, 0); throw e; }); // ștergerea a eșuat: datele rămân și se salvează mai departe
    this.dirty = {}; this.man = {}; this.ctr = 0; this.sync = { rev: {}, base: {} };
  }

  /** Ieșirea din „datele par modificate”: uită indexul, contorul și cheia contului, ca să poată începe de la zero. */
  static async reset(userId: string): Promise<void> {
    const s = new Store(null as unknown as CryptoKey, userId);
    await db.transaction('rw', db.records, db.meta, async () => {
      await db.records.delete(s.INDEX_ID);
      await db.meta.bulkDelete([s.CTR_KEY, `dek:${userId}`]);
    });
  }

  private async write(batch: Partial<Stored>): Promise<void> {
    // Criptăm întâi (WebCrypto e asincron și ar închide tranzacția IndexedDB), apoi scriem atomic.
    const man: Manifest = { ...this.man };
    const recs: SealedRecord[] = [];
    for (const k of Object.keys(batch) as Key[]) {
      const prev = man[k] ?? { id: randId(), ver: 0 };
      const ver = prev.ver + 1;
      recs.push(await seal(this.dek, prev.id, k, ver, batch[k]));
      man[k] = { id: prev.id, ver };
    }
    const ctr = this.ctr + 1;
    recs.push(await seal(this.dek, this.INDEX_ID, 'index', ctr, man));
    await db.transaction('rw', db.records, db.meta, async () => {
      // Verificat în aceeași tranzacție: dacă altă fereastră a scris, nu suprascriem indexul ei.
      const cur = await db.meta.get(this.CTR_KEY);
      if ((typeof cur?.value === 'number' ? cur.value : 0) !== this.ctr) throw new StaleError();
      await db.records.bulkPut(recs);
      await db.meta.put({ key: this.CTR_KEY, value: ctr });
    });
    this.man = man; this.ctr = ctr;
  }
}
