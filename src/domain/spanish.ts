// Spaniolă: vocabular pe unități + repetiție spațiată adaptivă.
// Programarea e o variantă simplificată de FSRS (stabilitate + dificultate per card), iar recall-ul estimat
// urmează modelul Half-Life Regression (p = 2^(−Δ/h)), ambele publicate (Duolingo HLR 2016, FSRS 2022).
import { DAY } from './time';

export interface Word { id: string; es: string; ro: string; unit: number }
export const UNITS = ['Salut', 'Numere', 'Mâncare', 'Facultate', 'Oraș', 'Familie', 'Verbe', 'Timp'];

const V: [string, string][][] = [
  [['hola', 'salut'], ['adiós', 'la revedere'], ['gracias', 'mulțumesc'], ['por favor', 'te rog'], ['buenos días', 'bună dimineața'], ['buenas noches', 'noapte bună'], ['sí', 'da'], ['no', 'nu'], ['perdón', 'scuze'], ['¿qué tal?', 'ce mai faci?'], ['me llamo', 'mă numesc'], ['encantado', 'încântat']],
  [['uno', 'unu'], ['dos', 'doi'], ['tres', 'trei'], ['cuatro', 'patru'], ['cinco', 'cinci'], ['seis', 'șase'], ['siete', 'șapte'], ['ocho', 'opt'], ['nueve', 'nouă'], ['diez', 'zece'], ['veinte', 'douăzeci'], ['cien', 'o sută']],
  [['el agua', 'apa'], ['el pan', 'pâinea'], ['la leche', 'laptele'], ['el café', 'cafeaua'], ['la manzana', 'mărul'], ['el pollo', 'puiul'], ['el queso', 'brânza'], ['el huevo', 'oul'], ['la cena', 'cina'], ['el desayuno', 'micul dejun'], ['tengo hambre', 'mi-e foame'], ['la cuenta', 'nota de plată']],
  [['la universidad', 'universitatea'], ['el examen', 'examenul'], ['la tarea', 'tema'], ['el profesor', 'profesorul'], ['el libro', 'cartea'], ['estudiar', 'a învăța'], ['la clase', 'ora de curs'], ['el ordenador', 'calculatorul'], ['aprobar', 'a promova'], ['la nota', 'nota'], ['el plazo', 'termenul limită'], ['la biblioteca', 'biblioteca']],
  [['la calle', 'strada'], ['el metro', 'metroul'], ['la tienda', 'magazinul'], ['el banco', 'banca'], ['la plaza', 'piața'], ['a la derecha', 'la dreapta'], ['a la izquierda', 'la stânga'], ['todo recto', 'drept înainte'], ['cerca', 'aproape'], ['lejos', 'departe'], ['¿dónde está?', 'unde este?'], ['el billete', 'biletul']],
  [['la madre', 'mama'], ['el padre', 'tata'], ['el hermano', 'fratele'], ['la hermana', 'sora'], ['el amigo', 'prietenul'], ['la abuela', 'bunica'], ['el hijo', 'fiul'], ['la familia', 'familia'], ['el novio', 'iubitul'], ['los padres', 'părinții'], ['el primo', 'vărul'], ['la tía', 'mătușa']],
  [['ser', 'a fi (permanent)'], ['estar', 'a fi (stare)'], ['tener', 'a avea'], ['ir', 'a merge'], ['hacer', 'a face'], ['querer', 'a vrea'], ['poder', 'a putea'], ['comer', 'a mânca'], ['vivir', 'a locui'], ['hablar', 'a vorbi'], ['saber', 'a ști'], ['dormir', 'a dormi']],
  [['hoy', 'azi'], ['mañana', 'mâine'], ['ayer', 'ieri'], ['ahora', 'acum'], ['la semana', 'săptămâna'], ['el mes', 'luna'], ['el año', 'anul'], ['temprano', 'devreme'], ['tarde', 'târziu'], ['siempre', 'mereu'], ['nunca', 'niciodată'], ['a veces', 'uneori']],
];
export const WORDS: Word[] = V.flatMap((u, unit) => u.map(([es, ro], i) => ({ id: `${unit}.${i}`, es, ro, unit })));

export interface Card { s: number; d: number; due: number; last: number; reps: number; lapses: number }
export interface LearnState { cards: Record<string, Card>; xp: number; days: string[]; goal: number }
export const LEARN0: LearnState = { cards: {}, xp: 0, days: [], goal: 1 };

/** Probabilitatea estimată să-ți amintești cuvântul acum (HLR: p = 2^(−Δ/h), h = stabilitatea în zile). */
export const recall = (c: Card, now: number) => Math.pow(2, -((now - c.last) / DAY) / Math.max(0.05, c.s));

/** Actualizează un card după răspuns (FSRS simplificat). good = corect; fast = a răspuns repede și sigur. */
export function review(c: Card | undefined, good: boolean, now: number, fast = false): Card {
  const prev = c ?? { s: 0.3, d: 5, due: now, last: now, reps: 0, lapses: 0 };
  const p = prev.reps ? recall(prev, now) : 0.5;
  let s: number, d: number;
  if (good) {
    d = Math.max(1, prev.d - (fast ? 0.6 : 0.2));
    // creștere mai mare când îți aminteai greu (p mic) și cardul e ușor (d mic)
    s = prev.reps === 0 ? (fast ? 2 : 1) : prev.s * (1 + Math.exp(1.2) * (11 - d) / 10 * Math.pow(prev.s, -0.15) * (Math.exp((1 - p) * 1.4) - 1) + (fast ? 0.3 : 0));
  } else {
    d = Math.min(10, prev.d + 1.2);
    s = Math.max(0.05, prev.s * 0.35);
  }
  s = Math.min(365, s);
  return { s, d, last: now, due: now + s * DAY * 0.9, reps: prev.reps + 1, lapses: prev.lapses + (good ? 0 : 1) };
}

export type Ex =
  | { kind: 'pick'; word: Word; dir: 'es-ro' | 'ro-es'; options: string[]; answer: string }
  | { kind: 'listen'; word: Word; options: string[]; answer: string }
  | { kind: 'type'; word: Word; answer: string }
  | { kind: 'match'; pairs: Word[]; ro: Word[] };

export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,]/g, '').replace(/^(el|la|los|las)\s+/, '').trim();

function shuffle<T>(a: T[], rnd: () => number): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/** Știi un cuvânt abia după ce l-ai nimerit măcar o dată; doar să-l fi văzut nu ajunge. */
export const knows = (st: LearnState, id: string) => { const c = st.cards[id]; return !!c && c.reps > c.lapses; };
/** Unitatea curentă: prima în care nu știi încă toate cuvintele. */
export function currentUnit(st: LearnState): number {
  for (let u = 0; u < UNITS.length; u++) if (WORDS.some((w) => w.unit === u && !knows(st, w.id))) return u;
  return UNITS.length - 1;
}

/**
 * O lecție: întâi cuvintele scadente (cele mai uitate primele), apoi până la 4 cuvinte noi din unitatea curentă.
 * Cuvintele noi apar întâi ca alegere (ușor), cele vechi și ca scris sau ascultat (greu).
 */
export function buildLesson(st: LearnState, now: number, rnd: () => number = Math.random): Ex[] {
  const unit = currentUnit(st);
  // Ce n-ai nimerit niciodată se reia primul, chiar dacă l-ai văzut acum un minut.
  const missed = (w: Word) => w.unit === unit && !!st.cards[w.id] && !knows(st, w.id);
  const due = WORDS.filter((w) => missed(w) || (st.cards[w.id] && st.cards[w.id].due <= now)).sort((a, b) => Number(missed(b)) - Number(missed(a)) || recall(st.cards[a.id], now) - recall(st.cards[b.id], now)).slice(0, 6);
  const fresh = WORDS.filter((w) => w.unit === unit && !st.cards[w.id]).slice(0, due.some(missed) ? 2 : 4); // întâi reparăm, apoi adăugăm
  const known = WORDS.filter((w) => st.cards[w.id]);
  const pool = [...due, ...fresh];
  if (pool.length < 4) pool.push(...shuffle(known.filter((w) => !pool.includes(w)), rnd).slice(0, 4 - pool.length));
  const distract = (w: Word, key: 'es' | 'ro') => shuffle(WORDS.filter((x) => x.id !== w.id && (x.unit === w.unit || rnd() < 0.2)), rnd).slice(0, 3).map((x) => x[key]);
  const ex: Ex[] = [];
  for (const w of pool) {
    const isNew = !st.cards[w.id];
    ex.push({ kind: 'pick', word: w, dir: 'es-ro', options: shuffle([w.ro, ...distract(w, 'ro')], rnd), answer: w.ro });
    if (isNew) continue;
    const r = rnd();
    if (r < 0.4) ex.push({ kind: 'type', word: w, answer: w.es });
    else if (r < 0.7) ex.push({ kind: 'listen', word: w, options: shuffle([w.ro, ...distract(w, 'ro')], rnd), answer: w.ro });
    else ex.push({ kind: 'pick', word: w, dir: 'ro-es', options: shuffle([w.es, ...distract(w, 'es')], rnd), answer: w.es });
  }
  // Cuvintele noi: întâi le recunoști (es → ro), abia apoi le produci (ro → es), la final.
  const intro = ex.filter((e) => e.kind === 'pick' && !st.cards[e.word.id]);
  // Locurile rămase: întâi câte un exercițiu pentru fiecare cuvânt scadent, apoi al doilea.
  const review = shuffle(ex.filter((e) => !intro.includes(e)), rnd);
  const seen = new Set<string>(), first: Ex[] = [], second: Ex[] = [];
  for (const e of review) { const id = e.kind === 'match' ? '' : e.word.id; (seen.has(id) ? second : first).push(e); seen.add(id); }
  const rest = shuffle([...first, ...second].slice(0, Math.max(0, 14 - intro.length - fresh.length)), rnd);
  const produce = fresh.map((w): Ex => ({ kind: 'pick', word: w, dir: 'ro-es', options: shuffle([w.es, ...distract(w, 'es')], rnd), answer: w.es }));
  const out = [...intro, ...rest, ...produce];
  if (pool.length >= 4) { const pairs = shuffle(pool, rnd).slice(0, 4); out.push({ kind: 'match', pairs, ro: shuffle(pairs, rnd) }); }
  return out;
}

export const dayKeyOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function streak(days: string[], now: number): number {
  const set = new Set(days); let n = 0;
  const d = new Date(now); if (!set.has(dayKeyOf(d.getTime()))) d.setDate(d.getDate() - 1); // azi încă se poate face
  while (set.has(dayKeyOf(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
