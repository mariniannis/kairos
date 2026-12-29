import type { Task, Tier } from '../lib/store';
import { DAY, MIN, MS, strip } from './time';

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); // corect și la schimbarea orei

export const TIER_NAME: Record<Tier, string> = { 0: 'Facultate', 1: 'SiSC', 2: 'Personal', 3: 'Extra' };

export interface NowPick { task: Task; why: string; quickWin: boolean }

/**
 * „Acum”: dacă nu ai terminat nimic azi, începi cu cea mai scurtă temă din săptămâna asta (câștig rapid);
 * după aceea, cea cu cea mai mică rezervă de timp (termen − efort). Proiectele mari (>120 min) intră
 * ca pași de 45 de minute, ca să nu se adune.
 */
export function pickNow(tasks: Task[], now: number): NowPick | null {
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const doneToday = tasks.filter((t) => t.tier === 0 && t.done && t.done >= startOfDay.getTime()).length;
  const open = tasks.filter((t) => t.tier === 0 && !t.done && t.due > now && !(t.snoozedUntil && t.snoozedUntil > now));
  if (!open.length) return null;
  const soon = open.filter((t) => t.due - now < 7 * DAY && t.est <= 120);
  if (doneToday === 0 && soon.length) {
    const t = [...soon].sort((a, b) => a.est - b.est || a.due - b.due)[0];
    return { task: t, quickWin: true, why: `Începem cu ceva mic: ${t.title}, vreo ${t.est} de minute. Primul pas e cel mai greu.` };
  }
  const slack = (t: Task) => (t.due - now) - Math.min(t.est, t.est > 120 ? 45 : t.est) * MIN * (t.est > 120 ? Math.ceil(t.est / 45) : 1);
  const t = [...open].sort((a, b) => slack(a) - slack(b))[0];
  return { task: t, quickWin: false, why: `${doneToday === 1 ? 'Una gata! ' : doneToday > 1 ? `${doneToday} azi, ești pe val. ` : ''}Următoarea: ${t.title}. E cea mai strânsă la timp.` };
}

export const focusBlock = (t: Task) => (t.est <= 30 ? 30 : 45);

export function moodleUrl(t: Task): string | null {
  if (!t.moodle || !/^(assign|quiz)$/.test(t.moodle.mod) || !Number.isInteger(t.moodle.id)) return null;
  return `https://online.ase.ro/mod/${t.moodle.mod}/view.php?id=${t.moodle.id}`;
}

// ---- Adăugare rapidă în limbaj natural („ședință SiSC joi la 19”, „ziua Ioanei 4 dec”)
export interface Parsed { title: string; tier: Tier; due: number; hasTime: boolean; hasDay: boolean }
const MON: Record<string, number> = { ian: 0, feb: 1, mar: 2, apr: 3, mai: 4, iun: 5, iul: 6, aug: 7, sep: 8, oct: 9, noi: 10, nov: 10, dec: 11 };
// Doar formele reale ale lunilor: „marți” nu e martie, „decor” nu e decembrie.
const MONRE = '(?:ian(?:uarie)?|feb(?:ruarie)?|mar(?:tie)?|apr(?:ilie)?|mai|iun(?:ie)?|iul(?:ie)?|aug(?:ust)?|sep(?:t(?:embrie)?)?|oct(?:ombrie)?|noi(?:embrie)?|nov|dec(?:embrie)?)\\b';
const DAYS = ['duminica', 'luni', 'marti', 'miercuri', 'joi', 'vineri', 'sambata'];

/** Din calendar: fără o zi scrisă, sarcina merge în ziua aleasă. Dacă momentul acela a trecut deja, rămâne cel dedus din text. */
export function placeOnDay(p: Parsed, day: Date | null, now: number): Parsed {
  if (!day || p.hasDay) return p;
  const own = new Date(p.due);
  const due = new Date(day.getFullYear(), day.getMonth(), day.getDate(), p.hasTime ? own.getHours() : 23, p.hasTime ? own.getMinutes() : 59).getTime();
  return due > now ? { ...p, due } : p;
}

export function parseQuickAdd(text: string, nowMs: number, tierPick: Tier | null = null): Parsed {
  const raw = text.slice(0, 80);
  const low = strip(raw);
  const now = new Date(nowMs);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date: Date | null = null; let dayTok = '';
  // „mai” e și lună, și adverb („la 10 mai devreme”): nu e lună dacă urmează un adverb.
  let abs = low.match(new RegExp(`\\b([0-3]?\\d)\\s*(${MONRE})(?!\\s+(?:devreme|tarziu|repede|bine|mult|putin|incolo))`));
  if (abs) {
    const mo = MON[abs[2].slice(0, 3)], dd = Number(abs[1]);
    date = new Date(now.getFullYear(), mo, dd);
    if (date.getMonth() !== mo || dd < 1) { date = null; abs = null; } // „30 feb” nu există
    else if (date < today) date.setFullYear(date.getFullYear() + 1);
  }
  if (!date) {
    if (/\bazi\b/.test(low)) { date = today; dayTok = 'azi'; }
    else if (/\bmaine\b/.test(low)) { date = addDays(today, 1); dayTok = 'maine'; }
    else DAYS.forEach((d, i) => { if (!date && new RegExp(`\\b${d}\\b`).test(low)) { let off = (i - now.getDay() + 7) % 7; if (off === 0) off = 7; date = addDays(today, off); dayTok = d; } });
  }
  let h: number | null = null, mi = 0;
  const t1 = low.match(new RegExp(`\\b(?:la|ora)\\s*([01]?\\d|2[0-3])(?:[:.]([0-5]\\d))?\\b(?!\\s*${MONRE})`));
  const t2 = low.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const t3 = dayTok ? low.match(new RegExp(`\\b${dayTok}\\s+([01]?\\d|2[0-3])\\b(?!\\s*${MONRE})`)) : null;
  if (t1) { h = Number(t1[1]); mi = t1[2] ? Number(t1[2]) : 0; } else if (t2) { h = Number(t2[1]); mi = Number(t2[2]); } else if (t3) h = Number(t3[1]);
  let d: Date = date ?? (h !== null ? today : addDays(today, 1));
  let due = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h ?? 23, h === null ? 59 : mi).getTime();
  // O oră deja trecută azi, fără zi explicită („sun-o pe mama la 9”, scris la 14:00) înseamnă mâine.
  if (due <= nowMs && !abs && (dayTok === '' || dayTok === 'azi') && h !== null) { d = addDays(d, 1); due = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, mi).getTime(); }
  let tier: Tier = 2;
  if (/\b(ziua|zi de nastere|aniversare|doctor|dentist|cadou)\b/.test(low)) tier = 2;
  else if (/\b(sisc|spring ?it|sedinta|voluntariat)\b/.test(low)) tier = 1;
  else if (/\b(tema|teme|test|proiect|seminar|curs|examen|colocviu|laborator|partial|referat)\b/.test(low)) tier = 0;
  else if (/\b(club|petrecere|party|film|cinema|iesire|bar|concert|meci)\b/.test(low)) tier = 3;
  if (tierPick !== null) tier = tierPick;
  let title = raw;
  if (abs) title = title.replace(new RegExp(`(^|[^\\p{L}\\d])(?:(?:la|pe)\\s+)?${abs[1]}\\s*\\p{L}+`, 'iu'), '$1');
  ['azi', 'mâine', 'maine', 'luni', 'marți', 'marti', 'miercuri', 'joi', 'vineri', 'sâmbătă', 'sambata', 'duminică', 'duminica'].forEach((w) => { title = title.replace(new RegExp(`(^|[^\\p{L}])${w}(?=$|[^\\p{L}])`, 'giu'), '$1'); });
  if (t1) title = title.replace(/(^|[^\p{L}])(la|ora)\s*\d{1,2}(?:[:.]\d{2})?(?!\s*\p{L})/iu, '$1');
  else if (t2) title = title.replace(t2[0], '');
  else if (t3) title = title.replace(new RegExp(`(^|\\s)${t3[1]}(?=\\s|$)`), '$1');
  title = title.replace(/\s+/g, ' ').trim();
  return { title: title ? title.charAt(0).toUpperCase() + title.slice(1) : '', tier, due, hasTime: h !== null, hasDay: !!abs || dayTok !== '' };
}

export const shortDate = (t: number) => { const d = new Date(t); return `${d.getDate()} ${MS[d.getMonth()]}`; };
