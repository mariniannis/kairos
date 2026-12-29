import { describe, expect, it, vi } from 'vitest';
import { parseExpense, moneyStats } from './money';
import { customItem, itemKcal, parseFood, nut, sanitizeScan, targets, scaledPlan } from './nutrition';
import { buildLesson, review, recall, LEARN0, streak, dayKeyOf, WORDS } from './spanish';
import { localPlan, baseQuestions, todaySession, newSkill, nextReminder, remindersIcs, sanitizePlan, adaptLocal } from './learn';
import { QUOTES, quoteOfDay } from './quotes';
import { FOODS } from './foods';

import { findPics, parsePics, youtubeId } from '../lib/images';
import { parseQuickAdd } from './tasks';
import { category, pictureQuery } from './learnTemplates';

const DAY = 86400000;

describe('bani', () => {
  it('înțelege sume și categorii', () => {
    expect(parseExpense('25 cafea')).toEqual({ amt: 25, cat: 'Cafea' });
    expect(parseExpense('1.250,50 lei chirie')).toEqual({ amt: 1250.5, cat: 'Chirie & utilități' });
    expect(parseExpense('bolt 18,5')).toEqual({ amt: 18.5, cat: 'Transport' });
    expect(parseExpense('cafea').err).toBeTruthy();
    expect(parseExpense('2 cafele 30 lei').amt).toBe(30);
  });
  it('statistici pe 7 zile și pe lună', () => {
    const now = new Date(2026, 11, 20, 12).getTime();
    const s = moneyStats([{ id: 'a', at: now, amt: 10, cat: 'Cafea' }, { id: 'b', at: now - DAY, amt: 20, cat: 'Cafea' }], now);
    expect(s.today).toBe(10); expect(s.days7[5]).toBe(20); expect(s.month).toBe(30); expect(s.avg7).toBe(15);
  });
});

describe('mâncare', () => {
  it('toate alimentele au valori plauzibile', () => {
    for (const [k, f] of Object.entries(FOODS)) {
      const kcal = f.p * 4 + f.c * 4 + f.f * 9;
      expect(Math.abs(kcal - f.k), k).toBeLessThan(Math.max(40, f.k * 0.25)); // Atwater ±25%
    }
  });
  it('parsează cantități în română', () => {
    const r = parseFood('2 ouă și o felie de pâine');
    expect(r.items.map((i) => i.k)).toEqual(['ou', 'paine']);
    expect(parseFood('150 g orez').items[0]).toEqual({ k: 'orez', g: 150 });
    expect(parseFood('shaorma fără sos').items.some((i) => i.k === 'sosU')).toBe(false);
  });
  it('ținta are podele de siguranță', () => {
    const t = targets({ sex: 'f', age: 20, height: 150, weight: 40, activity: 1.2, goal: 'slabeste', noNumbers: false });
    expect(t.k).toBeGreaterThanOrEqual(1200); expect(t.k).toBeGreaterThanOrEqual(t.bmr);
  });
  it('planul scalat e aproape de țintă', () => {
    const p = scaledPlan('std', 2400);
    const k = p.reduce((a, m) => a + nut(m.items).k, 0);
    expect(Math.abs(k - 2400) / 2400).toBeLessThan(0.15);
  });
});

describe('spaniolă', () => {
  it('lecția nouă începe cu cuvinte din prima unitate', () => {
    const ex = buildLesson(LEARN0, Date.now(), () => 0.3);
    expect(ex.length).toBeGreaterThan(4);
    expect(ex.every((e) => e.kind === 'match' || e.word.unit === 0)).toBe(true);
  });
  it('un răspuns corect crește stabilitatea, unul greșit o scade', () => {
    const t = Date.now();
    const a = review(undefined, true, t);
    const b = review(a, true, t + a.s * DAY);
    expect(b.s).toBeGreaterThan(a.s);
    const c = review(b, false, t + 2 * DAY);
    expect(c.s).toBeLessThan(b.s);
    expect(recall(b, b.last)).toBeCloseTo(1);
  });
  it('seria de zile', () => {
    const now = new Date(2026, 11, 20, 10).getTime();
    expect(streak([dayKeyOf(now), dayKeyOf(now - DAY), dayKeyOf(now - 3 * DAY)], now)).toBe(2);
    expect(streak([dayKeyOf(now - DAY)], now)).toBe(1);
    expect(WORDS.length).toBe(96);
  });
});

describe('Kai — planuri de învățare', () => {
  const answers = baseQuestions('chitară').map((q) => ({ id: q.id, q: q.q, a: q.options?.[1] ?? 'să cânt 10 piese' }));
  it('planul local respectă timpul zilnic', () => {
    const p = localPlan('chitară', answers);
    expect(p.phases.length).toBe(3); expect(p.phases[0].steps[0].example).toBeTruthy(); expect(p.phases[0].steps.some((x) => /acorduri/.test(x.title))).toBe(true);
    const s = { ...newSkill('chitară'), plan: p, minutes: 30 };
    const today = todaySession(s);
    expect(today.length).toBeGreaterThan(0);
    expect(today.slice(1).reduce((a, x) => a + x.minutes, today[0].minutes)).toBeLessThanOrEqual(Math.max(30, today[0].minutes));
  });
  it('reminderul următor cade pe o zi aleasă', () => {
    const s = { ...newSkill('x'), days: [3], time: '18:30' };
    const r = nextReminder(s, new Date(2026, 11, 21, 12).getTime())!; // luni
    expect(new Date(r).getDay()).toBe(3); expect(new Date(r).getHours()).toBe(18);
  });
  it('fișierul .ics are recurență și alarmă', () => {
    const ics = remindersIcs([{ ...newSkill('Pian; avansat'), days: [1, 3] }], Date.now());
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE'); expect(ics).toContain('BEGIN:VALARM'); expect(ics).toContain('Pian\\; avansat');
  });
  it('planul de la server e validat strict', () => {
    expect(sanitizePlan({ phases: [] })).toBeNull();
    const p = sanitizePlan({ summary: 's', phases: [{ title: 'A', outcome: 'o', weeks: 999, steps: [{ title: 't', kind: 'hack', minutes: -5, detail: 'd', resources: [{ title: 'x', url: 'javascript:alert(1)' }, { title: 'ok', url: 'https://a.ro/x' }] }] }], sources: [] })!;
    expect(p.phases[0].weeks).toBe(52); expect(p.phases[0].steps[0].kind).toBe('learn'); expect(p.phases[0].steps[0].minutes).toBe(5);
    expect(p.phases[0].steps[0].resources).toEqual([{ title: 'ok', url: 'https://a.ro/x' }]);
  });
  it('adaptarea nu atinge pașii făcuți', () => {
    const s = { ...newSkill('x'), plan: localPlan('x', answers) };
    const first = s.plan.phases[0].steps[0];
    const a = adaptLocal({ ...s, done: { [first.id]: 1 } }, 'greu');
    expect(a.plan!.phases[0].steps[0].minutes).toBe(first.minutes);
    expect(a.plan!.phases[0].steps[1].minutes).toBeLessThan(s.plan.phases[0].steps[1].minutes);
  });
});

describe('citatul zilei', () => {
  it('se schimbă zilnic și le parcurge pe toate', () => {
    const seen = new Set<string>();
    for (let i = 0; i < QUOTES.length; i++) seen.add(quoteOfDay(new Date(2027, 0, 1 + i, 9).getTime()).text);
    expect(seen.size).toBe(QUOTES.length);
    expect(quoteOfDay(new Date(2027, 0, 1, 1).getTime())).toEqual(quoteOfDay(new Date(2027, 0, 1, 23).getTime()));
  });
});

describe('scanarea mesei', () => {
  it('validează ce vine de la server', () => {
    const r = sanitizeScan({ items: [
      { name: 'Orez', grams: 180, kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
      { name: '', grams: 100, kcal: 100 }, { name: 'X', grams: 0, kcal: 1 },
      { name: 'Ulei', grams: 99999, kcal: 99999, protein: -5, carbs: 'abc', fat: 100, fiber: 0 },
      { name: 'Pui', grams: 100, kcal: 1, protein: 30, carbs: 0, fat: 5, fiber: 0 },
    ] });
    expect(r.map((x) => x.d!.n)).toEqual(['Orez', 'Ulei', 'Pui']);
    expect(Math.round(itemKcal(r[0]))).toBe(234);
    expect(r[1]).toMatchObject({ g: 2000, d: { k: 900, p: 0, c: 0 } });
    expect(r[2].d!.k).toBe(165); // calorii imposibil de mici, corectate din macronutrienți
    expect(sanitizeScan(null)).toEqual([]); expect(sanitizeScan({ items: 'x' })).toEqual([]);
  });
  it('alimentele manuale intră în total', () => {
    expect(nut([customItem('Plăcintă', 420, 9), { k: 'ou', g: 100 }]).k).toBeGreaterThan(520);
  });
});

describe('poze și videoclipuri', () => {
  it('acceptă doar poze de pe Wikimedia', () => {
    const page = (thumburl: string, mime = 'image/png') => ({ title: 'File:A_b.png', imageinfo: [{ thumburl, mime, descriptionurl: 'https://commons.wikimedia.org/wiki/File:A' }] });
    const r = parsePics({ query: { pages: { 1: page('https://thumb.wikimedia.org/a.png'), 2: page('https://evil.ro/a.png'), 3: page('https://upload.wikimedia.org/a.pdf', 'application/pdf') } } });
    expect(r).toHaveLength(1); expect(r[0].title).toBe('A b'); expect(parsePics({})).toEqual([]);
  });
  it('recunoaște linkurile YouTube directe', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=3')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/results?search_query=x')).toBeNull();
    expect(youtubeId('https://youtube.com.evil.ro/watch?v=dQw4w9WgXcQ')).toBeNull();
  });
  it('alege categoria planului', () => {
    expect([category('Chitară'), category('Statistică'), category('python'), category('Gătit')]).toEqual(['instrument', 'materie', 'cod', 'general']);
    expect(pictureQuery('Pian')).toBe('piano');
  });
});

it('adăugarea rapidă spune dacă ai scris o zi', () => {
  expect(parseQuickAdd('ședință joi la 19', Date.now()).hasDay).toBe(true);
  expect(parseQuickAdd('ședință la 19', Date.now()).hasDay).toBe(false);
});

it('căutarea de poze reîncearcă o dată când Commons e ocupat, apoi dă eroare', async () => {
  vi.useFakeTimers();
  const busy = () => new Response(JSON.stringify({ error: { code: 'cirrussearch-too-busy-error' } }));
  const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => busy());
  const p = expect(findPics('x')).rejects.toThrow('PICS_BUSY');
  await vi.runAllTimersAsync(); await p;
  expect(f).toHaveBeenCalledTimes(2);
  f.mockReset(); f.mockResolvedValueOnce(busy()).mockResolvedValueOnce(new Response('{}'));
  const q = findPics('x'); await vi.runAllTimersAsync();
  expect(await q).toEqual([]);
  f.mockRestore(); vi.useRealTimers();
});
