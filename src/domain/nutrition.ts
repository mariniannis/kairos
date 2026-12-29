import { FOODS } from './foods';
import { strip } from './time';

export type Slot = 'mic' | 'pranz' | 'gustare' | 'cina';
export const SLOTS: [Slot, string][] = [['mic', 'Mic dejun'], ['pranz', 'Prânz'], ['gustare', 'Gustare'], ['cina', 'Cină']];
/** Un aliment care nu e în baza noastră (din poză sau adăugat manual): valori la 100 g. `whole` = porție întreagă, fără gramaj. */
export interface Custom { n: string; k: number; p: number; c: number; f: number; fi: number; whole?: boolean }
export interface MealItem { k: string; g: number; d?: Custom }
export const itemName = (it: MealItem) => it.d?.n ?? FOODS[it.k]?.n ?? 'Aliment';
export const itemKcal = (it: MealItem) => ((it.d ?? FOODS[it.k])?.k ?? 0) * it.g / 100;
export interface Meal { id: string; at: number; slot: Slot; name: string; items: MealItem[] }
export type Goal = 'slabeste' | 'mentine' | 'masa';
export interface Body { sex: 'm' | 'f'; age: number; height: number; weight: number; activity: number; goal: Goal; noNumbers: boolean; /** Când ai fost de acord cu păstrarea datelor despre corp (GDPR art. 9). */ consent?: number }
export interface Macros { k: number; p: number; c: number; f: number; fi: number }

export const slotFor = (h: number): Slot => (h < 11 ? 'mic' : h < 16 ? 'pranz' : h < 18 ? 'gustare' : 'cina');

export function nut(items: MealItem[]): Macros {
  return items.reduce((a, it) => {
    const d = it.d ?? FOODS[it.k]; if (!d) return a;
    const q = it.g / 100;
    return { k: a.k + d.k * q, p: a.p + d.p * q, c: a.c + d.c * q, f: a.f + d.f * q, fi: a.fi + d.fi * q };
  }, { k: 0, p: 0, c: 0, f: 0, fi: 0 });
}

const SHAORMA: MealItem[] = [{ k: 'lipie', g: 100 }, { k: 'puiS', g: 150 }, { k: 'cartofi', g: 90 }, { k: 'sosU', g: 50 }, { k: 'legume', g: 40 }];
const WORDS: Record<string, number> = { o: 1, un: 1, una: 1, unu: 1, doua: 2, doi: 2, trei: 3, patru: 4, cinci: 5 };

function match(seg: string): string | null {
  let best: string | null = null, bl = 0;
  for (const k of Object.keys(FOODS)) { const m = seg.match(FOODS[k].re); if (m && m[0].length > bl) { best = k; bl = m[0].length; } }
  if (!best && /\bfeli[ei]\b/.test(seg)) best = 'paine';
  return best;
}

/** „2 ouă și o felie de pâine”, „shaorma fără sos”, „150 g orez cu pui” → alimente cu gramaj. */
export function parseFood(text: string): { items: MealItem[]; unknown: string[] } {
  const low = strip(text).slice(0, 160).replace(/\d+(?:[.,]\d+)?\s*%/g, ' ').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d+)\s+(\d+)\s*\/\s*([1-9]\d*)/g, (_, n, a, b) => (+n + a / b).toFixed(2))
    .replace(/\b(doi|doua|trei|patru|cinci)\s+(?=(?:de\s+)?(?:kg|kil|kile|kilograme|l|litri)\b)/g, (_, w: string) => `${WORDS[w]} `)
    .replace(/(\d+)\s*\/\s*([1-9]\d*)/g, (_, a, b) => (a / b).toFixed(2)).replace(/\bjumatate de (kg|kil|litru|l)\b/g, '0.5 $1').replace(/\bun sfert de (kg|kil|litru|l)\b/g, '0.25 $1').replace(/\btrei sferturi de\b/g, '0.75').replace(/\b(?:un )?sfert de\b/g, '0.25').replace(/\bun (kg|kil|kilogram|litru)\b/g, '1 $1')
    .replace(/(\d+(?:\.\d+)?|\b(?:o|un|una|doi|doua|trei|patru|cinci))\s*(?:(kg|kil|kile|kilograme|l|litru|litri)\s+si jumatate\b|([a-z]+)\s+si jumatate\b(?=\s*(?:$|,|\+|si\b|cu\b)))/g, (_, n: string, u?: string, food?: string) => `${(WORDS[n] ?? +n) + 0.5} ${u ?? food}`); // virgula zecimală nu desparte alimente
  const items: MealItem[] = []; const unknown: string[] = []; const removed = new Set<string>();
  for (let seg of low.split(/,|\bsi\b|\bplus\b|\+|\bcu\b/)) {
    seg = seg.trim(); if (!seg) continue;
    const fm = seg.match(/\bfara\s+([a-z]+(?:\s+de\s+[a-z]+)?)/);
    if (fm) {
      if (/^(sos|maio|ustu|mujd)/.test(fm[1])) { removed.add('sosU'); removed.add('sosI'); } else { const k = match(fm[1]); if (k) removed.add(k); }
      seg = seg.replace(fm[0], ' ').trim(); if (!seg) continue;
    }
    if (/\bshaorma\b/.test(seg)) { items.push(...SHAORMA.map((x) => ({ ...x }))); continue; }
    const key = match(seg);
    if (!key) { const w = seg.replace(/\b(o|un|una|doua|doi|trei|de|la|am|mancat|baut|felie|felii|g|gr|grame|kg|kil|kile|kilogram|kilograme|l|litru|litri)\b|\d+/g, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); if (w) unknown.push(w); continue; }
    const gm = seg.match(/(\d+(?:[.,]\d+)?)\s*(?:de\s+)?(g|gr|grame|ml)\b/);
    const km = seg.match(/(\d+(?:\.\d+)?)\s*(?:de\s+)?(?:kg|kil|kile|kilogram|kilograme|l|litru|litri)\b/);
    let g: number;
    if (km) g = parseFloat(km[1]) * 1000;
    else if (gm) g = parseFloat(gm[1].replace(',', '.'));
    else {
      const nm = seg.match(/\b(\d+(?:[.,]\d+)?)\b/), wm = seg.match(/\b(o|un|una|unu|doua|doi|trei|patru|cinci)\b/);
      const n = /\bjumatate\b/.test(seg) ? 0.5 : nm ? parseFloat(nm[1].replace(',', '.')) : wm ? WORDS[wm[1]] : 1;
      g = n * FOODS[key].u;
    }
    if (g > 0 && g <= 5000) items.push({ k: key, g: Math.round(g) }); else unknown.push(seg); // nimic nu dispare pe tăcute
  }
  return { items: items.filter((x) => !removed.has(x.k)), unknown };
}

/** Aliment adăugat manual, cu caloriile întregii porții. */
export const customItem = (name: string, kcal: number, protein = 0): MealItem =>
  ({ k: 'custom', g: 100, d: { n: name.trim().slice(0, 40), k: Math.min(5000, Math.max(0, kcal)), p: Math.min(300, Math.max(0, protein)), c: 0, f: 0, fi: 0, whole: true } });

/** Validează ce a recunoscut serverul în poză: limite fizice (la 100 g) și text scurt. */
export function sanitizeScan(x: unknown): MealItem[] {
  const list = (x as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return [];
  const num = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
  return list.slice(0, 12).flatMap((o: Record<string, unknown>) => {
    const n = String(o?.name ?? '').trim().slice(0, 40), g = Math.round(num(o?.grams, 2000));
    if (!n || g < 1) return [];
    const p = num(o.protein, 100), c = num(o.carbs, 100), f = num(o.fat, 100);
    let k = num(o.kcal, 900);
    const atwater = p * 4 + c * 4 + f * 9;
    if (atwater > 20 && k < atwater * 0.6) k = Math.round(Math.min(900, atwater)); // caloriile nu pot fi mult sub macronutrienți
    return [{ k: 'custom', g, d: { n, k, p, c, f, fi: num(o.fiber, 60) } }];
  });
}

/**
 * Ținta zilnică: Mifflin-St Jeor × activitate, apoi obiectivul (−20% / 0 / +10%), cu podele de siguranță
 * (nu sub 1500 kcal la bărbați, 1200 la femei; nu sub BMR). Proteine 1,6 g/kg, grăsimi 0,8 g/kg, restul carbohidrați.
 */
export function targets(b: Body): Macros & { bmr: number; tdee: number } {
  const bmr = 10 * b.weight + 6.25 * b.height - 5 * b.age + (b.sex === 'm' ? 5 : -161);
  const tdee = bmr * b.activity;
  const adj = b.goal === 'slabeste' ? 0.8 : b.goal === 'masa' ? 1.1 : 1;
  const k = Math.round(Math.max(tdee * adj, b.sex === 'm' ? 1500 : 1200, bmr));
  const p = Math.round(1.6 * b.weight), f = Math.round(0.8 * b.weight);
  const c = Math.max(0, Math.round((k - p * 4 - f * 9) / 4));
  return { k, p, c, f, fi: b.sex === 'm' ? 38 : 25, bmr: Math.round(bmr), tdee: Math.round(tdee) };
}

export const PLAN_KINDS: [string, string][] = [['std', 'Standard'], ['post', 'De post'], ['rece', 'Fără aragaz']];
export const PLANS: Record<string, [Slot, string, MealItem[]][]> = {
  std: [['mic', 'Ovăz cu iaurt și banană', [{ k: 'ovaz', g: 50 }, { k: 'iaurtG', g: 150 }, { k: 'banana', g: 120 }]],
    ['pranz', 'Bol cu orez, pui și legume', [{ k: 'orez', g: 200 }, { k: 'pui', g: 150 }, { k: 'legume', g: 120 }, { k: 'ulei', g: 5 }]],
    ['gustare', 'Un măr și o mână de nuci', [{ k: 'mar', g: 180 }, { k: 'nuci', g: 25 }]],
    ['cina', 'Omletă cu legume și pâine', [{ k: 'ou', g: 150 }, { k: 'legume', g: 100 }, { k: 'paine', g: 60 }, { k: 'ulei', g: 5 }]]],
  post: [['mic', 'Ovăz cu banană și nuci', [{ k: 'ovaz', g: 60 }, { k: 'banana', g: 120 }, { k: 'nuci', g: 20 }]],
    ['pranz', 'Tocăniță de năut cu orez', [{ k: 'naut', g: 250 }, { k: 'orez', g: 150 }, { k: 'legume', g: 120 }, { k: 'ulei', g: 5 }]],
    ['gustare', 'Tofu cu pâine și roșii', [{ k: 'tofu', g: 150 }, { k: 'paine', g: 60 }, { k: 'legume', g: 100 }]],
    ['cina', 'Linte cu legume și pâine', [{ k: 'linte', g: 300 }, { k: 'legume', g: 150 }, { k: 'paine', g: 30 }, { k: 'ulei', g: 5 }]]],
  rece: [['mic', 'Iaurt grecesc cu ovăz și banană', [{ k: 'iaurtG', g: 200 }, { k: 'ovaz', g: 40 }, { k: 'banana', g: 120 }]],
    ['pranz', 'Sandviș cu ton și salată', [{ k: 'paine', g: 90 }, { k: 'ton', g: 80 }, { k: 'legume', g: 100 }]],
    ['gustare', 'Un măr și o mână de nuci', [{ k: 'mar', g: 180 }, { k: 'nuci', g: 25 }]],
    ['cina', 'Pâine cu cașcaval și roșii', [{ k: 'paine', g: 90 }, { k: 'cascaval', g: 50 }, { k: 'legume', g: 150 }]]],
};

/** Planul zilei scalat la ținta ta (legumele nu se scalează în jos). */
export function scaledPlan(kind: string, kcal: number) {
  const base = PLANS[kind] ?? PLANS.std;
  const total = base.reduce((a, m) => a + nut(m[2]).k, 0);
  const s = Math.min(1.8, Math.max(0.6, kcal / total));
  return base.map(([slot, name, items]) => ({ slot, name, items: items.map((i) => ({ k: i.k, g: Math.round((i.k === 'legume' ? Math.max(1, s) : s) * i.g / 5) * 5 })) }));
}
