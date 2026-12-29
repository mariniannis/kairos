// Îmbinarea în trei căi a modificărilor făcute pe două dispozitive. `base` = ultima versiune comună (de la server).
// Ce s-a schimbat doar într-un loc se păstrează; ștergerile se văd prin comparația cu `base`, fără „pietre de mormânt”.
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  // `undefined` nu trece prin JSON, deci {x: undefined} e același lucru cu {}.
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

/** Cum recunoaștem același element într-o listă; '' = lista nu se poate îmbina element cu element. */
const keyOf = (x: unknown): string => (typeof x === 'string' || typeof x === 'number' ? `${typeof x}:${x}`
  : isObj(x) ? (typeof x.id === 'string' ? `id:${x.id}` : typeof x.at === 'number' ? `at:${x.at}` : '') : '');
function keyed(l: unknown[]): Map<string, unknown> | null {
  const m = new Map<string, unknown>();
  for (const x of l) {
    let k = keyOf(x);
    if (!k) return null;
    // Același id de două ori e aceeași temă (rămâne prima); două cântăriri din aceeași clipă sunt două intrări.
    if (m.has(k)) { if (!k.startsWith('at:')) continue; while (m.has(k)) k += '+'; }
    m.set(k, x);
  }
  return m;
}
const ATOMIC = new Set(['plan', 'answers', 'items', 'body', 'quote', 'moodle', 'days']); // n-au sens jumătate de aici, jumătate de acolo
const COUNTERS = new Set(['xp']);

/**
 * `first`: dispozitivul se leagă acum la cont, deci la conflict câștigă serverul (aici sunt doar valori implicite).
 * Altfel câștigă ce ai schimbat pe dispozitivul acesta. Un element șters într-un loc și modificat în altul rămâne.
 */
export function merge3(base: unknown, mine: unknown, theirs: unknown, first = false, key = ''): unknown {
  // Și pentru XP: dacă răspunsul la o trimitere reușită s-a pierdut pe drum, aceeași valoare nu se adună de două ori.
  if (same(mine, theirs)) return mine;
  if (same(base, theirs)) return mine;
  if (same(base, mine)) return theirs;
  // Profilul corporal șters într-un loc înseamnă acord retras: revine doar dacă în celălalt ai fost de acord din nou, după aceea.
  if (key === 'body' && isObj(base) && (mine === null || theirs === null)) {
    const left = (mine ?? theirs) as Obj;
    return Number(left.consent ?? 0) > Number(base.consent ?? 0) ? left : null;
  }
  if (COUNTERS.has(key) && typeof mine === 'number' && typeof theirs === 'number') return Math.max(0, mine + theirs - (typeof base === 'number' ? base : 0));
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const scalars = [...mine, ...theirs].every((x) => typeof x !== 'object');
    const b = keyed(Array.isArray(base) ? base : []), m = keyed(mine), t = keyed(theirs);
    if (b && m && t && (scalars ? key !== 'days' || typeof [...mine, ...theirs][0] === 'string' : true)) {
      const out: unknown[] = [];
      for (const k of new Set([...t.keys(), ...m.keys()])) {
        const v = pick(b.get(k), m.get(k), t.get(k), first, '');
        if (v !== undefined) out.push(v);
      }
      return scalars && out.every((x) => typeof x === 'number' || typeof x === 'string') ? out.sort((x, y) => (x! < y! ? -1 : x! > y! ? 1 : 0)) : out;
    }
    return first ? theirs : mine;
  }
  if (isObj(mine) && isObj(theirs) && !ATOMIC.has(key)) {
    // Un card de învățat e o stare calculată întreagă: păstrăm repetarea cea mai recentă.
    if (typeof mine.last === 'number' && typeof theirs.last === 'number') return mine.last >= theirs.last ? mine : theirs;
    const b = isObj(base) ? base : {}, out: Obj = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = pick(b[k], mine[k], theirs[k], first, k);
      if (v !== undefined) out[k] = v;
    }
    if (out.body === null && [b, mine, theirs].some((o) => isObj(o.body))) out.weights = []; // cântăririle pleacă odată cu profilul
    return out;
  }
  return first ? theirs : mine;
}
function pick(b: unknown, m: unknown, t: unknown, first: boolean, key: string): unknown {
  if (m === undefined || t === undefined) {
    const left = m ?? t;
    return b !== undefined && same(b, left) ? undefined : left; // neatins de cealaltă parte: ștergerea câștigă
  }
  return merge3(b, m, t, first, key);
}
