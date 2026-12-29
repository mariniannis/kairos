// Temele de pe online.ase.ro, din exportul de calendar al Moodle (format iCalendar).
// Linkul conține un cod doar pentru citirea calendarului; nu dă acces la cont și se schimbă odată cu parola.
import type { Task } from '../lib/store';
import { DAY } from './time';

export const MOODLE_EXPORT = 'https://online.ase.ro/calendar/export.php';

/** Acceptă doar linkul de export al ASE și îl aduce la forma care conține toate termenele apropiate. */
export function cleanMoodleUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim().replace(/^webcal:/i, 'https:')); } catch { return null; }
  const id = u.searchParams.get('userid') ?? '', tok = u.searchParams.get('authtoken') ?? '';
  if (u.protocol !== 'https:' || u.host !== 'online.ase.ro' || u.username || u.password || u.pathname !== '/calendar/export_execute.php' || !/^\d{1,12}$/.test(id) || !/^[a-zA-Z0-9]{20,128}$/.test(tok)) return null;
  return `https://online.ase.ro/calendar/export_execute.php?userid=${id}&authtoken=${tok}&preset_what=all&preset_time=recentupcoming`;
}

export interface MoodleEvent { ev: string; title: string; course: string; due: number }

const unesc = (s: string) => s.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? ' ' : c)).replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (_, e: string) => ENT[e]).replace(/\s+/g, ' ').trim();

/** 20270112T190000Z (UTC) sau 20270112T210000 (ora locală, cum o scrie Moodle cu TZID). */
function icsTime(v: string): number | null {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/.exec(v);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  return m[7] ? Date.UTC(y, mo - 1, d, h, mi, s) : new Date(y, mo - 1, d, h, mi, s).getTime();
}

// Moodle adaugă la numele activității ce se întâmplă atunci („… is due”, „… closes”), în limba contului.
// Paranteza finală spune momentul: „(Quiz opens)”, „(Testul se deschide)”, „(open for submissions)”.
const OPENS = /(?:\((?:[^()]*\s)?(?:opens|se deschide)\)|\(open for [^()]*\)|\s(?:opens|se deschide|începe))$/iu;
const TAIL = /\s*(?:\([^()]*\b(?:closes?|closed|deadline|due|se închide|termen)(?![\p{L}])[^()]*\)|\s(?:is due(?: to be graded)?|closes|should be completed|se închide|este scadent[ăa]?|are termen(?:ul)? limită|trebuie (?:predat|trimis|rezolvat|finalizat|completat)[ăae]?))$/iu;
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };

/** null dacă textul nu e un calendar (Moodle răspunde cu text simplu când codul nu mai e bun). */
export function parseMoodle(ics: string): MoodleEvent[] | null {
  const text = ics.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
  if (!/^\uFEFF?BEGIN:VCALENDAR/.test(text) || !text.includes('END:VCALENDAR')) return null;
  const out = new Map<string, MoodleEvent>(), soft = new Set<string>();
  for (const block of text.split('BEGIN:VEVENT').slice(1)) {
    const f: Record<string, string> = {};
    for (const line of block.split('END:VEVENT')[0].split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) f[line.slice(0, i).split(';')[0].toUpperCase()] ??= line.slice(i + 1).trim();
    }
    const ev = /^(\d{1,15})@/.exec(f.UID ?? '')?.[1], due = icsTime(f.DTSTART ?? ''), end = icsTime(f.DTEND ?? f.DTSTART ?? '');
    const name = unesc(f.SUMMARY ?? '');
    if (!ev || due === null || !name || OPENS.test(name)) continue;
    if (end !== null && end > due) continue; // are durată: e o oră sau o întâlnire, nu un termen
    if (/should be completed$/i.test(name)) soft.add(ev);
    out.set(ev, { ev, title: (name.replace(TAIL, '').trim() || name).slice(0, 120), course: unesc(f.CATEGORIES ?? '').slice(0, 80), due });
  }
  // Aceeași activitate poate avea și termen de predare, și termen de finalizare: rămâne predarea.
  const all = [...out.values()];
  return all.filter((e) => !soft.has(e.ev) || !all.some((x) => !soft.has(x.ev) && x.title === e.title && x.course === e.course && Math.abs(x.due - e.due) < DAY));
}

const guessEst = (title: string) => (/proiect|project/i.test(title) ? 600 : /test|quiz|chestionar/i.test(title) ? 45 : 90);
export const moodleId = (ev: string) => `mdl-${ev}`;
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();

/**
 * Pune evenimentele peste teme. `seen` = ce am importat deja: o temă ștearsă de tine nu reapare.
 * O temă nebifată care a dispărut din Moodle înainte de termen dispare și aici.
 */
export function importMoodle(tasks: Task[], seen: string[], events: MoodleEvent[], now: number): { tasks: Task[]; seen: string[]; added: number } {
  const known = new Set(seen), byEv = new Map(events.map((e) => [e.ev, e]));
  let added = 0, changed = false;
  // Două dispozitive pot lega aceeași temă în același timp: păstrăm una, cu bifa și durata puse de tine.
  const one = new Map<string, Task>();
  for (const t of tasks) if (t.ev) {
    const o = one.get(t.ev);
    if (!o) { one.set(t.ev, t); continue; }
    const auto = moodleId(t.ev), [keep, drop] = o.id === auto && t.id !== auto ? [t, o] : [o, t];
    one.set(t.ev, { ...keep, done: keep.done ?? drop.done });
  }
  // Profesorul a refăcut termenul: același nume și curs, alt eveniment, iar cel vechi a dispărut înainte de vreme.
  const orphan = (t: Task) => !!t.ev && !byEv.has(t.ev) && t.due > now - 4 * DAY && t.due < now + 30 * DAY;
  const used = new Set<string>(tasks.flatMap((t) => (t.ev && byEv.has(t.ev) ? [t.ev] : [])));
  const next = tasks.flatMap((t0) => {
    if (!t0.ev) return [t0];
    const w = one.get(t0.ev)!;
    if (w.id !== t0.id) { changed = true; return []; }
    if (w !== t0) changed = true;
    const t = w;
    const e = byEv.get(t0.ev);
    if (!e) {
      const again = orphan(t) ? events.find((x) => !used.has(x.ev) && !known.has(x.ev) && norm(x.title) === norm(t.title) && (x.course || undefined) === t.course) : undefined;
      if (again) { used.add(again.ev); changed = true; return [{ ...t, ev: again.ev, due: again.due }]; }
      // Moodle trimite cam 60 de zile înainte; ce e mai departe nu lipsește, doar nu a intrat încă în fereastră.
      const gone = events.length > 0 && !t.done && t.due > now && t.due < now + 30 * DAY;
      if (gone) changed = true;
      return gone ? [] : [t];
    }
    if (t.due === e.due && t.course === (e.course || undefined)) return [t];
    changed = true;
    return [{ ...t, due: e.due, course: e.course || undefined }];
  });
  for (const e of events) {
    if (known.has(e.ev) || next.some((t) => t.ev === e.ev)) continue;
    // Aceeași temă, trecută de tine de mână: o legăm, nu o dublăm.
    const i = next.findIndex((t) => !t.ev && t.tier === 0 && norm(t.title) === norm(e.title) && Math.abs(t.due - e.due) < DAY);
    changed = true;
    if (i >= 0) { next[i] = { ...next[i], ev: e.ev, due: e.due, source: 'moodle' }; continue; }
    if (e.due <= now) continue; // termene trecute înainte de prima legare: nu te întâmpinăm cu restanțe
    next.push({ id: moodleId(e.ev), title: e.title, course: e.course || undefined, tier: 0, due: e.due, est: guessEst(e.title), source: 'moodle', ev: e.ev });
    added++;
  }
  const keep = events.length ? events.map((e) => e.ev).sort() : seen;
  const seenSame = keep.length === seen.length && keep.every((x, i) => x === seen[i]);
  return { tasks: changed ? next : tasks, seen: seenSame ? seen : keep, added };
}
